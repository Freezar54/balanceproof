---
type: savoir
resume: Où changer un texte de la page d'accueil ou de l'outil, et ses traductions
maj: 2026-12-22
---
# Textes et langues

- **Pages d'accueil** (en, es, pt, de, fr) : ne jamais modifier `web/index.html` ni `web/<langue>/index.html` à la main. Changer `tools/home.html` (structure) ou `tools/home-texts.mjs` (textes), puis `npm run build`. Un test échoue si l'on oublie.
- **Textes de l'outil** : la clé de traduction est le **texte anglais lui-même** dans `TEXTS` (`web/lang.js`). Changer l'anglais sans changer la clé casse les quatre traductions.
- `{}` remplace une valeur ; il en faut autant dans chaque langue.
- `tests/lang.test.js` vérifie `web/app.js` et `web/license.js`. Il ne vérifie pas les avertissements de `web/parser.js` : les ajouter à `TEXTS` à la main, chiffres remplacés par `{}`.
- Nouvelle page : l'ajouter à `web/sitemap.xml`.

Projet : [[balanceproof]]
