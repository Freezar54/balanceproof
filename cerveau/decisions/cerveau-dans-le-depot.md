---
type: decision
resume: Pourquoi des fichiers Markdown, pourquoi ici, et comment déménager
maj: 2026-12-22
---
# Le cerveau est un dossier Markdown

**Choix :** des fichiers texte versionnés par git, sans base de données ni service.

**Pourquoi :** toutes les IA lisent le Markdown, Obsidian l'affiche en graphe, git garde l'historique.

**Limite :** ce dépôt est public. Le cerveau ne parle donc que de [[balanceproof]], avec des informations déjà publiques.

**Déménager vers un dépôt privé :** copier `cerveau/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` et le script `cerveau` de `package.json`. Les chemins de code des notes sont alors à adapter : l'outil les cherche dans le même dépôt.
