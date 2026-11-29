# Kartouch - fabrique l'application Android (fichier Kartouch-Android.apk) en une fois.
# Lancé par build-android.bat (double-clic). Prérequis : Android Studio installé et ouvert une fois.
# Tout est écrit dans android-build.log : en cas d'erreur, envoie ce fichier (ou une capture) à Claude.
# Option -PcTest (build-android-pc-test.bat) : ajoute les émulateurs pour PC (x86_64), pour un téléphone virtuel
# Android Studio fluide. L'APK est plus gros : pour un vrai téléphone, utilise build-android.bat.
param([switch]$PcTest)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$log = Join-Path $root 'android-build.log'
"Kartouch - fabrication Android - $(Get-Date)" | Set-Content -Path $log -Encoding UTF8

function Step($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan; "=== $t ===" | Add-Content $log }
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green; "OK $t" | Add-Content $log }
function Fail($t, $help) {
  Write-Host ""; Write-Host "  ECHEC : $t" -ForegroundColor Red
  if ($help) { Write-Host "  -> $help" -ForegroundColor Yellow }
  Write-Host ""; Write-Host "  Envoie une capture de cette fenetre (ou le fichier android-build.log) a Claude." -ForegroundColor Yellow
  "ECHEC $t $help" | Add-Content $log
  exit 1
}
# Lance un programme, garde tout dans le journal, et s'arrête proprement s'il échoue.
function Run($what, $exe, [string[]]$argList) {
  "> $exe $($argList -join ' ')" | Add-Content $log
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & $exe @argList 2>&1 | ForEach-Object { $l = "$_"; $l | Add-Content $log; if ($l -match 'error|FAILURE|What went wrong|BUILD|Exception|ERR!') { Write-Host "  $l" } }
  $code = $LASTEXITCODE; $ErrorActionPreference = $old
  if ($code -ne 0) {
    Write-Host ""; Write-Host "  Dernieres lignes du journal :" -ForegroundColor Yellow
    Get-Content $log -Tail 25 | ForEach-Object { Write-Host "  $_" }
    Fail "$what (code $code)" $null
  }
}

# ---------- 1. Node.js ----------
Step '1/7  Node.js'
$nodeDir = Join-Path $root 'runtime\node'
if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
  $sys = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($sys) { $nodeDir = Split-Path $sys.Source }
  else {
    Write-Host '  Node.js absent : installation portable dans runtime\node...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'get-node.ps1') -Dest (Join-Path $root 'runtime')
    if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) { Fail 'Node.js introuvable' 'Lance une fois start-jarvis-pc.bat (il installe Node.js), puis relance build-android.bat.' }
  }
}
$env:Path = "$nodeDir;$env:Path"
$npm = Join-Path $nodeDir 'npm.cmd'; $npx = Join-Path $nodeDir 'npx.cmd'
if (-not (Test-Path $npm)) { $npm = 'npm.cmd'; $npx = 'npx.cmd' }
Ok "Node.js $(& (Join-Path $nodeDir 'node.exe') --version)"

# ---------- 2. Java (celui fourni avec Android Studio) ----------
Step '2/7  Java (Android Studio)'
$cands = @($env:JAVA_HOME, "$env:ProgramFiles\Android\Android Studio\jbr", "$env:LOCALAPPDATA\Programs\Android Studio\jbr",
  "${env:ProgramFiles(x86)}\Android\Android Studio\jbr") + @(Get-Item "$env:LOCALAPPDATA\JetBrains\Toolbox\apps\*\*\jbr", 'D:\*\Android Studio\jbr', 'E:\*\Android Studio\jbr', 'F:\*\Android Studio\jbr', 'D:\Android Studio\jbr', 'E:\Android Studio\jbr',
  "$env:ProgramFiles\Eclipse Adoptium\jdk-2*", "$env:ProgramFiles\Microsoft\jdk-2*", "$env:ProgramFiles\Java\jdk-2*", "$env:ProgramFiles\Zulu\zulu-2*" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | ForEach-Object { $_.FullName })
# On prend Java 21 (le plus sur pour Gradle 8.14), sinon le premier plus recent (un vieux JAVA_HOME ne bloque plus la fabrication).
$java = $null; $major = 0; $seen = @()
foreach ($c in $cands) {
  if (-not $c -or -not (Test-Path (Join-Path $c 'bin\java.exe'))) { continue }
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $jv = (& (Join-Path $c 'bin\java.exe') -version 2>&1 | Select-Object -First 1) -as [string]
  $ErrorActionPreference = $old
  $m = if ($jv -match 'version "(\d+)') { [int]$Matches[1] } else { 0 }
  $seen += "$m ($c)"
  if ($m -eq 21) { $java = $c; $major = $m; break }
  if ($m -gt 21 -and -not $java) { $java = $c; $major = $m }
}
if (-not $java -and $seen.Count) { Fail "Java trop ancien : $($seen -join ', ')" 'Installe Java 21 gratuit (adoptium.net, "Temurin 21") ou mets a jour Android Studio, puis relance build-android.bat.' }
if (-not $java) { Fail 'Java introuvable' 'Installe Android Studio (gratuit : developer.android.com/studio), ouvre-le une fois, puis relance build-android.bat.' }
$env:JAVA_HOME = $java; $env:Path = "$java\bin;$env:Path"
Ok "Java $major ($java)"

