@echo off
rem NEXUS de test : la version en developpement, a cote du vrai NEXUS (voir outils\nexus_test.py).
rem   double-clic                  : (re)lance le test avec les dernieres modifications
rem   NEXUS-test.bat --rafraichir  : recopie les vraies donnees dans le test
rem   NEXUS-test.bat --arreter     : arrete le test
chcp 65001 >nul
cd /d "%~dp0.."
".venv\Scripts\python.exe" outils\nexus_test.py %*
if errorlevel 1 pause
