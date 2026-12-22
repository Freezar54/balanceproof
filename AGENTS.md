# Consignes pour toute IA qui travaille ici

La mémoire du projet (état, décisions, pièges, journal) est dans le dépôt privé `Freezar54/cerveau-ia`.
- Accessible : lire son `AGENTS.md` puis son `EN-COURS.md` au début, et le mettre à jour à la fin d'une tâche.
- Inaccessible : le dire à l'utilisateur et continuer. Ne pas recréer de mémoire ici : ce dépôt est **public**.

## Règles techniques
- Aucun relevé ne quitte le navigateur. Seul appel externe de l'application : la clé Pro, vers `api.polar.sh`. Ne pas élargir la CSP.
- « Vérifié » seulement si les soldes le prouvent. Ne jamais deviner ni masquer un écart pour obtenir du vert.
- Montants en centimes entiers. Tests avec des relevés **inventés** uniquement.
- Pages d'accueil : modifier `tools/home.html` ou `tools/home-texts.mjs`, puis `npm run build`. Jamais les `index.html` générés.
- Un texte anglais changé dans l'outil doit l'être aussi dans `web/lang.js`, où il sert de clé.
- Avant tout envoi : `npm test`.
- Le site est la branche `gh-pages`, qui contient le contenu de `web/`. La mettre à jour seulement à la demande de l'utilisateur.
