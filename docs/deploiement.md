# Déploiement sur pixel (manuel)

Spark tourne sur **pixel** (10.5.1.249, même LAN `10.5.1.0/24` que les machines à réveiller, ce qui permet le broadcast WoL grâce à `network_mode: host`). Il est exposé par le Traefik de la stack `prism` du dépôt `automatic-umbrella` sur <https://spark.nuitblanche.dev>.

## Redéployer

```bash
gh workflow run deploy-pixel.yml --ref main -R ycnslh/spark
gh run watch -R ycnslh/spark
```

Le workflow `Deploy Pixel` n'a **que** `workflow_dispatch` : rien ne se déploie sur push ni sur PR. Il construit l'image sur le runner `pixel-spark`, génère `.env` depuis les secrets, lance `docker compose -f docker-compose.yml -f deploy/compose.pixel.yml up -d --build --wait` puis vérifie `/health` (200) et l'authentification (401 sans identifiants).

## Secrets et variables GitHub

| Nom                             | Type     | Rôle                                                                                   |
| ------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| `SPARK_AUTH`                    | variable | `off` : déploie sans authentification ; autre valeur ou absente : auth active (défaut) |
| `AUTH_USER`, `AUTH_PASS`        | secret   | Basic Auth (requis, sauf si `SPARK_AUTH=off`)                                          |
| `TRUST_PROXY`                   | variable | défaut `172.16.0.0/12` (réseaux Docker où se trouve Traefik)                           |
| `SCHEDULER_TZ`, `WOL_BROADCAST` | variable | défauts `Europe/Paris` / vide (détection automatique)                                  |

Changer le mot de passe : `gh secret set AUTH_PASS -R ycnslh/spark` (saisie masquée ou `--body` depuis un générateur), puis relancer le workflow. Les liens `/wake/<nom>?token=…` ne dépendent pas de ce mot de passe.

### Activer / désactiver l'authentification

```bash
gh variable set SPARK_AUTH --body off -R ycnslh/spark   # sans auth (LAN/tailnet seulement)
gh variable delete SPARK_AUTH -R ycnslh/spark           # réactive l'auth (ou --body on)
gh workflow run deploy-pixel.yml --ref main -R ycnslh/spark
```

Les secrets `AUTH_USER` / `AUTH_PASS` sont conservés et réutilisés à la réactivation. Sans auth, tout appareil du LAN ou du tailnet peut réveiller les machines.

## Données

SQLite vit dans le volume Docker nommé `spark-data` (hors du dossier de travail du runner, que `actions/checkout` nettoie). Sauvegarde cohérente :

```bash
ssh pixel 'docker exec spark node -e "require(\"better-sqlite3\")(\"/app/data/spark.db\").backup(\"/tmp/b.db\").then(()=>console.log(\"ok\"))" \
  && docker cp spark:/tmp/b.db ~/spark-backup-$(date +%F).db'
```

## Runner

Le runner `pixel-spark` (labels `pixel`, `spark`) est enregistré pour ce dépôt dans `~/actions-runner-spark` sous l'utilisateur `yacine`, service `systemd --user` `actions-runner-spark` (linger activé). Dépôt **public** : l'approbation est exigée pour tous les contributeurs externes (Settings → Actions → General), le job n'accepte que `main` et l'environnement `production` est limité à `main`. Ne jamais ajouter de déclencheur `pull_request`/`push` à ce workflow.

## Exposition

Route Traefik : `automatic-umbrella/stacks/pixel/prism/config/traefik/dynamic/spark.yml` → `http://10.5.1.249:8085`. Le DNS `*.nuitblanche.dev` est un joker public vers `10.5.1.249` (IP privée) : l'URL n'est atteignable que depuis le LAN ou le tailnet (sous-réseau `10.5.1.0/24` annoncé par flatline), jamais depuis Internet. Le port 8085 est aussi ouvert sur le LAN en HTTP (réseau hôte) : toujours préférer l'URL HTTPS.

Les raccourcis iPhone (`/wake/<nom>?token=…`) passent sans Basic Auth mais exigent le token ; avec `TRUST_PROXY` correct, la limitation d'échecs s'applique par IP cliente réelle et non par IP de Traefik. Hors du LAN/tailnet, ils ne fonctionnent pas (iPhone sur 4G sans Tailscale).
