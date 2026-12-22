---
type: projet
resume: Convertisseur de relevés bancaires PDF vers Excel/CSV ; but, carte du code, commandes
maj: 2026-12-22
---
# BalanceProof

Site statique qui convertit un relevé bancaire PDF en Excel ou CSV et vérifie que solde d'ouverture + mouvements = solde de clôture. Tout se passe dans le navigateur.

- Site : https://freezar54.github.io/balanceproof/ (mise en ligne : [[publication]])
- Gratuit : 3 téléchargements par jour. Pro : 9 €/mois ou 79 €/an ([[licence-pro]])

## Carte du code
| Besoin | Fichier |
|---|---|
| Lire les lignes, dates, montants, soldes ; CSV | `web/parser.js` → [[parseur]] |
| Extraire le texte du PDF (pdf.js) | `web/pdfread.js` |
| Export Excel | `web/xlsx.js` |
| Interface | `web/app.js`, `web/index.html`, `web/style.css` |
| Traduction française | `web/lang.js`, `web/fr/index.html` → [[textes-et-langues]] |
| Quota gratuit et clé Pro | `web/license.js`, `web/config.js` |
| Pages guides (SEO) | un dossier par guide dans `web/`, listé dans `web/sitemap.xml` |

## Commandes
- Tests : `npm install` puis `npm test`
- Lancer sous Windows : `start.bat` ; ailleurs : `python3 -m http.server 8765 --bind 127.0.0.1 -d web`

## Règles à ne pas casser
- [[rien-ne-sort-du-navigateur]]
- [[les-soldes-decident]]

## Limites connues
- PDF scannés lus dans le navigateur (`web/ocr.js`, tesseract.js, modèle anglais). « Vérifié » seulement si solde de départ et de fin correspondent. Photos JPG/PNG/WebP acceptées, une page par fichier.
