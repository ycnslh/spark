# Spark

Spark est une application web légère qui permet de réveiller des ordinateurs à distance via le protocole Wake-on-LAN (WoL). Conçue pour tourner dans un conteneur Docker (typiquement sur un Raspberry Pi), elle propose une interface PWA installable sur mobile et des liens directs parfaits pour les raccourcis iOS.

## Fonctionnalités

- Interface web responsive, installable comme PWA avec page de repli hors ligne
- Gestion des appareils (ajout, modification, suppression, IP et description séparées)
- Envoi de paquets Wake-on-LAN (broadcast UDP port 9)
- Statut online/offline en temps réel via ping ICMP / TCP probe (si une IP est configurée)
- Historique des réveils par appareil avec confirmation post-ping
- Réveils hebdomadaires planifiés, activation par planification et pause globale persistante
- Liens secrets par appareil (`/wake/<nom>?token=…`) pour raccourcis iPhone / Siri
- Authentification Basic optionnelle, rate-limit, CSP via Helmet
- Stockage SQLite, logs Docker avec rotation automatique

## Prérequis

- Docker et Docker Compose
- Un réseau local où le broadcast UDP fonctionne (mode `network: host` indispensable)
- Des appareils cibles avec Wake-on-LAN activé dans le BIOS/UEFI

## Installation

```bash
git clone https://github.com/ycnslh/spark.git
cd spark

# Crée ton .env (au minimum les credentials)
cp .env.example .env
# édite .env

docker-compose up -d --build
```

Puis ouvre `http://<ip-de-ton-serveur>:8085` (port défini par `PORT` dans `.env`).

## Configuration

Toutes les options sont dans [.env.example](.env.example) :

| Variable              | Défaut    | Rôle                                                              |
| --------------------- | --------- | ----------------------------------------------------------------- |
| `PORT`                | `8085`    | Port d'écoute                                                     |
| `LOG_LEVEL`           | `info`    | `debug` / `info` / `warn` / `error`                               |
| `AUTH_USER`           | (vide)    | Utilisateur Basic Auth — si vide, auth désactivée                 |
| `AUTH_PASS`           | (vide)    | Mot de passe Basic Auth                                           |
| `TRUST_PROXY`         | `0`       | Proxies de confiance : entier, `loopback`, plage CIDR ou liste    |
| `REQUIRE_AUTH`        | `false`   | `true` refuse de démarrer sans `AUTH_USER` et `AUTH_PASS`         |
| `SCHEDULER_ENABLED`   | `true`    | `false` désactive les réveils planifiés (API toujours disponible) |
| `SCHEDULER_TZ`        | (système) | Fuseau IANA des planifications, par exemple `Europe/Paris`        |
| `SSE_MAX_CLIENTS`     | `20`      | Connexions SSE simultanées (entier strictement positif)           |
| `WAKE_RATE_LIMIT`     | `10`      | Nombre max de réveils par minute par IP                           |
| `WOL_BROADCAST`       | (vide)    | Adresse cible unique, prioritaire sur la détection des interfaces |
| `WOL_ALL_INTERFACES`  | `true`    | Ajouter les broadcasts des interfaces IPv4 non internes           |
| `WOL_REPEAT_DELAY_MS` | `2000`    | Délai du second envoi en arrière-plan (ms), `0` le désactive      |
| `WOL_PORT`            | `9`       | Port UDP des paquets WoL                                          |

L'authentification est désactivée dès que `AUTH_USER` ou `AUTH_PASS` est vide ; Spark journalise alors un avertissement au démarrage. Configure les deux valeurs pour protéger l'accès. Avec `NODE_ENV=production`, le mot de passe `changeme` empêche le démarrage.

