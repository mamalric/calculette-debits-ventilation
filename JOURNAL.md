# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-12-15 (carte validée)

- Marius valide la carte (version 1) et les choix faits : répartition des entrées d'air proposée, simultanéité saisie et justifiée hors logements, 24 m³ par occupant pour les fenêtres des locaux de réunion, restauration et vente.

## 2026-12-15 (entrées d'air, double flux, fenêtres, foisonnement, publication)

- Demande de Marius : ajouter les entrées d'air, le soufflage d'une double flux, le foisonnement et l'aération par les fenêtres, garder le règlement sanitaire type, et publier comme les autres calculettes.
- Textes relus : NF DTU 68.3 P1-1-1 (§ 5.1.8), P1-1-2 (§ 5.1.2, tableaux 2 et 3), P1-1-4 (§ 5.1 et annexe C), Code du travail art. R. 4222-4 et R. 4222-5, règlement type art. 66, arrêté de 1982 art. 6.
- Choix faits : la répartition des entrées d'air est une proposition à partir du tableau 2 ; en double flux le soufflage égale l'extraction, chambres à débit fixe ; hors logements, la simultanéité est saisie et justifiée, aucun texte ne la fixe ; réunion, restauration et vente prennent 24 m³ par occupant pour les fenêtres, choix prudent.
- Publication : dépôt public, GitHub Pages depuis `main`, carte en bêta sur le Hub B27.

## 2026-12-15 (création)

- Demande de Marius : un premier module pour compléter sa collection, le tableau des débits de ventilation, pour que la skill des notes de calcul s'en serve au lieu de calculer elle-même.
- Valeurs relues dans l'arrêté du 24 mars 1982 (art. 3 et 4), le Code du travail (art. R. 4222-6) et le règlement sanitaire type (art. 62, 64.1 et 64.2).
- Calculette codée, essayée dans un navigateur (clair, sombre, 600 px), note de 5 pages produite par la skill des notes de calcul.
- Comparée à l'ancien moteur `ventilation.py` sur 272 logements : mêmes débits. La skill des notes de calcul renvoie désormais à cette calculette (ligne 01 de sa table, besoin retiré de la liste des calculettes à créer).
- Carte à valider.
