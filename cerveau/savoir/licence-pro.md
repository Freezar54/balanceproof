---
type: savoir
resume: Quota gratuit et clés Pro vérifiées chez Polar
maj: 2026-12-22
---
# Licence Pro

- `web/config.js` : identifiants publics Polar (production) et prix affiché. Ce ne sont pas des secrets.
- `web/license.js` : la clé est vérifiée à l'activation puis une fois par semaine. Hors ligne ou serveur en panne : le Pro est conservé.
- Pour tester avec le sandbox Polar : changer la config **et** ajouter son adresse à la CSP de la page. À retirer avant de publier.

## Raccourcis acceptés
- Le quota gratuit est dans `localStorage`, donc réinitialisable.
- Une clé marche sur un nombre illimité de navigateurs. Si des clés circulent : « Limit Activations » chez Polar.

Projet : [[balanceproof]] · Voir [[rien-ne-sort-du-navigateur]]
