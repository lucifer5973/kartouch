@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js est requis. Installe Node.js puis relance ce fichier.&pause&exit /b 1)
node desktop-bridge.js
pause
