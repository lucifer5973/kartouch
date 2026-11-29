param([int]$Port = 17839)
# Kartouch Desktop Bridge PowerShell 3.0 — V50
# Même API et mêmes règles de sécurité que desktop-bridge.js (voir ce fichier pour le détail).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web

$Version   = 'Kartouch Desktop Bridge PowerShell 3.0'
$AppRoot   = Split-Path -Parent $MyInvocation.MyCommand.Path
# V100 : un seul dossier de jeux pour toutes les versions (comme desktop-bridge.js / games-home.js)
$AppDrive  = [System.IO.Path]::GetPathRoot((Resolve-Path $AppRoot).Path).ToUpper()
$SysDrive  = ($env:SystemDrive + '\').ToUpper()
$GamesDir  = if ($env:JARVIS_GAMES_DIR) { $env:JARVIS_GAMES_DIR } elseif ($AppDrive -ne $SysDrive) { Join-Path $AppDrive 'Kartouch Jeux' } else { Join-Path $env:USERPROFILE 'Kartouch Jeux' }
$EnginesJson = Join-Path $AppRoot 'engines.json'
# V106 : Retrova s'appelle maintenant Kartouch. Si seul l'ancien dossier « Retrova Jeux » existe, il est renommé
# (les jeux ne bougent pas de disque) ; si les deux existent, le bridge Node range les jeux sans rien écraser.
$OldGamesDir = Join-Path (Split-Path $GamesDir -Parent) 'Retrova Jeux'
if (-not $env:JARVIS_GAMES_DIR -and (Test-Path -LiteralPath $OldGamesDir) -and -not (Test-Path -LiteralPath $GamesDir)) {
  try { Rename-Item -LiteralPath $OldGamesDir -NewName (Split-Path $GamesDir -Leaf) -ErrorAction Stop } catch { }
}
New-Item -ItemType Directory -Force -Path $GamesDir | Out-Null
$GamesDirFull = [IO.Path]::GetFullPath($GamesDir).TrimEnd('\')

$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$tokBytes = New-Object byte[] 32; $rng.GetBytes($tokBytes)
$Token = -join ($tokBytes | ForEach-Object { $_.ToString('x2') })
$AllowedHosts = @("127.0.0.1:$Port", "localhost:$Port")

# id → libellé, exécutables possibles, dossier usuel, arguments ({ROM} = chemin du jeu)
$Engines = [ordered]@{
  ppsspp      = @{ label='PPSSPP (PSP)';             exe=@('PPSSPPWindows64.exe','PPSSPPWindows.exe'); dir='PPSSPP';      args=@('{ROM}'); full=@('--fullscreen','--escape-exit') }
  pcsx2       = @{ label='PCSX2 (PS2)';              exe=@('pcsx2-qt.exe','pcsx2.exe');                dir='PCSX2';       args=@('--','{ROM}'); full=@('-fullscreen') }
  duckstation = @{ label='DuckStation (PS1)';        exe=@('duckstation-qt-x64-ReleaseLTCG.exe','duckstation-qt.exe','duckstation-nogui-x64-ReleaseLTCG.exe'); dir='DuckStation'; args=@('{ROM}'); full=@('-fullscreen') }
  dolphin     = @{ label='Dolphin (GameCube / Wii)'; exe=@('Dolphin.exe');                             dir='Dolphin';     args=@('-e','{ROM}'); full=@('-C','Dolphin.Display.Fullscreen=True','-C','Dolphin.Interface.ConfirmStop=False') }
  cemu        = @{ label='Cemu (Wii U)';             exe=@('Cemu.exe');                                dir='Cemu';        args=@('-g','{ROM}') }
  rpcs3       = @{ label='RPCS3 (PS3)';              exe=@('rpcs3.exe');                               dir='RPCS3';       args=@('{ROM}') }
  xemu        = @{ label='xemu (Xbox)';              exe=@('xemu.exe');                                dir='xemu';        args=@('-dvd_path','{ROM}') }
  xenia       = @{ label='Xenia (Xbox 360)';         exe=@('xenia_canary.exe','xenia.exe');            dir='Xenia';       args=@('{ROM}') }
  vita3k      = @{ label='Vita3K (PS Vita)';         exe=@('Vita3K.exe');                              dir='Vita3K';      args=@('{ROM}') }
  azahar      = @{ label='Azahar (3DS)';             exe=@('azahar.exe','azahar-qt.exe');              dir='Azahar';      args=@('{ROM}') }
  flycast     = @{ label='Flycast (Dreamcast)';      exe=@('flycast.exe');                             dir='Flycast';     args=@('{ROM}') }
  melonds     = @{ label='melonDS (DS)';             exe=@('melonDS.exe');                             dir='melonDS';     args=@('{ROM}'); full=@('-f') }
  play        = @{ label='Play! (PS2 sans BIOS)';    exe=@('Play.exe');                                dir='Play';        args=@('--disc','{ROM}'); full=@('--fullscreen') }
  gearsystem  = @{ label='Gearsystem (Master System / Game Gear)'; exe=@('Gearsystem.exe','gearsystem.exe'); dir='Gearsystem'; args=@('{ROM}') }
  clownmdemu  = @{ label='ClownMDEmu (Mega Drive)';  exe=@('clownmdemu-frontend.exe','clownmdemu.exe','ClownMDEmu.exe'); dir='ClownMDEmu'; args=@('{ROM}') }
}
$GameExts = @('.nds','.iso','.cso','.chd','.pbp','.cue','.bin','.img','.ccd','.sub','.m3u','.gdi','.cdi','.raw','.gcm','.gcz','.rvz','.wia','.wbfs','.ciso','.wud','.wux','.wua','.rpx','.xex','.3ds','.cci','.cia','.cxi','.vpk','.zip','.7z','.ecm','.mds','.mdf','.sms','.gg','.sg','.md','.gen','.smd')

function Get-SafeGamePath([string]$rel) {
  $parts = @(($rel -replace '\\','/') -split '/' | Where-Object { $_ -ne '' })
  if ($parts.Count -eq 0 -or $parts.Count -gt 8) { return $null }
  foreach ($p in $parts) {
    if ($p -eq '.' -or $p -eq '..' -or $p.Length -gt 180) { return $null }
    if ($p -match '[<>:"|?*\x00-\x1f]' -or $p -match '[. ]$') { return $null }
    if ($p -match '^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$') { return $null }
  }
  $abs = [IO.Path]::GetFullPath((Join-Path $GamesDirFull ($parts -join '\')))
  if (-not $abs.StartsWith($GamesDirFull + '\', [StringComparison]::OrdinalIgnoreCase)) { return $null }
  return $abs
}

function Find-Exe([string]$engine) {
  if (-not $engine -or -not $Engines.Contains($engine)) { return $null }
  $def = $Engines[$engine]
  try {
    if (Test-Path -LiteralPath $EnginesJson) {
      $cfg = Get-Content -LiteralPath $EnginesJson -Raw -Encoding UTF8 | ConvertFrom-Json
      $custom = [string]$cfg.$engine
      if ($custom -and [IO.Path]::IsPathRooted($custom) -and (Test-Path -LiteralPath $custom -PathType Leaf)) { return $custom }
    }
  } catch { }
  $pfx = [Environment]::GetEnvironmentVariable('ProgramFiles(x86)')
  foreach ($name in $def.exe) {
    $cands = @(
      (Join-Path $AppRoot "engines\$engine\$name"),
      $(if ($env:ProgramFiles) { Join-Path $env:ProgramFiles "$($def.dir)\$name" }),
      $(if ($pfx) { Join-Path $pfx "$($def.dir)\$name" }),
      $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "Programs\$($def.dir)\$name" }),
      $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA "$($def.dir)\$name" })
    ) | Where-Object { $_ }
    foreach ($c in $cands) { if (Test-Path -LiteralPath $c -PathType Leaf) { return (Resolve-Path -LiteralPath $c).Path } }
    $cmd = Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) { return $cmd.Source }
  }
  return $null
}

function Start-Engine([string]$engine, [string]$rom, [bool]$fullscreen = $true) {
  $exe = Find-Exe $engine
  if (-not $exe) { throw "NO_ENGINE:$($Engines[$engine].label) introuvable sur ce PC." }
  $argList = @($Engines[$engine].args | ForEach-Object { if ($_ -eq '{ROM}') { '"' + $rom + '"' } else { $_ } })
  if ($fullscreen -and $Engines[$engine].full) { $argList = @($Engines[$engine].full) + $argList }
  Write-Host "[$(Get-Date -Format HH:mm:ss)] $engine <- $rom"
  $proc = Start-Process -FilePath $exe -ArgumentList $argList -WorkingDirectory (Split-Path $exe -Parent) -PassThru
  # Surveille 4 s : un émulateur qui se ferme aussitôt (BIOS manquant, premier lancement) est signalé.
  if ($proc.WaitForExit(4000)) { throw "ENGINE_EXITED:$($Engines[$engine].label) s'est fermé tout de suite (code $($proc.ExitCode)). Ouvre-le une fois tout seul pour terminer sa configuration (BIOS, dossiers), puis relance le jeu." }
}

$Marker = '.jarvis-archive.json'
function Expand-GameArchive([string]$archive) {
  $dest = $archive -replace '\.(zip|7z)$', ''
  $archiveSize = (Get-Item -LiteralPath $archive).Length
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (Test-Path -LiteralPath $tar) {
    $p = Start-Process -FilePath $tar -ArgumentList @('-xf', ('"' + $archive + '"'), '-C', ('"' + $dest + '"')) -NoNewWindow -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "Extraction impossible (tar code $($p.ExitCode))." }
  } elseif ($archive -match '\.zip$') {
    Expand-Archive -LiteralPath $archive -DestinationPath $dest -Force
  } else { throw 'Extraction .7z impossible : tar.exe absent (Windows 10 1803 ou plus récent requis).' }
  @{ name = [IO.Path]::GetFileName($archive); size = $archiveSize } | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $dest $Marker) -Encoding UTF8
  Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
  return ,(Get-GameFiles $dest)
}
function Get-GameFiles([string]$dir) {
  return @(Get-ChildItem -LiteralPath $dir -Recurse -File | Where-Object { $_.Name -ne $Marker -and $_.Name -notlike '*.jarvis-part' } | ForEach-Object { $_.FullName.Substring($GamesDirFull.Length + 1) -replace '\\','/' })
}

