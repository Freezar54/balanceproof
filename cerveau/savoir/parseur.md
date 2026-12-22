---
type: savoir
resume: Comment parser.js lit un relevé, et comment ajouter une banque
maj: 2026-12-22
---
# Parseur

Fichier : `web/parser.js`. Fonctions pures, sans DOM, montants en centimes entiers.

## Ordre des essais (`parseStatement`)
1. Lecture stricte : une date par ligne.
2. Les lignes sans date prennent la date du dessus.
3. Ordre inversé, si le relevé va du plus récent au plus ancien.
4. Découpage en plusieurs comptes ; chacun doit tomber juste.
5. Sinon, résultat strict avec un avertissement.

On s'arrête au premier essai dont les soldes sont justes : [[les-soldes-decident]].

## Ajouter une banque
1. Écrire d'abord un test dans `tests/layouts.test.js`, avec des données **inventées**.
2. En-tête de colonne inconnu : l'ajouter à `COLS`.
3. Libellé de solde inconnu : `OPENING` ou `CLOSING` ; `EITHER_BALANCE` si le même texte sert aux deux.
4. Sections à l'américaine sans signe : `SECTION_OUT`, `SECTION_IN`.

Les libellés s'écrivent sans accents et en minuscules (`norm`) ; dans `COLS`, aussi sans ponctuation (`cleanHeader`).

## Pièges
- Ordre jour/mois impossible à prouver : `$` présent → mois/jour, sinon jour/mois, avec avertissement.
- Un nouvel avertissement doit être traduit : [[textes-et-langues]].

Projet : [[balanceproof]]