Par défaut, Spark envoie le paquet magique aux broadcasts dirigés de chaque interface IPv4 non interne (calculés à partir de l'adresse et du masque), ainsi qu'à `255.255.255.255`, sans doublons. Avec `WOL_ALL_INTERFACES=false`, seul `255.255.255.255` est utilisé. Si `WOL_BROADCAST` est défini (par exemple `192.168.1.255`), cette adresse devient la seule cible, quelle que soit la valeur de `WOL_ALL_INTERFACES`. Ces réglages sont globaux pour tous les appareils.

Un broadcast IPv4 renseigné dans les options avancées d'un appareil remplace ces réglages globaux pour cet appareil uniquement, y compris pour le second envoi.

Le premier envoi réussit dès lors qu'au moins une cible accepte l'envoi UDP ; cela ne garantit pas que l'appareil s'est réveillé. Après ce premier envoi, Spark programme un second envoi après `WOL_REPEAT_DELAY_MS`, sans retarder la réponse HTTP ni la faire échouer. Ses résultats et les erreurs par cible sont journalisés au niveau `debug`. Utilise `WOL_REPEAT_DELAY_MS=0` pour désactiver cette répétition.

Déploiement manuel sur pixel (workflow GitHub Actions, Traefik, secrets) : voir [docs/deploiement.md](docs/deploiement.md).

## Reverse proxy HTTPS

Pour un accès via un nom de domaine, configure un reverse proxy (par exemple Nginx ou Caddy) qui termine HTTPS et transmet les requêtes vers `http://127.0.0.1:8085` (ou le port configuré). Utilise HTTPS avec Basic Auth, car les identifiants sont simplement encodés en base64.

Le proxy doit conserver l'en-tête `Host` d'origine et remplacer les en-têtes `X-Forwarded-Proto` et `X-Forwarded-For` par le protocole et l'adresse du client. Cela permet notamment à la vérification d'origine et aux limites par IP de fonctionner derrière HTTPS.

`TRUST_PROXY=0` reste adapté à un accès direct. Avec un proxy sur la même machine, utilise `TRUST_PROXY=loopback`. `TRUST_PROXY=1` convient si toutes les requêtes passent par exactement un proxy ; limite alors l'accès direct au port Spark au seul proxy. Adapte cette valeur à la topologie réelle pour que les clients ne puissent pas imposer leurs propres en-têtes transmis.

Le flux `GET /api/events` utilise Server-Sent Events (SSE), sous la même Basic Auth que l’API. Il envoie un événement `snapshot` initial (`[{id, online}]`), puis `status` (`{id, online}`), `remove` (`{id}`) et `wake` (`{type: "wake", deviceId, state}` ; états `sent`, `confirmed`, `timeout`, `failed`). Un commentaire heartbeat maintient la connexion toutes les 25 secondes. Le plafond global `SSE_MAX_CLIENTS=20` inclut l’ancien endpoint compatible `/api/status/stream` ; au-delà, le serveur répond 503. À l’arrêt, les flux sont fermés avant le serveur HTTP.

Désactive le buffering du reverse proxy pour `/api/events` (Nginx : `proxy_buffering off;`, Spark envoie aussi `X-Accel-Buffering: no`) et prévois un délai de lecture supérieur à 25 secondes. Le navigateur reprend automatiquement le sondage toutes les 30 secondes en cas de coupure, puis resynchronise les statuts à la reconnexion SSE. Les API, dont ce flux, sont exclues du cache du service worker.

## Migration depuis l'ancienne version (CSV)

Si tu viens d'une ancienne installation NetArise avec `devices.csv` :

```bash
npm install
npm run migrate
```

La commande `npm run migrate` exécute `scripts/migrate-csv-to-sqlite.js`. Elle nécessite une installation complète avec les dépendances de développement (`npm install`, ou `npm install --include=dev` si `NODE_ENV=production`), car `csv-parse` est une dépendance de développement. Une installation avec `npm install --omit=dev` ne suffit pas pour cette migration.

Le script lit `devices.csv` et insère les appareils dans `data/spark.db`. Les doublons sont ignorés. Tu peux ensuite supprimer `devices.csv`.

## Configuration du Wake-on-LAN sur Windows

1. **BIOS/UEFI** : activer "Wake-on-LAN", "Power on by PCI-E" ou similaire.
2. **Gestionnaire de périphériques** → carte réseau → onglet "Gestion de l'alimentation" : cocher _"Autoriser ce périphérique à sortir l'ordinateur du mode veille"_ et _"Autoriser uniquement un Magic Packet"_.
3. **Démarrage rapide** : Panneau de configuration → Options d'alimentation → décocher _"Activer le démarrage rapide"_ (sinon Windows hiberne au lieu de s'éteindre, et le WoL ne fonctionne pas après un shutdown).

## Utilisation

### Ajouter un appareil

1. Bouton "Ajouter un appareil"
2. Saisis nom, MAC (format libre — `XX:XX:XX:XX:XX:XX` ou `XXXXXXXXXXXX`) et optionnellement une adresse IPv4 dans le champ IP.
3. Spark utilise cette IP pour vérifier l'état online/offline et confirmer les réveils. Le ping ICMP est essayé d'abord ; en cas d'échec, les sondes TCP sont lancées en parallèle sur 22, 3389, 445 et 80, et s'arrêtent au premier succès. Un port de sonde configuré (entier de 1 à 65535) remplace cette liste.
4. Dans les options réseau avancées, renseigne éventuellement le broadcast IPv4 propre à l'appareil ou conserve un host de secours (IPv4, IPv6 ou nom d'hôte). Le bouton crayon permet de modifier ces champs ensuite ; laisse un champ vide pour l'effacer.

L'ordre de résolution est : IP explicite, host existant, puis première IPv4 valide dans la description. Au premier démarrage après mise à jour, Spark ajoute automatiquement les colonnes `ip`, `broadcast` et `probe_port` à SQLite et copie la première IPv4 valide des anciennes descriptions vers `ip`, sans modifier les descriptions. Cette migration s'exécute une seule fois ; effacer une IP plus tard ne relance pas cette copie. Les anciens exports JSON restent importables ; les nouveaux exports incluent les trois champs.