# ---------- 3. SDK Android ----------
Step '3/7  SDK Android'
$sdk = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { $_ -and (Test-Path (Join-Path $_ 'platforms')) } | Select-Object -First 1
if (-not $sdk) { Fail 'SDK Android introuvable' "Ouvre Android Studio et termine l'assistant du premier lancement (choix Standard) : il telecharge le SDK. Puis relance build-android.bat." }
$env:ANDROID_HOME = $sdk; $env:ANDROID_SDK_ROOT = $sdk
if (-not (Test-Path (Join-Path $sdk 'licenses'))) { Write-Host "  Attention : licences du SDK pas encore acceptees. Si la fabrication echoue, ouvre Android Studio > Settings > Android SDK > SDK Tools et valide." -ForegroundColor Yellow }
Ok "SDK : $sdk"

# ---------- 4. Bibliothèques (Capacitor) ----------
Step '4/7  Bibliotheques (Capacitor)'
if (-not (Test-Path (Join-Path $root 'node_modules\@capacitor\android'))) { Run 'Installation des bibliotheques (npm install)' $npm @('install', '--no-audit', '--no-fund') }
Ok 'Capacitor pret'

# ---------- 5. Projet Android ----------
Step '5/7  Projet Android'
if (-not (Test-Path (Join-Path $root 'android'))) { Run 'Creation du projet Android' $npx @('cap', 'add', 'android') }
Run 'Ajout des plugins Kartouch' (Join-Path $nodeDir 'node.exe') @('scripts/patch-android.js')
$sdkProp = 'sdk.dir=' + ($sdk -replace '\\', '\\' -replace ':', '\:')
Set-Content -Path (Join-Path $root 'android\local.properties') -Value $sdkProp -Encoding ASCII
Ok 'Projet Android pret'

# ---------- 6. Emulateurs intégrés + interface ----------
Step '6/7  Emulateurs integres (coeurs libretro) et interface'
$jni = Join-Path $root 'android\app\src\main\jniLibs\arm64-v8a'
# V93 — toujours lancé : il ne télécharge que les émulateurs manquants (nouvelles consoles), les autres sont gardés.
Run 'Coeurs : ajout des emulateurs manquants' (Join-Path $nodeDir 'node.exe') @('scripts/fetch-cores.js')
$jniPc = Join-Path $root 'android\app\src\main\jniLibs\x86_64'
if ($PcTest) {
  Run 'Coeurs pour PC (telephone virtuel) : ajout des manquants' (Join-Path $nodeDir 'node.exe') @('scripts/fetch-cores.js', '--abi=x86_64')
} elseif (Test-Path $jniPc) {
  # Version pour vrai telephone : on retire les coeurs PC (APK plus leger).
  Remove-Item $jniPc -Recurse -Force
  Ok 'Coeurs pour PC retires (version telephone)'
}
# V94 - EmulatorJS inclus dans l'appli : les consoles sans emulateur integre marchent aussi hors ligne.
$ejs = Join-Path $root 'www\emulatorjs\data\loader.js'
if (-not (Test-Path $ejs)) {
  Write-Host '  Telechargement d''EmulatorJS (une seule fois, quelques minutes)...'
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & (Join-Path $nodeDir 'node.exe') 'scripts/fetch-emulatorjs.js' 2>&1 | ForEach-Object { "$_" | Add-Content $log; Write-Host "  $_" }
  $ErrorActionPreference = $old
  if (Test-Path $ejs) { Ok 'EmulatorJS inclus (jeu hors ligne)' } else { Write-Host '  ! EmulatorJS non telecharge : les consoles de secours demanderont Internet' -ForegroundColor Yellow }
} else { Ok 'EmulatorJS deja present' }
Run 'Copie de l''interface dans le projet' $npx @('cap', 'sync', 'android')
Ok 'Interface copiee'
Run 'Allegement d''EmulatorJS pour Android' (Join-Path $nodeDir 'node.exe') @('scripts/prune-android-ejs.js')

# ---------- 7. Fabrication ----------
Step '7/7  Fabrication de l''application (la 1re fois : 5 a 20 minutes)'
Push-Location (Join-Path $root 'android')
try { Run 'Fabrication (Gradle)' (Join-Path $root 'android\gradlew.bat') @('assembleDebug', '--console=plain') } finally { Pop-Location }
$apk = Join-Path $root 'android\app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { Fail 'Fichier APK introuvable apres la fabrication' $null }
$out = Join-Path $root $(if ($PcTest) { 'Kartouch-Android-PC-test.apk' } else { 'Kartouch-Android.apk' })
Copy-Item $apk $out -Force
Ok "Application prete : $out ($([math]::Round((Get-Item $out).Length / 1MB)) Mo)"

# ---------- Bonus : installation directe si le téléphone est branché ----------
$adb = Join-Path $sdk 'platform-tools\adb.exe'
if (Test-Path $adb) {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $devs = & $adb devices 2>$null | Select-String -Pattern "`tdevice$"
  if ($devs) {
    Write-Host ''; Write-Host '  Telephone detecte : installation...' -ForegroundColor Cyan
    & $adb install -r $out 2>&1 | ForEach-Object { Write-Host "  $_"; "$_" | Add-Content $log }
    if ($LASTEXITCODE -eq 0) { Ok 'Kartouch installe sur ton telephone !' }
  }
  $ErrorActionPreference = $old
}
Write-Host ''
Write-Host '  TERMINE. Copie Kartouch-Android.apk sur ton telephone et ouvre-le pour l''installer' -ForegroundColor Green
Write-Host '  (ou branche le telephone en USB avec le debogage USB actif, et relance : il s''installera tout seul).' -ForegroundColor Green
'TERMINE' | Add-Content $log
