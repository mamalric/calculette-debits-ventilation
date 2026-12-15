---
id: 2026-12-15-calculette-debits-ventilation    # AAAA-MM-JJ-slug, écrit une fois, jamais modifié (même si le dossier bouge)
nom: Calculette Débits de ventilation
type: application
statut: actif
pitch: Débits de ventilation réglementaires d'un bâtiment, par logement et par local, totaux par réseau et note de calcul B27.
cree: 2026-12-15
maj: 2026-12-15
tags: [ventilation, debits, reglementation, calculette, note-de-calcul]
stack: HTML + CSS + JS vanilla, une seule page, sans build
lancer: ouvrir index.html, ou double-clic sur start.bat (serveur local, port 8799)
site: https://mamalric.github.io/calculette-debits-ventilation/
depot: https://github.com/mamalric/calculette-debits-ventilation
---

# Calculette Débits de ventilation

## Objectif
Établir en une saisie le tableau des débits de ventilation d'un bâtiment et la note de calcul qui revient sur chaque affaire, sans que la skill des notes de calcul ait à calculer de son côté.

## État actuel
Première version publiée le 2026-12-15 à la demande de Marius : https://mamalric.github.io/calculette-debits-ventilation/. Moteur `src/debits.js` (arrêté du 24 mars 1982 ; Code du travail, art. R. 4222-5 et R. 4222-6 ; règlement sanitaire départemental type, art. 64 et 66 ; NF DTU 68.3 pour les entrées d'air, la double flux et le foisonnement ; débit imposé avec son origine), page, note de calcul B27, pilotage par une IA (`b27-outil 1`, préfixe `debits_`). Tests : `node tests/test_debits.js`, dont la concordance avec l'aide au débit de la Calculette Gaines. La carte n'est pas encore validée.

## Prochaine étape
Essai par Marius sur une affaire réelle, et validation de la carte.

## Ce que l'outil ne fait pas
Dimensionnement des conduits et fuites de réseau, débits, entrées d'air et foisonnement d'une ventilation hygroréglable (avis technique), locaux à pollution spécifique autres que sanitaires, linge et cuisines collectives. Le règlement sanitaire repris est le règlement type : choix de Marius, celui du département étant trop au cas par cas.
