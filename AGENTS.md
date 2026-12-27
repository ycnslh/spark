# Spark

Lire `claude.md` pour les conventions détaillées. Le serveur Express démarre
dans `src/server.js` (CommonJS). L’interface React et TypeScript vit dans
`web/src/`. Réutiliser les composants shadcn/ui, Tailwind et les variables de
`web/src/theme.css`. Garder les messages accessibles en français.

- Conserver uniquement les empreintes des jetons. Exclure les secrets, les URL
  avec paramètres et les données des appareils des journaux et des exemples.
- Préserver la reconnexion SSE et la reprise par sondage. Le service worker
  doit ignorer `/api/`, `/wake/` et `/health`. Ne pas mettre en cache le HTML
  authentifié. Le build produit le précache, modifier les sources dans le dépôt.

## Validation locale

À la racine avec Node 22, 24 ou 26, lancer `npm ci`, `npm run lint`,
`npm run format:check` et `npm test`. Le script pretest reconstruit le frontend.
Utiliser les tests natifs Node, des bases SQLite temporaires, des horloges
contrôlées et des simulations pour le ping et le réveil. Aucun paquet WoL réel
pendant les tests. Éviter Compose pour valider en local, il utilise le réseau hôte.

Demander un accord explicite avant toute opération sur le LAN, migration de
données réelles ou mise en production. Conserver le déclenchement exclusivement
manuel de `deploy-pixel.yml` et suivre `docs/deploiement.md`.
