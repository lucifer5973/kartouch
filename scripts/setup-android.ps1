$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
npm install
if (-not (Test-Path 'android')) { npx cap add android }
node scripts/patch-android.js
node scripts/fetch-cores.js
npx cap sync android
npx cap open android
