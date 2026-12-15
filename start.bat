@echo off
REM ====================================================================
REM  Calculette Debits de ventilation - lanceur Windows (double-clic)
REM  Sert le dossier en local (http://localhost:8799) et ouvre l'accueil.
REM  Sans Python, ouvre directement index.html dans le navigateur.
REM  Fermer cette fenetre arrete le serveur.
REM ====================================================================
chcp 65001 >nul
cd /d "%~dp0"
set "PORT=8799"

where python >nul 2>nul
if errorlevel 1 (
    echo Python introuvable : ouverture directe de index.html.
    start "" "%~dp0index.html"
    exit /b 0
)

start "" "http://localhost:%PORT%/index.html"
echo Calculette Debits de ventilation : http://localhost:%PORT%/index.html
echo Fermez cette fenetre pour arreter le serveur.
python -m http.server %PORT% --bind 127.0.0.1
if errorlevel 1 (
    echo.
    echo Le serveur n'a pas demarre : le port %PORT% est peut-etre deja pris.
    echo Ouverture directe de index.html.
    start "" "%~dp0index.html"
    pause
)
