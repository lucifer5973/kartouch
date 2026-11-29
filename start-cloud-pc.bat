@echo off
chcp 65001 >nul
title Kartouch Cloud - test sur ce PC
cd /d "%~dp0cloud"
echo.
echo  ==== KARTOUCH CLOUD : test sur ce PC ====
echo.
where docker >nul 2>nul
if errorlevel 1 (
  echo  [X] Docker n'est pas installe.
  echo      Installe Docker Desktop : https://www.docker.com/products/docker-desktop/
  echo      puis redemarre le PC, ouvre Docker Desktop une fois, et relance ce fichier.
  pause & exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo  [X] Docker Desktop n'est pas demarre. Ouvre-le, attends "Engine running", puis relance ce fichier.
  pause & exit /b 1
)
docker image inspect jarvis-cloud-emulators:latest >nul 2>nul
if errorlevel 1 (
  echo  [1/2] Construction de l'image des emulateurs : 10 a 20 minutes la premiere fois, environ 3 Go...
  docker build -t jarvis-cloud-emulators:latest emulators
  if errorlevel 1 ( echo  [X] La construction a echoue : copie le message ci-dessus et envoie-le. & pause & exit /b 1 )
) else (
  echo  [1/2] Image des emulateurs deja construite. ^(Pour la refaire : docker rmi jarvis-cloud-emulators^)
)
echo  [2/2] Demarrage du serveur Kartouch Cloud...
docker compose -f docker-compose.local.yml up -d
if errorlevel 1 ( echo  [X] Demarrage impossible : copie le message ci-dessus et envoie-le. & pause & exit /b 1 )
echo.
echo  [OK] Serveur pret. Dans Kartouch : bouton CLOUD
echo       Adresse : http://127.0.0.1:8090
echo       Cle     : jarvis-test-local
echo.
echo  Journal du serveur : docker compose -f cloud\docker-compose.local.yml logs -f
echo  Arreter            : docker compose -f cloud\docker-compose.local.yml down
echo.
pause