### Planifier les réveils

Dans **Planification**, sélectionne un appareil, une heure (`HH:MM`) et au moins un jour de la semaine, puis ajoute éventuellement un libellé (60 caractères maximum). Chaque appareil peut avoir jusqu’à 20 planifications. La liste permet d’activer, désactiver ou supprimer chaque entrée ; l’interrupteur **Mettre tous les réveils planifiés en pause**, accessible au clavier, suspend toutes les entrées sans modifier leur activation. Cette pause reste enregistrée après redémarrage. Une suppression d’appareil supprime ses planifications.

Le scheduler vérifie la minute courante au démarrage puis toutes les 30 secondes. Les heures et jours sont interprétés dans `SCHEDULER_TZ` (identifiant IANA, par exemple `Europe/Paris`), ou dans le fuseau du système si vide. Attention au fuseau du conteneur, qui peut être UTC. Un fuseau invalide empêche le démarrage avec une erreur française. `SCHEDULER_ENABLED=false` désactive les exécutions, tout en laissant la gestion disponible ; le remettre à `true` nécessite un redémarrage.

**Aucun rattrapage** : les minutes manquées pendant un arrêt, une pause ou un tick encore occupé sont ignorées. Une reprise pendant la minute prévue peut encore lancer cette minute si elle n’a pas été réservée. Une réservation atomique est persistée avant l’envoi : au plus une tentative par planification et par minute locale, même après redémarrage ou lors du retour à l’heure d’hiver (la minute répétée ne se rejoue pas). Au passage à l’heure d’été, une heure inexistante est ignorée. Un arrêt brutal après réservation peut donc laisser un statut « En cours » sans nouvel essai automatique ; la prochaine échéance reste active. La pause et la désactivation n’annulent pas un envoi déjà commencé.

La dernière exécution est l’instant UTC de la tentative, affiché dans le fuseau du navigateur. Le statut « Paquet envoyé » signifie que l’envoi UDP a réussi ; la confirmation de réveil reste dans l’historique et les événements SSE habituels. Les échecs sont isolés par planification, sans nouvel essai dans la même minute. L’historique utilise `triggered_by=schedule:<id>` et les événements `wake` (`sent`, `confirmed`, `timeout`, `failed`) restent disponibles. À l’arrêt SIGINT/SIGTERM, le timer est annulé et l’envoi en cours est attendu avant fermeture de SQLite.

La migration automatique SQLite `user_version=3` ajoute `schedules` (jours stockés en texte `1,2,3,4,5`, dimanche = 0, état activé par défaut) et `scheduler_settings` (pause). Elle préserve appareils, historique et tokens, sans relancer les migrations déjà appliquées. La clé `last_run_minute` conserve la minute locale réservée, indépendamment de `last_run_at` en UTC. Sauvegarde la base de façon cohérente avant toute mise à jour réelle.

Exemple de création via l’API authentifiée (avec une origine valide pour les écritures) : `POST /api/devices/1/schedules` avec `{"time":"08:30","days":[1,2,3,4,5],"label":"Bureau","enabled":true}`. `days` est un tableau non vide d’entiers uniques de 0 à 6 ; les chaînes, doublons et champs inconnus sont rejetés. `PATCH` accepte un sous-ensemble non vide des quatre champs. La pause se règle par `PUT /api/schedules/state` avec `{"paused":true}` ou `{"paused":false}`.

### Raccourcis iPhone

Chaque token autorise uniquement le réveil de l'appareil auquel il appartient. Tu peux créer plusieurs tokens par appareil (par exemple un par téléphone), les nommer, consulter leur dernière utilisation et les révoquer séparément.

1. Connecte-toi à Spark avec tes identifiants habituels et ouvre **Liens de réveil** dans le menu « … » de la carte de l'appareil.
2. Saisis éventuellement un libellé puis clique sur **Créer**.
3. Copie immédiatement l'URL avec token depuis le panneau ou la section **Liens**. Le token et son URL ne sont affichés qu'à la création, jusqu'à la fermeture du panneau, au masquage ou au rechargement ; ils ne seront pas récupérables ensuite. Crée un nouveau token si tu les perds et révoque l'ancien.
4. Dans l'app **Raccourcis** sur iPhone, crée un raccourci avec l'action **Obtenir le contenu de l'URL**, colle cette URL et conserve la méthode **GET**. Aucun en-tête Authorization n'est nécessaire.
5. Donne un nom au raccourci et ajoute-le à l'écran d'accueil ou utilise Siri.

