---
type: savoir
resume: Où changer un texte de l'interface et sa traduction française
maj: 2026-12-22
---
# Textes et langues

- La clé de traduction est le **texte anglais lui-même** dans `FR` (`web/lang.js`). Changer l'anglais sans changer la clé casse le français.
- `{}` remplace une valeur ; il en faut autant dans les deux langues.
- `tests/lang.test.js` vérifie `web/app.js` et `web/license.js`. Il ne vérifie pas les avertissements de `web/parser.js` : les ajouter à `FR` à la main, chiffres remplacés par `{}`.
- Le HTML n'est pas traduit automatiquement : reporter tout changement de `web/index.html` dans `web/fr/index.html`.
- Nouvelle page : l'ajouter à `web/sitemap.xml`.

Projet : [[balanceproof]]
