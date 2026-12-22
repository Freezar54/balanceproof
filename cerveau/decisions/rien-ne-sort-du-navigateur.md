---
type: decision
resume: Aucun relevé n'est envoyé sur Internet ; seul appel externe, la clé Pro
maj: 2026-12-22
---
# Rien ne sort du navigateur

**Choix :** le PDF est lu sur l'appareil. Seule la clé de licence part, vers `api.polar.sh`.

**Pourquoi :** ce sont des données bancaires, et c'est un argument de vente affiché sur le site.

**Conséquence :** pas de statistiques, de CDN ni de service externe. La CSP de `web/index.html` bloque le reste ; l'élargir contredit la promesse.

Voir [[licence-pro]] · Projet : [[balanceproof]]
