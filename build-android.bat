@echo off
title Kartouch - fabrication de l'application Android
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-android.ps1"
echo.
pause
