# BalanceProof

Relevé bancaire PDF → Excel ou CSV, vérifié contre les soldes. Tout reste sur l'ordinateur.

## Lancer (sans rien coder)
1. Double-cliquer sur `start.bat` dans ce dossier.
2. Le navigateur s'ouvre sur http://127.0.0.1:8765/ . Une fenêtre noire reste ouverte : c'est le serveur local.
3. Glisser un relevé PDF dans la zone, ou cliquer sur un exemple (« French statement »…).
4. Lire le badge :
   - vert « Verified » : solde d'ouverture + mouvements = solde de clôture, rien n'a été oublié ;
   - rouge « Does not reconcile » : vérifier les lignes avant d'utiliser le fichier ;
   - jaune « Not verified » : le relevé n'affiche pas de soldes à comparer.
5. Choisir Excel (.xlsx) ou un format CSV dans « Download as », puis cliquer « Download ».
6. Pour arrêter : fermer la fenêtre noire.

Si `start.bat` affiche « Python was not found » : installer Python depuis python.org (cocher « Add to PATH »).

## Pour le développeur
- `npm install` puis `npm test` (génère les relevés synthétiques dans `tests/fixtures/` et lance les tests).
- Aucune dépendance à l'exécution hors `web/vendor/` (pdf.js, Apache-2.0).
- Mémoire partagée entre IA : `cerveau/` (mode d'emploi dans `cerveau/LISEZMOI.md`), consignes dans `AGENTS.md`.