# ---------- assistant de configuration (mêmes règles que desktop-bridge.js) ----------
$HomeDir = if ($env:USERPROFILE) { $env:USERPROFILE } else { [Environment]::GetFolderPath('UserProfile') }
$DocDirs = @((Join-Path $HomeDir 'Documents'), (Join-Path $HomeDir 'OneDrive\Documents'))
function Get-BiosDirs([string]$engine) {
  $exe = Find-Exe $engine; $exeDir = if ($exe) { Split-Path $exe -Parent } else { $null }
  $dirs = @()
  if ($engine -eq 'pcsx2') { $dirs += $DocDirs | ForEach-Object { Join-Path $_ 'PCSX2\bios' } }
  elseif ($engine -eq 'duckstation') { $dirs += $DocDirs | ForEach-Object { Join-Path $_ 'DuckStation\bios' }; if ($env:LOCALAPPDATA) { $dirs += (Join-Path $env:LOCALAPPDATA 'DuckStation\bios') } }
  else { return @() }
  if ($exeDir) { $dirs += (Join-Path $exeDir 'bios') }
  return ,$dirs
}
function Get-BiosFiles($dirs) {
  $found = @()
  foreach ($d in $dirs) {
    if (-not (Test-Path -LiteralPath $d)) { continue }
    Get-ChildItem -LiteralPath $d -File -ErrorAction SilentlyContinue | Where-Object { $_.Length -ge 262144 -and $_.Length -le 16777216 -and $_.Extension -notmatch '^\.(txt|ini|json|md|nvm|mec)$' } | ForEach-Object { $found += $_.Name }
  }
  return ,@($found | Select-Object -Unique)
}
function Get-XemuStatus() {
  $appData = if ($env:APPDATA) { $env:APPDATA } else { Join-Path $HomeDir 'AppData\Roaming' }
  $toml = Join-Path $appData 'xemu\xemu\xemu.toml'
  $missing = @()
  $txt = if (Test-Path -LiteralPath $toml) { Get-Content -LiteralPath $toml -Raw } else { '' }
  foreach ($key in @('bootrom_path','flashrom_path','hdd_path')) {
    $m = [regex]::Match($txt, $key + '\s*=\s*[''"]([^''"]+)[''"]')
    $val = if ($m.Success) { $m.Groups[1].Value -replace '\\\\','\' } else { $null }
    if (-not $val -or -not (Test-Path -LiteralPath $val)) { $missing += $key }
  }
  return @{ configured = ($missing.Count -eq 0); missing = @($missing); config = $toml }
}
function Get-SetupStatus() {
  $pd = Get-BiosDirs 'pcsx2'; $dd = Get-BiosDirs 'duckstation'
  return @{
    engines = (Get-Detect)
    bios = @{ pcsx2 = @{ required = $true; dirs = @($pd); found = @(Get-BiosFiles $pd) }; duckstation = @{ required = $true; dirs = @($dd); found = @(Get-BiosFiles $dd) } }
    xemu = (Get-XemuStatus)
    emulatorjsLocal = (Test-Path -LiteralPath (Join-Path $AppRoot 'www\emulatorjs\data\loader.js'))
    gamesDir = $GamesDir; enginesJson = $EnginesJson
  }
}

function Get-Detect() {
  $o = [ordered]@{}
  foreach ($id in $Engines.Keys) { $exe = Find-Exe $id; $o[$id] = @{ ok = [bool]$exe; label = $Engines[$id].label; path = $exe } }
  return $o
}

function Clear-Legacy() {
  Get-ChildItem -LiteralPath ([IO.Path]::GetTempPath()) -Filter 'JARVIS_NATIVE_*' -File -ErrorAction SilentlyContinue | ForEach-Object { try { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop } catch { } }
  $t = Join-Path ([IO.Path]::GetTempPath()) 'JARVIS_ISO'
  if (Test-Path -LiteralPath $t) { Get-ChildItem -LiteralPath $t -File | ForEach-Object { try { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop } catch { } } }
  Get-ChildItem -LiteralPath $GamesDir -Recurse -Filter '*.jarvis-part' -File -ErrorAction SilentlyContinue | ForEach-Object { try { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop } catch { } }
}

# ---------- HTTP minimal ----------
function Send-Response($stream, [int]$code, [string]$contentType, [byte[]]$body) {
  $reasons = @{ 200='OK'; 400='Bad Request'; 401='Unauthorized'; 403='Forbidden'; 404='Not Found'; 409='Conflict'; 500='Internal Server Error' }
  $reason = if ($reasons.ContainsKey($code)) { $reasons[$code] } else { 'Error' }
  $head = "HTTP/1.1 $code $reason`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nCache-Control: no-store`r`nX-Frame-Options: DENY`r`nConnection: close`r`n`r`n"
  $hb = [Text.Encoding]::ASCII.GetBytes($head); $stream.Write($hb, 0, $hb.Length)
  if ($body.Length) { $stream.Write($body, 0, $body.Length) }
  $stream.Flush()
}
function Send-Json($stream, [int]$code, $obj) { $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress -Depth 5)); Send-Response $stream $code 'application/json; charset=utf-8' $b }

