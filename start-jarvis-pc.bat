@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "PORT=17839"

rem --- Arret d'un ancien Desktop Bridge qui occuperait encore le port ---
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:"127\.0\.0\.1:%PORT% .*LISTENING"') do (
  for /f "tokens=1 delims=," %%I in ('tasklist /fi "PID eq %%P" /fo csv /nh') do (
    set "IMG=%%~I"
    if /i "!IMG!"=="node.exe" taskkill /F /PID %%P >nul 2>&1 && echo Ancien bridge Kartouch arrete ^(PID %%P^).
    if /i "!IMG!"=="powershell.exe" taskkill /F /PID %%P >nul 2>&1 && echo Ancien bridge Kartouch arrete ^(PID %%P^).
    if /i "!IMG!"=="pwsh.exe" taskkill /F /PID %%P >nul 2>&1 && echo Ancien bridge Kartouch arrete ^(PID %%P^).
  )
)

rem --- Moteur du bridge : Node.js du PC, sinon copie portable de Kartouch (installee toute seule la 1re fois) ---
rem Le bridge Node installe aussi les emulateurs automatiquement.
set "NODE="
where node >nul 2>&1 && set "NODE=node"
if not defined NODE if exist "runtime\node\node.exe" set "NODE=runtime\node\node.exe"
if not defined NODE call :getnode
if defined NODE goto :nodebridge

echo Node.js indisponible : bridge PowerShell (sans installation automatique des emulateurs).
where powershell >nul 2>&1 || ( echo Windows PowerShell introuvable. & pause & exit /b 1 )
start "Kartouch Desktop Bridge" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0desktop-bridge.ps1" -Port %PORT%
goto :open

:nodebridge
start "Kartouch Desktop Bridge" /min cmd /c ""%NODE%" desktop-bridge.js"
rem V118 : ouverture selon le mode console (plein ecran dans le navigateur par defaut si demande)
timeout /t 2 /nobreak >nul
"%NODE%" pc-console.js open >nul 2>&1 && exit /b 0
start "Kartouch" http://127.0.0.1:%PORT%/app
exit /b 0

:getnode
echo.
echo  Premiere utilisation : Kartouch installe son moteur (Node.js portable, environ 30 Mo).
echo  Rien n'est installe dans Windows : tout reste dans le dossier runtime de Kartouch.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\get-node.ps1" -Dest "%~dp0runtime"
if exist "runtime\node\node.exe" set "NODE=runtime\node\node.exe"
exit /b 0

:open
timeout /t 2 /nobreak >nul
start "Kartouch" http://127.0.0.1:%PORT%/app
exit /b 0