Utilise **HTTPS** : le token est un secret transmis dans l'URL, et toute personne qui possède ce lien peut réveiller cet appareil. Ne partage pas ce lien publiquement. Spark masque les query strings dans ses logs applicatifs et envoie `Referrer-Policy: no-referrer`, mais les logs d'un reverse proxy peuvent contenir l'URL complète : configure leur masquage ou désactive la journalisation de ces URL. L'historique de navigation et le raccourci lui-même peuvent aussi conserver le lien.

Pour couper un accès, clique sur **Révoquer** dans la fiche de l'appareil ; supprimer l'appareil supprime aussi ses tokens. La liste affiche seulement le libellé, les dates et l'état, jamais le secret. Un renommage conserve la validité des URL générées, qui utilisent la MAC.

**Migration depuis l'ancienne méthode :** crée un token pour chaque appareil, remplace l'ancienne URL du raccourci par le lien secret et supprime son ancien en-tête Authorization. L'exception fondée sur le User-Agent `Shortcuts` a été retirée : sans token, `GET /wake/:nom` exige désormais une origine (`Origin` ou `Referer`) valide, ainsi que Basic Auth lorsque configurée. Les anciens raccourcis avec Basic Auth seul et sans origine doivent donc être mis à jour.

La migration SQLite vers `user_version=2` crée automatiquement la table des tokens, sans relancer la reprise des IP du lot précédent. Les secrets sont générés aléatoirement (32 octets) et seuls leurs hash SHA-256 sont stockés.

## Logs

Les logs vont sur `stdout`/`stderr` du conteneur, Docker se charge de la rotation (10 Mo × 5 fichiers).

```bash
docker-compose logs -f spark              # live
docker-compose logs --tail=200 spark      # historique
docker-compose logs spark 1>/dev/null     # seulement WARN/ERROR
```

## Endpoints API

| Méthode | Route                              | Description                                                                               |
| ------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| GET     | `/api/devices`                     | Liste les appareils                                                                       |
| POST    | `/api/devices`                     | Ajoute un appareil — `{ name, mac, description?, host?, ip?, broadcast?, probe_port? }`   |
| PATCH   | `/api/devices/:id`                 | Modifie nom, description, host et champs réseau ; `null` efface un champ réseau optionnel |
| DELETE  | `/api/devices/:mac`                | Supprime un appareil                                                                      |
| POST    | `/api/devices/:id/tokens`          | Crée `{label?}` et retourne `{id, token, url}` une seule fois                             |
| GET     | `/api/devices/:id/tokens`          | Liste les métadonnées des tokens, sans secret                                             |
| DELETE  | `/api/devices/:id/tokens/:tokenId` | Révoque un token de cet appareil                                                          |
| GET     | `/api/devices/:id/history`         | 20 derniers réveils                                                                       |
| GET     | `/api/schedules`                   | Liste toutes les planifications avec appareil, dernière tentative et statut               |
| POST    | `/api/devices/:id/schedules`       | Crée `{time, days, label?, enabled?}` (20 maximum par appareil)                           |
| PATCH   | `/api/schedules/:id`               | Modifie heure, jours, libellé et/ou activation                                            |
| DELETE  | `/api/schedules/:id`               | Supprime une planification                                                                |
| GET     | `/api/schedules/state`             | Lit `{paused:boolean}`                                                                    |
| PUT     | `/api/schedules/state`             | Modifie `{paused:boolean}` (persistant)                                                   |
| GET     | `/api/events`                      | Flux SSE authentifié de statut et de réveil                                               |
| GET     | `/api/status`                      | Statut online/offline via IP, host ou ancienne description                                |
| POST    | `/api/wake/:mac`                   | Réveille un appareil (réponse JSON)                                                       |
| GET     | `/wake/:nom`                       | Réveille un appareil ; token valide de cet appareil ou Basic + origine                    |
| GET     | `/health`                          | Healthcheck (bypass auth)                                                                 |

## Architecture

```
spark/
├── src/
│   ├── server.js              # bootstrap Express
│   ├── config.js              # variables d'env centralisées
│   ├── middleware/            # auth, rate limit
│   ├── routes/                # devices, wake, status, health
│   ├── services/              # db, deviceStore, wolSender, pinger
│   └── utils/                 # logger, mac, html
├── web/                       # front React + TypeScript + Tailwind + shadcn/ui
│   ├── index.html             # entrée Vite
│   └── src/                   # App, composants shadcn, hooks, API typée
├── public/                    # PWA: favicon.svg/.ico, PNG 192/512 + maskable, apple-touch-icon, splash iOS, manifest, offline.html, sw.js
├── dist/                      # build Vite (index, assets hachés, static.css, sw.js)
├── scripts/
│   ├── migrate-csv-to-sqlite.js
│   └── build-precache.js      # manifeste de précache généré après le build
├── tests/                     # node --test
├── data/spark.db              # DB SQLite (volume Docker)
├── Dockerfile                 # build Vite + runtime multi-stage, non-root, tini
└── docker-compose.yml
```

