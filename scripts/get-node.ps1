# Kartouch — installe Node.js « portable » dans runtime\node (aucune installation Windows, aucun droit administrateur).
# Lancé automatiquement par start-jarvis-pc.bat la première fois, si Node.js n'est pas déjà sur le PC.
# Source : nodejs.org uniquement, archive vérifiée avec la somme SHA-256 publiée par Node.js.
param([Parameter(Mandatory = $true)][string]$Dest)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # sinon Invoke-WebRequest est très lent sous Windows PowerShell 5
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
$rel = $index | Where-Object { $_.lts -and $_.version -like 'v22.*' } | Select-Object -First 1
if (-not $rel) { $rel = $index | Where-Object { $_.lts } | Select-Object -First 1 }
$v = $rel.version
$name = "node-$v-win-x64"
$zip = Join-Path $env:TEMP "$name.zip"
Write-Host "  Telechargement de Node.js $v (environ 30 Mo)..."
Invoke-WebRequest -Uri "https://nodejs.org/dist/$v/$name.zip" -OutFile $zip -UseBasicParsing

$sums = (Invoke-WebRequest -Uri "https://nodejs.org/dist/$v/SHASUMS256.txt" -UseBasicParsing).Content
$line = ($sums -split "`n") | Where-Object { $_ -match ("\s" + [regex]::Escape("$name.zip") + "\s*$") } | Select-Object -First 1
$expected = ($line -split '\s+')[0].ToLower()
$actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
if (-not $expected -or $expected -ne $actual) { Remove-Item -LiteralPath $zip -Force; throw 'Archive Node.js corrompue (somme de controle incorrecte).' }

New-Item -ItemType Directory -Force -Path $Dest | Out-Null
$target = Join-Path $Dest 'node'
if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
Expand-Archive -LiteralPath $zip -DestinationPath $Dest -Force
Rename-Item -LiteralPath (Join-Path $Dest $name) -NewName 'node'
Remove-Item -LiteralPath $zip -Force
Write-Host "  Node.js $v pret."