function Read-Headers($stream) {
  $buf = New-Object IO.MemoryStream; $one = New-Object byte[] 1; $tail = 0
  while ($true) {
    $n = $stream.Read($one, 0, 1); if ($n -le 0) { break }
    $buf.WriteByte($one[0])
    $tail = [int](($tail -shl 8) -bor [int]$one[0])
    if ($tail -eq 0x0D0A0D0A) { break }
    if ($buf.Length -gt 65536) { throw 'En-têtes HTTP trop volumineux' }
  }
  $txt = [Text.Encoding]::ASCII.GetString($buf.ToArray()); $lines = $txt -split "`r`n"
  $request = $lines[0] -split ' ', 3; $headers = @{}
  foreach ($line in $lines[1..($lines.Length - 1)]) { if ($line -match '^([^:]+):\s*(.*)$') { $headers[$matches[1].ToLower()] = $matches[2] } }
  return @($request, $headers)
}
function Read-Exact($stream, [int]$length) {
  $b = New-Object byte[] $length; $off = 0
  while ($off -lt $length) { $n = $stream.Read($b, $off, $length - $off); if ($n -le 0) { throw 'Connexion interrompue' }; $off += $n }
  return $b
}
function Read-JsonBody($stream, $headers) {
  $len = 0; [void][int]::TryParse([string]$headers['content-length'], [ref]$len)
  if ($len -le 0 -or $len -gt 65536) { throw 'Requête invalide.' }
  return ([Text.Encoding]::UTF8.GetString((Read-Exact $stream $len)) | ConvertFrom-Json)
}
function Read-BodyToFile($stream, [long]$length, [string]$target) {
  $fs = [IO.File]::Open($target, [IO.FileMode]::Create, [IO.FileAccess]::Write, [IO.FileShare]::None)
  $buf = New-Object byte[] 4194304; $left = $length
  try {
    while ($left -gt 0) {
      $want = [int][Math]::Min($buf.Length, $left); $n = $stream.Read($buf, 0, $want)
      if ($n -le 0) { throw 'Connexion interrompue pendant le transfert du jeu' }
      $fs.Write($buf, 0, $n); $left -= $n
    }
  } finally { $fs.Dispose() }
}
function Test-Token($headers) {
  $t = [string]$headers['x-jarvis-token']
  if ($t.Length -ne $Token.Length) { return $false }
  $diff = 0; for ($i = 0; $i -lt $t.Length; $i++) { $diff = $diff -bor ([int][char]$t[$i] -bxor [int][char]$Token[$i]) }
  return ($diff -eq 0)
}

