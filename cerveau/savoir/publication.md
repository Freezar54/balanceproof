---
type: savoir
resume: Mettre le site en ligne (branche gh-pages = contenu de web/)
maj: 2026-12-22
---
# Publication

- `main` contient le projet. La branche `gh-pages` contient le **contenu** de `web/` à sa racine.
- Pousser sur `main` ne met donc rien en ligne : il faut aussi reporter `web/` sur `gh-pages`. Aucune automatisation n'est dans le dépôt.
- Le cerveau est hors de `web/` : il n'apparaît pas sur le site, mais reste lisible dans le dépôt public.
- Publier seulement à la demande de l'utilisateur, après `npm test`.

Projet : [[balanceproof]]