Les routes de planification et de gestion des tokens suivent les mêmes protections Basic Auth et gardes d'écriture que les appareils (Basic désactivée seulement si les identifiants ne sont pas configurés). Un token ne donne accès à aucune autre API. Seul `GET /wake/:nom?token=…` contourne Basic et l'origine pour l'appareil correspondant (nom, MAC ou id) ; les tokens invalides, révoqués ou d'un autre appareil renvoient le même 401 et comptent dans le limiteur d'échecs d'authentification. Le limiteur de réveil reste actif.

Le limiteur d'échecs d'authentification (`AUTH_RATE_LIMIT`, 5 par minute et par IP par défaut) ne compte que les refus réellement émis par l'authentification : 401 de Basic Auth et 401 des liens `/wake/…?token=…`. Les 404 de fichiers statiques, les 400 de validation, les 403 d'origine et les réponses réussies ne consomment plus le quota. Après le seuil, l'IP reçoit un 429 « Trop d'échecs d'authentification » pendant la fenêtre, y compris avec de bons identifiants ; le brute-force de mot de passe et de token reste donc freiné.

Stack : Node.js 22 ou plus récent (Node 26 dans l’image Docker), Express 5.3, better-sqlite3 13, Helmet, express-rate-limit 8. Le frontend est un build Vite (React 19, TypeScript, Tailwind CSS 4) qui utilise exclusivement les composants shadcn/ui et leurs primitives Radix. Aucun CDN, aucune police distante : Geist est embarquée par le build et la CSP reste `script-src 'self'`, `style-src 'self'`, `font-src 'self'`.

## Développement

```bash
npm install
cp .env.example .env
npm start                  # serveur Express sur le build dist/ (après npm run build)
npm run dev                # serveur Vite avec proxy vers Express (API sur :3000)
npm run build              # TypeScript + Vite + Tailwind statique + manifeste PWA
npm test                   # build puis tests (node --test, supertest)
npm run lint               # ESLint + vérification TypeScript
npm run format:check       # Prettier
```

Utilise Node.js 22 pour le développement et les dépendances natives SQLite. Si le Node par défaut est différent, lance les commandes via `npx --yes --package=node@22 --call "npm test"` (idem pour `npm run lint`, `npm run format:check` et `npm audit`). Après un changement de version Node, réinstalle les dépendances natives avec cette version.