Clear-Legacy
$listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Host "$Version — http://127.0.0.1:$Port/app"
Write-Host "Jeux stockés dans : $GamesDir"
$d = Get-Detect; foreach ($k in $d.Keys) { if ($d[$k].ok) { Write-Host "  OK $($d[$k].label)  $($d[$k].path)" } else { Write-Host "  .. $($d[$k].label)" } }

while ($true) {
  $client = $null; $stream = $null
  try {
    $client = $listener.AcceptTcpClient(); $stream = $client.GetStream()
    $rh = Read-Headers $stream; $req = $rh[0]; $headers = $rh[1]
    $method = $req[0]; $targetUrl = $req[1]
    if ($AllowedHosts -notcontains ([string]$headers['host']).ToLower()) { Send-Json $stream 403 @{ error = 'Hôte refusé.' }; continue }
    $uri = New-Object Uri("http://127.0.0.1:$Port$targetUrl"); $path = $uri.AbsolutePath
    $qs = [System.Web.HttpUtility]::ParseQueryString($uri.Query)

    if ($method -eq 'GET' -and $path -eq '/health') { Send-Json $stream 200 @{ ok = $true; version = $Version; api = 3 }; continue }
    if ($method -eq 'GET' -and ($path -eq '/app' -or $path -eq '/')) {
      $idx = Join-Path $AppRoot 'www\index.html'
      if (Test-Path -LiteralPath $idx) {
        $html = [IO.File]::ReadAllText($idx, [Text.Encoding]::UTF8)
        $inject = "<script>window.JARVIS_BRIDGE_TOKEN=`"$Token`";window.JARVIS_BRIDGE_VERSION=`"$Version`";</script>"
        $i = $html.IndexOf('</head>'); $html = if ($i -ge 0) { $html.Insert($i, $inject) } else { $inject + $html }
        Send-Response $stream 200 'text/html; charset=utf-8' ([Text.Encoding]::UTF8.GetBytes($html))
      } else { Send-Json $stream 404 @{ error = 'Interface Kartouch introuvable.' } }
      continue
    }
    if ($method -eq 'GET' -and ($path.StartsWith('/js/') -or $path.StartsWith('/emulatorjs/'))) {
      $www = [IO.Path]::GetFullPath((Join-Path $AppRoot 'www')).TrimEnd('\')
      $rel = [Uri]::UnescapeDataString($path).TrimStart('/') -replace '/','\'
      $abs = [IO.Path]::GetFullPath((Join-Path $www $rel))
      if (-not $abs.StartsWith($www + '\', [StringComparison]::OrdinalIgnoreCase)) { Send-Json $stream 403 @{ error = 'Accès refusé.' }; continue }
      if (-not (Test-Path -LiteralPath $abs -PathType Leaf)) { Send-Json $stream 404 @{ error = 'Not found' }; continue }
      $mime = @{ '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.wasm'='application/wasm'; '.txt'='text/plain; charset=utf-8' }
      $ext = [IO.Path]::GetExtension($abs).ToLowerInvariant()
      $ct = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      Send-Response $stream 200 $ct ([IO.File]::ReadAllBytes($abs)); continue
    }
    if (-not (Test-Token $headers)) { Send-Json $stream 401 @{ error = 'Jeton Kartouch manquant ou invalide. Ouvre Kartouch via start-jarvis-pc.bat.' }; continue }

    if ($method -eq 'GET' -and $path -eq '/detect') { Send-Json $stream 200 @{ engines = (Get-Detect); gamesDir = $GamesDir; enginesJson = $EnginesJson }; continue }

    if ($method -eq 'GET' -and $path -eq '/setup') { Send-Json $stream 200 (Get-SetupStatus); continue }

    if ($method -eq 'POST' -and $path -eq '/open-engine') {
      $o = Read-JsonBody $stream $headers; $engine = [string]$o.engine
      if (-not $Engines.Contains($engine)) { Send-Json $stream 400 @{ error = 'Moteur non autorisé.' }; continue }
      $exe = Find-Exe $engine
      if (-not $exe) { Send-Json $stream 409 @{ error = "$($Engines[$engine].label) introuvable."; code = 'NO_ENGINE' }; continue }
      Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe -Parent) | Out-Null
      Send-Json $stream 200 @{ ok = $true }; continue
    }

    if ($method -eq 'POST' -and $path -eq '/open-folder') {
      $o = Read-JsonBody $stream $headers; $what = [string]$o.what; $engine = [string]$o.engine; $target = $null
      if ($what -eq 'bios' -and @('pcsx2','duckstation') -contains $engine) {
        $dirs = Get-BiosDirs $engine
        $target = $dirs | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        if (-not $target) { $target = $dirs[0] }
        New-Item -ItemType Directory -Force -Path $target | Out-Null
      } elseif ($what -eq 'games') { $target = $GamesDir }
      elseif ($what -eq 'engines') { $target = Join-Path $AppRoot 'engines'; New-Item -ItemType Directory -Force -Path $target | Out-Null }
      if (-not $target) { Send-Json $stream 400 @{ error = 'Dossier inconnu.' }; continue }
      Start-Process -FilePath 'explorer.exe' -ArgumentList @('"' + $target + '"') | Out-Null
      Send-Json $stream 200 @{ ok = $true; path = $target }; continue
    }

    if ($method -eq 'GET' -and $path -eq '/stored') {
      $abs = Get-SafeGamePath ([string]$qs['path']); if (-not $abs) { Send-Json $stream 400 @{ error = 'Chemin de jeu invalide.' }; continue }
      $size = 0L; [void][long]::TryParse([string]$qs['size'], [ref]$size)
      $exists = $false
      if (Test-Path -LiteralPath $abs -PathType Leaf) { $exists = ($size -le 0) -or ((Get-Item -LiteralPath $abs).Length -eq $size) }
      Send-Json $stream 200 @{ exists = $exists }; continue
    }

    if ($method -eq 'POST' -and $path -eq '/upload') {
      $rel = [string]$qs['path']; $abs = Get-SafeGamePath $rel
      if (-not $abs) { Send-Json $stream 400 @{ error = 'Chemin de jeu invalide.' }; continue }
      $ext = [IO.Path]::GetExtension($abs).ToLowerInvariant()
      if ($GameExts -notcontains $ext) { Send-Json $stream 400 @{ error = "Format de jeu non pris en charge : $ext" }; continue }
      $len = 0L; [void][long]::TryParse([string]$headers['content-length'], [ref]$len)
      if ($len -le 0) { Send-Json $stream 400 @{ error = 'Taille de fichier absente.' }; continue }
      New-Item -ItemType Directory -Force -Path (Split-Path $abs -Parent) | Out-Null
      $part = $abs + '.jarvis-part'
      try { Read-BodyToFile $stream $len $part } catch { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue; throw }
      if (Test-Path -LiteralPath $abs) { Remove-Item -LiteralPath $abs -Force }
      Move-Item -LiteralPath $part -Destination $abs
      Send-Json $stream 200 @{ ok = $true; path = $rel }; continue
    }

    if ($method -eq 'GET' -and $path -eq '/peek') {
      $abs = Get-SafeGamePath ([string]$qs['path'])
      if (-not $abs -or -not (Test-Path -LiteralPath $abs -PathType Leaf)) { Send-Json $stream 404 @{ error = 'Fichier introuvable.' }; continue }
      $off = 0L; [void][long]::TryParse([string]$qs['offset'], [ref]$off); if ($off -lt 0) { $off = 0 }
      $len = 0; [void][int]::TryParse([string]$qs['length'], [ref]$len); $len = [Math]::Max(0, [Math]::Min(65536, $len))
      $fsz = (Get-Item -LiteralPath $abs).Length; $data = ''
      if ($len -gt 0 -and $off -lt $fsz) {
        $fsr = [IO.File]::Open($abs, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
        try { $want = [int][Math]::Min([long]$len, $fsz - $off); $buf = New-Object byte[] $want; [void]$fsr.Seek($off, [IO.SeekOrigin]::Begin); $n = $fsr.Read($buf, 0, $want); $data = [Convert]::ToBase64String($buf, 0, $n) }
        finally { $fsr.Dispose() }
      }
      Send-Json $stream 200 @{ size = $fsz; data = $data }; continue
    }

    if ($method -eq 'GET' -and $path -eq '/extracted') {
      $abs = Get-SafeGamePath ([string]$qs['path'])
      if (-not $abs -or $abs -notmatch '\.(zip|7z)$') { Send-Json $stream 400 @{ error = 'Chemin invalide.' }; continue }
      $dest = $abs -replace '\.(zip|7z)$', ''; $mk = Join-Path $dest $Marker; $done = $false
      if (Test-Path -LiteralPath $mk) { try { $m = Get-Content -LiteralPath $mk -Raw | ConvertFrom-Json; $done = ([long]$m.size -eq [long]$qs['size']) } catch { } }
      if ($done) { Send-Json $stream 200 @{ done = $true; files = @(Get-GameFiles $dest) } } else { Send-Json $stream 200 @{ done = $false } }
      continue
    }

    if ($method -eq 'POST' -and $path -eq '/extract') {
      $o = Read-JsonBody $stream $headers; $abs = Get-SafeGamePath ([string]$o.path)
      if (-not $abs -or $abs -notmatch '\.(zip|7z)$' -or -not (Test-Path -LiteralPath $abs)) { Send-Json $stream 400 @{ error = 'Archive introuvable.' }; continue }
      $files = Expand-GameArchive $abs
      Send-Json $stream 200 @{ ok = $true; files = @($files) }; continue
    }

    if ($method -eq 'POST' -and $path -eq '/launch-stored') {
      $o = Read-JsonBody $stream $headers; $engine = [string]$o.engine
      if (-not $Engines.Contains($engine)) { Send-Json $stream 400 @{ error = 'Moteur non autorisé.' }; continue }
      $abs = Get-SafeGamePath ([string]$o.path)
      if (-not $abs -or -not (Test-Path -LiteralPath $abs -PathType Leaf)) { Send-Json $stream 404 @{ error = "Jeu introuvable dans games\ : $($o.path)"; code = 'NOT_STORED' }; continue }
      Start-Engine $engine $abs ($o.fullscreen -ne $false)
      Send-Json $stream 200 @{ ok = $true; message = "$($Engines[$engine].label) lancé." }; continue
    }

    if ($method -eq 'POST' -and $path -eq '/launch') {
      $o = Read-JsonBody $stream $headers; $engine = [string]$o.engine; $rom = [string]$o.rom
      if (-not $Engines.Contains($engine)) { Send-Json $stream 400 @{ error = 'Moteur non autorisé.' }; continue }
      if (-not [IO.Path]::IsPathRooted($rom) -or -not (Test-Path -LiteralPath $rom -PathType Leaf)) { Send-Json $stream 400 @{ error = "Fichier introuvable : $rom" }; continue }
      if ($GameExts -notcontains [IO.Path]::GetExtension($rom).ToLowerInvariant()) { Send-Json $stream 400 @{ error = 'Format de jeu non pris en charge.' }; continue }
      Start-Engine $engine $rom ($o.fullscreen -ne $false)
      Send-Json $stream 200 @{ ok = $true; message = "$($Engines[$engine].label) lancé." }; continue
    }

    if ($method -eq 'POST' -and $path -eq '/delete-stored') {
      $o = Read-JsonBody $stream $headers; $abs = Get-SafeGamePath ([string]$o.path)
      if (-not $abs) { Send-Json $stream 400 @{ error = 'Chemin invalide.' }; continue }
      $top = Join-Path $GamesDirFull (($abs.Substring($GamesDirFull.Length + 1) -split '\\')[0])
      if (Test-Path -LiteralPath $top) { Remove-Item -LiteralPath $top -Recurse -Force }
      Send-Json $stream 200 @{ ok = $true }; continue
    }

    Send-Json $stream 404 @{ error = 'Not found' }
  } catch {
    $msg = $_.Exception.Message; $code = 500; $errCode = $null
    if ($msg -like 'NO_ENGINE:*') { $msg = $msg.Substring(10); $code = 409; $errCode = 'NO_ENGINE' }
    elseif ($msg -like 'ENGINE_EXITED:*') { $msg = $msg.Substring(14); $code = 502; $errCode = 'ENGINE_EXITED' }
    try { Send-Json $stream $code @{ error = $msg; code = $errCode } } catch { }
  } finally {
    if ($stream) { $stream.Dispose() }; if ($client) { $client.Close() }
  }
}
