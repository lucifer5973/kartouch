@echo off
title Kartouch - application Android pour le telephone virtuel du PC
cd /d "%~dp0"
echo Version de TEST pour le telephone virtuel d'Android Studio (fluide sur PC).
echo Lance d'abord le telephone virtuel : Kartouch s'y installera tout seul a la fin.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-android.ps1" -PcTest
echo.
pause