ESLint 10.14 utilise `eslint.config.js` : règles recommandées et règles du projet, backend/scripts/tests en CommonJS Node, frontend TypeScript/React en modules navigateur et `public/sw.js` en environnement service worker. `npm run lint` exécute aussi `tsc -b`. Les exclusions `node_modules`, `data`, `coverage` et `dist` sont dans cette configuration. Voir le [guide de migration ESLint](https://eslint.org/docs/latest/use/configure/migration-guide).

## Cache PWA et mode hors ligne

`GET /sw.js` est servi par Express avant les fichiers statiques, sous la même authentification et CSP (`script-src 'self'`). Il porte `Cache-Control: no-cache`. Après le build Vite, `scripts/build-precache.js` écrit `dist/precache-manifest.json` avec les assets hachés et les fichiers PWA ; au démarrage, le serveur calcule un SHA-256 tronqué à 16 caractères à partir du worker et de ces fichiers. Aucun numéro de cache n'est à maintenir à la main. Redémarre Spark après une modification des assets.

Le précache couvre `offline.html`, `static.css`, les icônes (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, PNG 192/512 + maskable), les écrans de lancement iOS, le manifest, les polices et tous les assets `dist/assets/`. Les assets utilisent stale-while-revalidate : réponse du cache puis mise à jour en arrière-plan. Les navigations passent d’abord par le réseau et affichent `offline.html` si le réseau échoue ; aucune page authentifiée (`/` et `index.html` compris) n’est enregistrée. `/api/` (dont SSE), `/wake/` et `/health` contournent entièrement le worker. Les réponses non réussies ou redirigées, les autres origines et les URL d’assets avec query string ne sont jamais mises en cache. À l’activation, les anciens caches `spark-*` sont supprimés.

La page hors ligne est en français, utilise Tailwind compilé dans `static.css` et ne contient aucun script inline. Le serveur doit avoir été visité en ligne pour installer ce cache ; la gestion et le réveil des appareils nécessitent le réseau. Les mises à jour du worker suivent le cycle du navigateur ; HTTPS (ou localhost) est nécessaire à son enregistrement.

## Docker durci

L’image utilise Node 26 épinglé par version et digest multiarchitecture, un utilisateur non-root et `npm ci --omit=dev`. Compose conserve `./data:/app/data` comme seul stockage persistant : système racine en lecture seule, `/tmp` en tmpfs, toutes les capabilities retirées sauf `NET_RAW` pour ICMP, et `no-new-privileges:true` pour bloquer l'élévation de privilèges. Le dossier `./data` doit être accessible en écriture par l'utilisateur `app` de l'image ; ne change pas les droits d'une base existante sans vérifier son propriétaire.

Le mode réseau host de Compose sert au broadcast WoL sur le réseau local. Les tests isolés peuvent tourner en bridge avec un port publié et un volume temporaire ; ils ne valident pas le broadcast sur le LAN. ICMP dépend aussi du noyau et des permissions des sockets ping ; les sondes TCP restent disponibles en repli.

## Mises à jour

Dependabot vérifie chaque semaine npm, les GitHub Actions et l'image Docker ; les mises à jour mineures/patch sont regroupées par écosystème, avec au plus 3 PR ouvertes à la fois. Les montées de version majeure sont ignorées : elles se traitent à la main, car elles peuvent casser Spark (par exemple `better-sqlite3` ou Node). La CI exécute `npm audit --omit=dev --audit-level=high` en plus du lint, du formatage et des tests.

Sauvegarde `data/spark.db` avant toute mise à jour, avec une sauvegarde SQLite cohérente (API de sauvegarde SQLite, ou application arrêtée). La migration automatique doit être validée sur une copie de ta base avant une mise à jour en production.

```bash
git pull
docker-compose up -d --build
```

## Licence

MIT

## Interface et accessibilité

L’interface est reconstruite avec shadcn/ui (style `radix-nova`) et Tailwind CSS 4. Les
tokens shadcn définissent surfaces, texte, accent, rayons et focus dans `web/src/theme.css`.
L’identité suit le kit de marque v1 : fond `#050b10`, pistes cyan `#23e4fa`, impulsion ambre
`#ffba4c`, blanc froid `#e9f8ff` et contour `#1b3741`. Le thème sombre est le seul thème
maintenu : la classe `dark` est posée dès le HTML, `color-scheme: dark` est déclaré en CSS et
`meta theme-color` vaut `#050b10`. Il n’y a ni bascule de thème, ni token clair, ni suivi de
`prefers-color-scheme` ; le rendu reste sombre même si le système est en mode clair. L’ambre
est réservé au bouton « Réveiller » et aux retours d’envoi. Les contrastes des paires de
tokens sont vérifiés AA.
Le logo complet est centré tout en haut de la page, sur le même fond `#050b10` que le reste :
`public/spark-logo-480.webp` et `public/spark-logo-960.webp` (23 et 59 Ko) sont servis en
`srcset`, préchargés et précachés. Le master RGBA reste dans `brand/spark-logo-a-glow-cyan.png`.
Le symbole reste le favicon et l’icône PWA.
La page est unique et va à l’essentiel : le logo puis les appareils dominent, suivis des
planifications et des liens de réveil créés pendant la session. Les tags et l’import/export sont
repliés dans un bloc « Réglages » discret en bas de page. Il n’y a ni hero, ni carte de
statistiques, ni sur-titre en capitales, ni paragraphe d’introduction : les titres courts, les
libellés des contrôles et les icônes suffisent. Les états vides tiennent en quelques mots, les
détails d’un appareil (MAC, adresse, description, statut, historique) passent au second plan ou
dans le menu « … ». Un point cyan discret signale la connexion. Le pied de page ne garde qu’une
icône « Retour en haut ». La hiérarchie passe par les titres et les espacements, pas par des
lignes décoratives.
Aucun composant d’une autre bibliothèque n’est utilisé : boutons, cartes, dialogues, menus,
sélecteurs, cases, interrupteurs, tableaux, badges et notifications viennent de `shadcn`/Radix.
La grille des appareils s’adapte à la largeur ; le tableau des planifications devient une liste
de cartes sur mobile. Les zones tactiles principales font au moins 44 px.

Les icônes (favicon SVG/ICO, apple-touch-icon, 192/512 et maskable), le manifeste et les écrans
de lancement iOS sont dérivés du même symbole.

La page comprend un lien d’évitement, des repères et titres, des labels et des messages
liés aux champs. Les dialogues Radix piègent le focus, se ferment avec Échap et restituent le
focus. Le statut se lit en texte, et les mises à jour SSE, résultats de réveil et erreurs sont
annoncés dans des régions polies. Les animations respectent `prefers-reduced-motion`. Les
couleurs des tags restent conservées dans l’API et les exports ; les puces utilisent une palette
neutre pour garantir leur contraste, quelle que soit la couleur choisie.

L’import/export conserve les endpoints existants et ne contient ni tokens ni planifications.
L’import demande une confirmation, affiche le bilan et accepte au maximum 512 Ko. Les secrets
de tokens restent seulement en mémoire et disparaissent au rechargement.

Validation de cette refonte : Chromium headless, rendu 390×844 (iPhone) et 1280×900 en thème
sombre avec six appareils de démonstration, sans réveil réel, et vérification de l’absence
d’erreur console ou de violation CSP. Le parcours couvre les appareils, l’historique, les
tokens, les planifications, la pause, les tags, l’export et le repli hors ligne réel avec
service worker. Axe ne remonte aucune violation sur les pages testées. Les captures restent
hors Git sous `/tmp/opencode/spark-captures/`. Elles ne remplacent pas un essai sur iPhone
physique ni avec un lecteur d’écran réel.

Pour reprendre la validation : redémarrer le serveur après toute modification des assets afin
de recalculer le hash PWA, puis relancer sous Node 22 :

```bash
npx --yes --package=node@22 --call "npm run lint"
npx --yes --package=node@22 --call "npm run format:check"
npx --yes --package=node@22 --call "npm test"
```

Pour une prévisualisation isolée, utiliser une base temporaire sous `/tmp`, une écoute locale sur
un port libre, `AUTH_USER=` et `AUTH_PASS=`, `WOL_BROADCAST=127.0.0.1`,
`WOL_ALL_INTERFACES=false`, `WOL_REPEAT_DELAY_MS=0` et `SCHEDULER_ENABLED=false`.
Ne pas charger une base de production. Les essais automatisés rapides peuvent utiliser
`RATE_LIMIT_DISABLED=1` uniquement dans cette prévisualisation isolée : les téléchargements
parallèles d’assets et les connexions SSE peuvent sinon rencontrer le limiteur existant.

## Versions de Node prises en charge

Spark nécessite Node 22 ou plus récent (`better-sqlite3` 13 n'est plus compatible avec Node 20, arrivé en fin de vie). La CI teste Node 22, 24 et 26 ; l'image Docker utilise Node 26.

`better-sqlite3` 13 est compilé à l'installation : en dehors de Docker (dont l'image embarque déjà les outils), `npm install` demande `python3`, `make` et un compilateur C++.

## Migration Express 5.3 (novembre 2026)

Le [guide officiel Express 5](https://expressjs.com/en/guide/migrating-5/)
a été vérifié sur les routes et middlewares. Le routeur utilise path-to-regexp 8 :
les futurs jokers doivent être nommés (`/*splat`, ou `/{*splat}` pour inclure `/`).
Les routes actuelles utilisent des paramètres simples ; les deux chemins du tableau
`app.use` des planifications conservent leur garde et leurs paramètres.

`req.query` est désormais un getter avec parseur simple (objets sans prototype) :
conserver `Object.hasOwn(req.query, 'token')`, sans réaffectation de query. Les tokens
répétés ou structurés ne donnent aucun accès. Sans JSON parsé, `req.body` peut être
`undefined` ; garder les validations existantes. Les rejets des handlers async
arrivent maintenant au gestionnaire final 500 JSON, sans exposer le détail interne.
Les routes inconnues conservent la réponse Express 404 HTML après authentification.

Aucune méthode retirée n'est utilisée. L'ordre health/auth/token/gardes/SW/static/API,
la politique des dotfiles, `trust proxy` explicite et le cycle de vie SSE sont conservés.
Les types MIME statiques suivent Express 5 ; les clients doivent accepter le type
JavaScript standard. `tests/express5.test.js` couvre jokers, query ambiguë, body absent,
montages de planifications, rejet async et 404 avec le vrai gestionnaire du serveur.

## Migration Pino 10.4

La [note de version Pino 10](https://github.com/pinojs/pino/releases/tag/v10.0.0)
retire Node 18 ; Spark exige déjà Node 22+. Les options `level`, `base` et le
transport de développement `pino-pretty` restent compatibles. La
[signature officielle de `hooks.logMethod`](https://github.com/pinojs/pino/blob/v10.4.0/docs/api.md#logmethod)
conserve `method.apply(this, args)` : le hook de `src/utils/logger.js` continue de
masquer récursivement les query strings et champs sensibles avant sérialisation,
y compris pour les erreurs et loggers enfants. Aucun changement du format JSON
applicatif n'est nécessaire ; les tests de redaction et le transport de développement
sont vérifiés pendant la migration.

## Migration csv-parse 5 → 6.2.1 → 7.0.3

Le [changelog officiel csv-parse](https://github.com/adaltas/node-csv/blob/master/packages/csv-parse/CHANGELOG.md)
a été lu pour les changements de la version 6. Le script de reprise garde
`const { parse } = require('csv-parse/sync')` et ses options `columns`,
`skip_empty_lines`, `trim` : aucune option ni aucun code d'erreur retiré n'y figure.
Les tests `csvMigration` exécutent le vrai script sur des CSV temporaires
(champs entre guillemets, CRLF, doublons, MAC invalides et fichier malformé), puis
vérifient SQLite et l'idempotence. `csv-parse` reste une dépendance de développement :
installer les dépendances dev pour `npm run migrate`, avant la construction de l'image
production qui utilise `npm ci --omit=dev`.

La version 7.0.0 est décrite par les mainteneurs comme une publication majeure
accidentelle sans rupture supplémentaire d'API. La version 7.0.3 conserve l'export
CommonJS `csv-parse/sync` et corrige aussi le remplacement de prototype via les
colonnes CSV (correctif 7.0.2). Les versions 6 puis 7 ont été validées séparément
avec les mêmes tests de reprise ; aucune modification du script n'est nécessaire.

## Versions des dépendances (12 novembre 2026)

Planchers vérifiés avec `npm view <paquet> version` : better-sqlite3 13.1.1,
Express 5.3.0, express-rate-limit 8.7.4, Helmet 8.3.0, Pino 10.4.0,
@eslint/js 10.0.1, csv-parse 7.0.3, ESLint 10.14.0, globals 17.14.0,
pino-pretty 13.2.0, Prettier 3.10.1 et Supertest 7.3.2.
Les plages restent en `^` et `package-lock.json` verrouille l'installation.
La CI conserve les dernières majeures disponibles `actions/checkout@v7` et
`actions/setup-node@v7` (releases vérifiées : 7.0.1 et 7.1.0 respectivement).

La base Docker est `node:26.13.1-alpine3.24`, épinglée sur le digest réellement
résolu par `docker pull` puis `docker image inspect` :
`sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5`.
Les deux stages utilisent cette même référence multiarchitecture ; le patch Node
et la version Alpine sont explicites.

## Vérification isolée des mises à jour

Les contrôles du 12 novembre 2026 passent sous Node **22.23.5**, **24.22.3** et
**26.13.1** : lint, format et **168 tests réussis** pour chaque version. Sur cet hôte
sans compilateur, utiliser les conteneurs plutôt que `npm ci` sur l'hôte :

```bash
sh scripts/verify-in-docker.sh node:22-alpine
sh scripts/verify-in-docker.sh node:24-alpine
sh scripts/verify-in-docker.sh node:26.13.1-alpine3.24
sh scripts/verify-image-in-docker.sh
```

Le premier script copie le worktree monté en lecture seule, exclut `.env*` et `data/`,
installe python3/make/g++ puis exécute `npm ci`, lint, format et tests. Sous Node 26,
il lance aussi `scripts/smoke-server.js` : vrai serveur sur port éphémère, SQLite
jetable, `NODE_ENV=production`, `RATE_LIMIT_DISABLED` absent, UDP uniquement vers
127.0.0.1. Il exerce statique, CRUD, tags, import/export, tokens, wake, planifications,
statut, SSE, 404 et erreur JSON ; les trois limiteurs doivent répondre 429 au seuil.
Le JSON malformé conserve le 500 historique du gestionnaire global ; les erreurs
async sont désormais transmises à ce même gestionnaire par Express 5.

Le second script construit une image `spark-deps-test-*` unique, puis vérifie health
et l'écriture/relecture SQLite avec le durcissement Compose (read-only, tmpfs /tmp,
cap-drop ALL + NET_RAW, no-new-privileges), en bridge et sur port publié éphémère.
Ses conteneurs et son image sont supprimés à la sortie. Aucun test ne valide le WoL
sur le LAN, l'affichage iPhone ou l'exécution distante des GitHub Actions.

`npm outdated` est vide. `npm audit --omit=dev` ne trouve aucune vulnérabilité.
L'audit complet reste en échec (4 alertes modérées, toutes dev) : minimatch **10.2.6**,
via ESLint **10.14.0** et @eslint/config-array **0.23.5**, avec propagation à
@eslint/js **10.0.1** — [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249).
La plage affectée est `>=7.0.0 <11.0.1` et aucune 10.x corrigée n'est publiée.
`npm audit fix --force` propose de rétrograder ESLint en 9.39.5 ; conserver les dernières
majeures demandées et attendre une correction compatible, sans imposer minimatch 11
hors des plages supportées par ESLint. Le détail des versions, commits et preuves figure dans la
description de la PR de mise à jour et dans l’historique Git.

### Fermeture du logger de développement sous Node 26

Un contrôle répété a révélé un `SIGSEGV` intermittent à la sortie de tests SQLite
avec le transport pretty en worker ; il a été reproduit aussi avec Pino 9 et disparaît
en production sans worker. Le logger de développement utilise désormais le
[flux direct officiel pino-pretty](https://github.com/pinojs/pino-pretty#usage-as-a-stream)
avec `sync: true`, qui termine ses écritures avant la sortie. Le format pretty,
les niveaux et la redaction sont conservés ; les écritures dev sont synchrones.
La production conserve ses logs JSON sans dépendre de pino-pretty. Un test ouvre,
utilise et ferme SQLite dans dix processus courts de développement, puis vérifie
la sortie et le masquage des secrets. Le scénario deviceStore a aussi passé
30 répétitions après correction, sans modifier ses assertions ni désactiver les logs.
