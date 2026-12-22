---
type: aide
resume: Mode d'emploi pour l'humain (Obsidian, autres IA, routine)
maj: 2026-12-22
---
# Mode d'emploi

Le cerveau est un dossier de notes Markdown reliées entre elles. L'IA lit deux pages courtes au lieu de réexplorer tout le projet.

## Le voir comme sur les réseaux
1. Installer Obsidian (gratuit), puis « Ouvrir un dossier comme coffre » et choisir `cerveau`.
2. Ouvrir la « vue graphique » : chaque point est une note, chaque trait un lien `[[...]]`.

## L'utiliser avec une IA
- **Claude Code** lit `CLAUDE.md` tout seul, **Gemini CLI** lit `GEMINI.md`, **Codex** et d'autres lisent `AGENTS.md`.
- **IA sans accès aux fichiers** (un simple chat) : coller le contenu de `EN-COURS.md` et de la fiche projet. `npm run -s cerveau -- pack balanceproof` prépare ce texte d'un coup.

## Phrases utiles
- « Où en est-on ? »
- « Note cette décision dans le cerveau. »
- « On s'arrête là, mets le cerveau à jour. »

## Rangement
| Dossier | Contenu |
|---|---|
| `EN-COURS.md` | L'état présent, réécrit à chaque fois |
| `projets/` | Une fiche par projet |
| `savoir/` | Fonctionnement et pièges |
| `decisions/` | Un choix et sa raison |
| `journal/` | Ce qui a été fait, jour par jour |
| `modeles/` | Notes à copier |
