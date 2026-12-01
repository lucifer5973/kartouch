// Kartouch Desktop Bridge 3.0 — V50
//
// Rôle : faire tourner les gros jeux (PSP, PS2, PS1, GameCube/Wii, Wii U, Xbox, 360, 3DS, Vita,
// Dreamcast…) sur les émulateurs installés sur le PC, au lieu du navigateur.
//
// Stockage : chaque jeu est copié UNE fois dans le dossier games\ à côté de ce fichier.
// Les lancements suivants (même nom, même taille) partent directement de là, sans retransfert.
//
// Sécurité :
//  - écoute uniquement sur 127.0.0.1, en-tête Host vérifié (anti DNS-rebinding) ;
//  - aucun en-tête CORS : seule l'interface servie par /app (même origine) peut lire les réponses ;
//  - jeton aléatoire par démarrage, injecté dans /app, exigé sur toutes les routes d'action ;
//  - l'exécutable vient toujours du bridge (liste blanche + engines.json local), jamais du client ;
//  - les arguments sont des modèles fixes par émulateur : le client ne fournit que le jeu ;
//  - tous les chemins de jeux restent confinés au dossier games\.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile, execFileSync } = require('child_process');
const { Installer, findIn, makePortable, PORTABLE } = require('./engine-installer');
const { Inbox, INBOX_DIR_NAME } = require('./inbox-watch');
const { Pads } = require('./pad-config');
const { gamesHome, gatherGames } = require('./games-home');
const { PcConsole } = require('./pc-console');
const { SaveBackups } = require('./save-backups');

const PORT = 17839;
const VERSION = 'Kartouch Desktop Bridge 5.1';
const APP_ROOT = __dirname;
// V100 — dossier de jeux unique et permanent, partagé par toutes les versions (voir games-home.js).
const GAMES_DIR = gamesHome({ appRoot: APP_ROOT });
const gamesGather = { running: true, moved: 0, kept: 0, at: 0 };
const pcConsole = new PcConsole({ appRoot: APP_ROOT, gamesDir: GAMES_DIR }); // V118 — mode console
const saveBackups = new SaveBackups(GAMES_DIR); // V121 — copies de secours des sauvegardes
const ENGINES_JSON = path.join(APP_ROOT, 'engines.json');
const TOKEN = crypto.randomBytes(32).toString('hex');
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

// id → { label, exe: noms possibles, dir: dossier d'installation usuel, args: (rom) => [...],
//        full: options « plein écran » (vérifiées dans la documentation de chaque émulateur) }
const ENGINES = {
  ppsspp:      { label: 'PPSSPP (PSP)',              exe: ['PPSSPPWindows64.exe', 'PPSSPPWindows.exe'], dir: 'PPSSPP',      args: r => [r], full: ['--fullscreen', '--escape-exit'] },
  pcsx2:       { label: 'PCSX2 (PS2)',               exe: ['pcsx2-qt.exe', 'pcsx2.exe'],               dir: 'PCSX2',       args: r => ['--', r], full: ['-fullscreen'] },
  duckstation: { label: 'DuckStation (PS1)',         exe: ['duckstation-qt-x64-ReleaseLTCG.exe', 'duckstation-qt.exe', 'duckstation-nogui-x64-ReleaseLTCG.exe'], dir: 'DuckStation', args: r => [r], full: ['-fullscreen'] },
  dolphin:     { label: 'Dolphin (GameCube / Wii)',  exe: ['Dolphin.exe'],                             dir: 'Dolphin',     args: r => ['-e', r], full: ['-C', 'Dolphin.Display.Fullscreen=True', '-C', 'Dolphin.Interface.ConfirmStop=False'] },
  cemu:        { label: 'Cemu (Wii U)',              exe: ['Cemu.exe'],                                dir: 'Cemu',        args: r => ['-g', r] },
  rpcs3:       { label: 'RPCS3 (PS3)',               exe: ['rpcs3.exe'],                               dir: 'RPCS3',       args: r => [r] },
  xemu:        { label: 'xemu (Xbox)',               exe: ['xemu.exe'],                                dir: 'xemu',        args: r => ['-dvd_path', r] },
  xenia:       { label: 'Xenia (Xbox 360)',          exe: ['xenia_canary.exe', 'xenia.exe'],           dir: 'Xenia',       args: r => [r] },
  vita3k:      { label: 'Vita3K (PS Vita)',          exe: ['Vita3K.exe'],                              dir: 'Vita3K',      args: r => [r] },
  azahar:      { label: 'Azahar (3DS)',              exe: ['azahar.exe', 'azahar-qt.exe'],             dir: 'Azahar',      args: r => [r] },
  flycast:     { label: 'Flycast (Dreamcast)',       exe: ['flycast.exe'],                             dir: 'Flycast',     args: r => [r] },
  melonds:     { label: 'melonDS (DS)',              exe: ['melonDS.exe'],                             dir: 'melonDS',     args: r => [r], full: ['-f'] },
  // V70 — PS2 sans BIOS (BIOS HLE intégré). Options officielles : --disc, --fullscreen.
  play:        { label: 'Play! (PS2 sans BIOS)',     exe: ['Play.exe'],                                dir: 'Play',        args: r => ['--disc', r], full: ['--fullscreen'] },
  // V93 — Sega 8/16 bits (licences libres GPL-3.0 / AGPL-3.0)
  gearsystem:  { label: 'Gearsystem (Master System / Game Gear)', exe: ['Gearsystem.exe', 'gearsystem.exe'], dir: 'Gearsystem', args: r => [r] },
  clownmdemu:  { label: 'ClownMDEmu (Mega Drive)',   exe: ['clownmdemu-frontend.exe', 'clownmdemu.exe', 'ClownMDEmu.exe'], dir: 'ClownMDEmu', args: r => [r] }
};

// Installation automatique des émulateurs (engine-installer.js). JARVIS_TEST_INSTALL : tests uniquement.
const installer = new Installer(APP_ROOT, Object.fromEntries(Object.entries(ENGINES).map(([k, v]) => [k, v.exe])),
  process.env.JARVIS_TEST_INSTALL ? JSON.parse(process.env.JARVIS_TEST_INSTALL) : {});

const GAME_EXTS = new Set(['.nds', '.iso', '.cso', '.chd', '.pbp', '.cue', '.bin', '.img', '.ccd', '.sub', '.m3u', '.gdi', '.cdi', '.raw',
  '.gcm', '.gcz', '.rvz', '.wia', '.wbfs', '.ciso', '.wud', '.wux', '.wua', '.rpx', '.xex', '.3ds', '.cci', '.cia', '.cxi',
  '.vpk', '.zip', '.7z', '.ecm', '.mds', '.mdf',
  '.sms', '.gg', '.sg', '.md', '.gen', '.smd']); // V93 : Sega 8/16 bits (Gearsystem, ClownMDEmu)

fs.mkdirSync(GAMES_DIR, { recursive: true });

// V71 — jeux téléchargés envoyés dans Kartouch, et mises à jour JARVIS_Vxx.zip installées sur place.
const APP_VERSION = (() => { try { return fs.readFileSync(path.join(APP_ROOT, 'www', 'js', 'config.js'), 'utf8').match(/version:\s*'([^']+)'/)[1]; } catch (e) { return '0'; } })();
const inbox = new Inbox({ appRoot: APP_ROOT, gamesDir: GAMES_DIR, version: APP_VERSION,
  ...(process.env.JARVIS_TEST_INBOX ? JSON.parse(process.env.JARVIS_TEST_INBOX) : {}) });
// Redémarrage après une mise à jour : un nouveau bridge (nouveaux fichiers) prend la place de celui-ci.
function restartBridge() {
  const child = spawn(process.execPath, [path.join(APP_ROOT, 'desktop-bridge.js')], { cwd: APP_ROOT, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, JARVIS_WAIT_PORT: '1' } });
  child.unref();
  server.close(); setTimeout(() => process.exit(0), 200);
}

// ---------- utilitaires ----------
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > limit) { reject(new Error('Requête trop volumineuse')); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(new Error('JSON invalide')); } });
    req.on('error', reject);
  });
}
function tokenOk(req) {
  const t = String(req.headers['x-jarvis-token'] || '');
  return t.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(TOKEN));
}

// Chemin relatif « Dossier/Fichier.ext » → chemin absolu sûr dans games\, ou null.
function safeGamePath(rel) {
  const parts = String(rel || '').replace(/\\/g, '/').split('/').filter(p => p.length);
  if (!parts.length || parts.length > 8) return null;
  for (const p of parts) {
    if (p === '.' || p === '..' || p.length > 180) return null;
    if (/[<>:"|?*\x00-\x1f]/.test(p) || /[. ]$/.test(p)) return null;
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(p)) return null;
  }
  const abs = path.resolve(GAMES_DIR, ...parts);
  if (!abs.startsWith(GAMES_DIR + path.sep)) return null;
  return abs;
}

// ---------- recherche des émulateurs ----------
function loadEngineOverrides() {
  try { return JSON.parse(fs.readFileSync(ENGINES_JSON, 'utf8')); } catch (e) { return {}; }
}
function findExe(engine) {
  const def = ENGINES[engine];
  if (!def) return null;
  const custom = loadEngineOverrides()[engine];
  if (custom && path.isAbsolute(custom) && fs.existsSync(custom)) return custom;
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pfx = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const la = process.env.LOCALAPPDATA || '';
  // Installé par Kartouch (ou décompressé à la main) dans engines\<id>\, éventuellement dans un sous-dossier.
  const local = findIn(path.join(APP_ROOT, 'engines', engine), def.exe);
  if (local) return local;
  for (const name of def.exe) {
    const candidates = [
      path.join(APP_ROOT, 'engines', engine, name),
      path.join(pf, def.dir, name),
      path.join(pfx, def.dir, name),
      la && path.join(la, 'Programs', def.dir, name),
      la && path.join(la, def.dir, name)
    ].filter(Boolean);
    for (const c of candidates) if (fs.existsSync(c)) return c;
    if (process.platform === 'win32') {
      try {
        const found = execFileSync('where.exe', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
          .split(/\r?\n/).map(s => s.trim()).find(Boolean);
        if (found && fs.existsSync(found)) return found;
      } catch (e) { /* absent du PATH */ }
    }
  }
  return null;
}
function detect() {
  const out = {};
  for (const [id, def] of Object.entries(ENGINES)) { const exe = findExe(id); out[id] = { ok: !!exe, label: def.label, path: exe || null, installable: installer.installable(id), source: installer.info(id) }; }
  return out;
}
// Lance l'émulateur, puis surveille 4 secondes : s'il se ferme aussitôt (BIOS manquant, premier
// lancement non configuré, format refusé…), on le signale au lieu de laisser croire que tout va bien.
// V95 — Play! (PS2 sans BIOS) peut se figer en démarrant un jeu trop lourd (ex. Gran Turismo 4) : la
// fenêtre reste sur sa liste de jeux avec « Ne répond pas ». Pendant les 3 premières minutes, si
// l'émulateur ne répond plus pendant 30 s d'affilée, Kartouch le ferme et l'interface explique quoi faire.
const HANG_WATCH = new Set(['play']);
const HANG_SECONDS = Number(process.env.JARVIS_HANG_SECONDS) || 30;
const HANG_POLL_MS = Number(process.env.JARVIS_HANG_POLL_MS) || 5000;
const HANG_WINDOW_MS = 3 * 60 * 1000;
const launches = new Map(); // id → { engine, rom, state: 'running' | 'hung' | 'exited' }
let launchSeq = 0;
function notResponding(pid) {
  if (process.env.JARVIS_TEST_HANG) return Promise.resolve(true); // tests : émulateur toujours figé
  if (process.platform !== 'win32') return Promise.resolve(false);
  // Process.Responding : indépendant de la langue de Windows (le filtre de tasklist, lui, dépend de la langue).
  return new Promise(resolve => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue).Responding`],
    { windowsHide: true, timeout: 4000 }, (err, out) => resolve(!err && /^\s*False\s*$/i.test(String(out)))));
}
function watchHang(id, engine, child) {
  if (!HANG_WATCH.has(engine) || !child.pid) return;
  const start = Date.now(); let hungSince = 0, busy = false;
  const timer = setInterval(async () => {
    const l = launches.get(id);
    if (!l || l.state !== 'running' || Date.now() - start > HANG_WINDOW_MS) return clearInterval(timer);
    if (busy) return; busy = true;
    const hung = await notResponding(child.pid); busy = false;
    if (!hung) { hungSince = 0; return; }
    hungSince = hungSince || Date.now();
    if (Date.now() - hungSince < HANG_SECONDS * 1000) return;
    clearInterval(timer);
    l.state = 'hung';
    console.log(`[${new Date().toLocaleTimeString()}] ${ENGINES[engine].label} ne répond plus depuis ${HANG_SECONDS} s : fermé par Kartouch (${path.basename(l.rom)})`);
    if (process.platform === 'win32') execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
    else { try { child.kill('SIGKILL'); } catch (e) { /* déjà fermé */ } }
  }, HANG_POLL_MS);
}

function launchEngine(engine, rom, fullscreen, hd) {
  const exe = findExe(engine);
  if (!exe) throw Object.assign(new Error(`${ENGINES[engine].label} introuvable sur ce PC.`), { code: 'NO_ENGINE' });
  console.log(`[${new Date().toLocaleTimeString()}] ${engine} ← ${rom}${fullscreen && ENGINES[engine].full ? ' (plein écran)' : ''}`);
  return new Promise(resolve => {
    let settled = false;
    const done = r => { if (!settled) { settled = true; resolve(r); } };
    // V72 — manette réglée toute seule au premier lancement de l'émulateur.
    const pad = pads().beforeLaunch(engine);
    if (pad === 'set') console.log(`[manette] ${ENGINES[engine].label} : manette réglée par Kartouch (${pads().state.players} joueur(s))`);
    // V113 — jeux 3D en HD (résolution interne), niveau choisi dans ◈ GRAPHICS.
    if (hd) { const g = pads().graphics(engine, hd); if (g === 'set') console.log(`[graphismes] ${ENGINES[engine].label} : résolution ×${hd}`); }
    const args = [...(fullscreen && ENGINES[engine].full ? ENGINES[engine].full : []), ...ENGINES[engine].args(rom)];
    const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false, cwd: path.dirname(exe) });
    const id = String(++launchSeq);
    launches.set(id, { engine, rom, state: 'running' });
    if (launches.size > 50) launches.delete(launches.keys().next().value);
    child.on('error', e => done({ ok: false, error: 'Lancement impossible : ' + e.message }));
    child.on('exit', code => {
      const l = launches.get(id); if (l && l.state === 'running') l.state = 'exited';
      done({ ok: false, error: `${ENGINES[engine].label} s'est fermé tout de suite (code ${code}). Ouvre-le une fois tout seul pour terminer sa configuration (BIOS, dossiers), puis relance le jeu.` });
    });
    setTimeout(() => { child.unref(); if (!settled) watchHang(id, engine, child); done({ ok: true, launchId: id }); }, 4000);
  });
}

// ---------- assistant de configuration ----------
// Où chaque émulateur cherche ses fichiers système. Kartouch ne fournit aucun BIOS : il vérifie
// seulement que l'utilisateur a placé les siens, et ouvre le bon dossier pour l'aider.
const HOME = process.env.USERPROFILE || os.homedir();
const DOCS = [path.join(HOME, 'Documents'), path.join(HOME, 'OneDrive', 'Documents')];
// Émulateur installé dans le dossier Kartouch (engines\) : il fonctionne en mode portable.
const ENGINES_DIR = path.join(APP_ROOT, 'engines');
const SAVES_FILE = path.join(APP_ROOT, 'saves', 'jarvis-saves.json');
const inJarvis = exe => !!exe && path.resolve(exe).startsWith(path.resolve(ENGINES_DIR) + path.sep);
// Mode portable des émulateurs installés par Kartouch, et reprise (copie) des données déjà rangées dans Documents.
const MIGRATE = {
  pcsx2: [['PCSX2', ['bios', 'memcards', 'sstates', 'inis', 'cheats', 'covers']]],
  duckstation: [['DuckStation', ['bios', 'memcards', 'savestates', 'settings.ini']]],
  dolphin: [['Dolphin Emulator', null, 'User']]
};
function portableAll() {
  const done = [];
  for (const engine of Object.keys(PORTABLE)) {
    const exe = findExe(engine);
    if (!inJarvis(exe)) continue;
    const exeDir = path.dirname(exe);
    if (!makePortable(engine, exeDir)) continue;
    for (const [docName, items, destName] of MIGRATE[engine] || []) {
      for (const docs of DOCS) {
        const src = path.join(docs, docName);
        if (!fs.existsSync(src)) continue;
        try {
          if (!items) { const dst = path.join(exeDir, destName); if (!fs.existsSync(dst)) fs.cpSync(src, dst, { recursive: true }); }
          else for (const it of items) { const s = path.join(src, it), d = path.join(exeDir, it); if (fs.existsSync(s) && !fs.existsSync(d)) fs.cpSync(s, d, { recursive: true }); }
        } catch (e) { console.log(`[portable] ${engine} : copie depuis ${src} impossible (${e.message})`); }
        break;
      }
    }
    done.push(engine);
  }
  return done;
}

// V72 — une seule manette pour tous les émulateurs (créé à la demande : findExe est défini plus haut).
let padsObj = null;
const pads = () => padsObj || (padsObj = new Pads({ appRoot: APP_ROOT, findExe, inJarvis,
  env: { home: HOME, localAppData: process.env.LOCALAPPDATA || '', appData: process.env.APPDATA || '' } }));

function biosDirs(engine) {
  const exe = findExe(engine), exeDir = exe ? path.dirname(exe) : null, la = process.env.LOCALAPPDATA || '';
  // Mode portable : le BIOS va à côté de l'émulateur (sur le SSD), pas dans Documents.
  if (inJarvis(exe) && PORTABLE[engine]) return [path.join(exeDir, 'bios'), ...biosDirsSystem(engine, la), ];
  return [...biosDirsSystem(engine, la), exeDir && path.join(exeDir, 'bios')].filter(Boolean);
}
function biosDirsSystem(engine, la) {
  if (engine === 'pcsx2') return DOCS.map(d => path.join(d, 'PCSX2', 'bios'));
  if (engine === 'duckstation') return [...DOCS.map(d => path.join(d, 'DuckStation', 'bios')), la && path.join(la, 'DuckStation', 'bios')].filter(Boolean);
  return [];
}
function listBios(dirs) {
  const found = [];
  for (const d of dirs) {
    let files = [];
    try { files = fs.readdirSync(d); } catch (e) { continue; }
    for (const f of files) {
      if (/\.(txt|ini|json|md|nvm|mec)$/i.test(f)) continue;
      try { const st = fs.statSync(path.join(d, f)); if (st.isFile() && st.size >= 256 * 1024 && st.size <= 16 * 1024 * 1024) found.push(f); } catch (e) { }
    }
  }
  return [...new Set(found)];
}
function xemuStatus() {
  const toml = path.join(process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming'), 'xemu', 'xemu', 'xemu.toml');
  let txt = '';
  try { txt = fs.readFileSync(toml, 'utf8'); } catch (e) { return { configured: false, missing: ['bootrom_path', 'flashrom_path', 'hdd_path'], config: toml }; }
  const missing = [];
  for (const key of ['bootrom_path', 'flashrom_path', 'hdd_path']) {
    const m = txt.match(new RegExp(key + "\\s*=\\s*['\"]([^'\"]+)['\"]"));
    const value = m ? m[1].replace(/\\\\/g, '\\') : null; // chaînes TOML entre guillemets : « \\ » = « \ »
    if (!value || !fs.existsSync(value)) missing.push(key);
  }
  return { configured: missing.length === 0, missing, config: toml };
}
function setupStatus() {
  const engines = detect();
  const bios = {
    pcsx2: { required: true, dirs: biosDirs('pcsx2'), found: listBios(biosDirs('pcsx2')) },
    duckstation: { required: true, dirs: biosDirs('duckstation'), found: listBios(biosDirs('duckstation')) }
  };
  const ejs = path.join(APP_ROOT, 'www', 'emulatorjs', 'data', 'loader.js');
  return { engines, bios, xemu: xemuStatus(), emulatorjsLocal: fs.existsSync(ejs), emulatorjsDownload: { ...ejsDownload }, gamesDir: GAMES_DIR, enginesJson: ENGINES_JSON };
}

// ---------- V94 : copie locale d'EmulatorJS téléchargée toute seule (jeu hors ligne) ----------
// Une tentative par lancement du bridge, en arrière-plan : sans Internet, on réessaiera au prochain lancement.
const ejsDownload = { state: 'idle', message: '' };
function ensureEmulatorJS(opts = {}) {
  const ejs = path.join(APP_ROOT, 'www', 'emulatorjs', 'data', 'loader.js');
  if (fs.existsSync(ejs)) { ejsDownload.state = 'ok'; return ejsDownload; }
  if (ejsDownload.state === 'running') return ejsDownload;
  if (ejsDownload.state === 'error' && !opts.force) return ejsDownload;
  const script = path.join(APP_ROOT, 'scripts', 'fetch-emulatorjs.js');
  if (!fs.existsSync(script)) { ejsDownload.state = 'error'; ejsDownload.message = 'script absent'; return ejsDownload; }
  ejsDownload.state = 'running'; ejsDownload.message = 'Téléchargement des émulateurs rétro (une seule fois)…';
  const logFile = path.join(APP_ROOT, 'emulatorjs-download.log');
  let out = '';
  const child = spawn(process.execPath, [script], { cwd: APP_ROOT, windowsHide: true });
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  child.on('error', e => { ejsDownload.state = 'error'; ejsDownload.message = e.message; });
  child.on('close', code => {
    try { fs.writeFileSync(logFile, out); } catch (e) { /* journal facultatif */ }
    if (code === 0 && fs.existsSync(ejs)) { ejsDownload.state = 'ok'; ejsDownload.message = 'Copie locale installée : les consoles rétro marchent hors ligne.'; console.log('EmulatorJS : copie locale installée (jeu hors ligne).'); }
    else { ejsDownload.state = 'error'; ejsDownload.message = (out.trim().split('\n').pop() || 'échec') + ' — nouvel essai au prochain lancement.'; }
  });
  return ejsDownload;
}
// ---------- liste des jeux PS2 jouables (base officielle de PCSX2 : GameIndex.yaml) ----------
// compat : 0 inconnu · 1 rien · 2 intro · 3 menus · 4 en jeu · 5 jouable · 6 parfait.
// Source : le GameIndex.yaml livré avec PCSX2 s'il est installé, sinon celui du dépôt officiel (copie gardée 7 jours).
const GAMEINDEX_URL = 'https://raw.githubusercontent.com/PCSX2/pcsx2/master/bin/resources/GameIndex.yaml';
function parseGameIndex(text) {
  const out = []; let cur = null;
  const unq = v => v.trim().replace(/^(["'])(.*)\1$/, '$2').replace(/\\"/g, '"');
  for (const line of text.split(/\r?\n/)) {
    let m = line.match(/^([A-Z]{4}-\d{5}):/);
    if (m) { cur = [m[1], '', '', 0]; out.push(cur); continue; }
    if (!cur || !line.startsWith('  ') || line.startsWith('   ')) continue;
    if ((m = line.match(/^  name:\s*(.+)$/))) cur[1] = unq(m[1]);
    else if ((m = line.match(/^  region:\s*(.+)$/))) cur[2] = unq(m[1]);
    else if ((m = line.match(/^  compat:\s*(\d)/))) cur[3] = Number(m[1]);
  }
  return out.filter(g => g[1]);
}
let ps2CompatMem = null;
async function ps2Compat() {
  if (ps2CompatMem && Date.now() - ps2CompatMem.at < 3600e3) return ps2CompatMem;
  const exe = findExe('pcsx2');
  const local = exe && [path.join(path.dirname(exe), 'resources', 'GameIndex.yaml'), path.join(path.dirname(exe), 'Resources', 'GameIndex.yaml')].find(f => fs.existsSync(f));
  const cache = path.join(APP_ROOT, 'engines', '_cache', 'GameIndex.yaml');
  let file = local, source = 'PCSX2 installé';
  if (!file) {
    const fresh = fs.existsSync(cache) && Date.now() - fs.statSync(cache).mtimeMs < 7 * 864e5;
    if (!fresh) {
      fs.mkdirSync(path.dirname(cache), { recursive: true });
      try { await installer.download(process.env.JARVIS_TEST_GAMEINDEX || GAMEINDEX_URL, cache, () => { }); }
      catch (e) { if (!fs.existsSync(cache)) throw e; }
    }
    file = cache; source = 'dépôt officiel de PCSX2';
  }
  const games = parseGameIndex(fs.readFileSync(file, 'utf8'));
  ps2CompatMem = { at: Date.now(), source, updated: fs.statSync(file).mtime.toISOString(), games };
  return ps2CompatMem;
}

// ---------- import du BIOS du joueur ----------
// Kartouch ne télécharge jamais de BIOS (logiciel protégé de Sony). Il installe celui que le joueur a extrait
// de SA console : vérification du fichier, copie dans le bon dossier, réglage de l'émulateur.
function checkBios(engine, buf) {
  const head = buf.subarray(0, Math.min(buf.length, 1 << 20)).toString('latin1');
  if (engine === 'pcsx2') {
    if (buf.length < 4 * 1024 * 1024 || buf.length > 8 * 1024 * 1024) return 'Un BIOS de PS2 fait 4 Mo : ce fichier n’en est pas un.';
    if (!head.includes('RESET') || !head.includes('ROMDIR')) return 'Ce fichier n’est pas un BIOS de PS2.';
  } else if (engine === 'duckstation') {
    if (buf.length !== 512 * 1024) return 'Un BIOS de PS1 fait exactement 512 Ko : ce fichier n’en est pas un.';
    if (!head.includes('Sony Computer Entertainment')) return 'Ce fichier n’est pas un BIOS de PS1.';
  } else return 'BIOS non pris en charge pour cet émulateur.';
  return null;
}
function iniSet(file, section, key, value) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); } catch (e) { }
  let start = lines.findIndex(l => l.trim() === `[${section}]`);
  if (start < 0) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); lines.push(`[${section}]`, `${key} = ${value}`); }
  else {
    let end = lines.findIndex((l, i) => i > start && /^\[.*\]$/.test(l.trim())); if (end < 0) end = lines.length;
    const i = lines.findIndex((l, j) => j > start && j < end && l.split('=')[0].trim() === key);
    if (i >= 0) lines[i] = `${key} = ${value}`; else lines.splice(end, 0, `${key} = ${value}`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\r\n'));
}
function importBios(engine, name, buf) {
  const err = checkBios(engine, buf);
  if (err) throw Object.assign(new Error(err), { status: 400 });
  const dirs = biosDirs(engine);
  const dir = inJarvis(findExe(engine)) ? dirs[0] : (dirs.find(d => fs.existsSync(d)) || dirs[0]);
  fs.mkdirSync(dir, { recursive: true });
  let file = path.basename(String(name || 'bios.bin')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 100);
  if (!/\.(bin|rom|bios)$/i.test(file)) file += '.bin';
  fs.writeFileSync(path.join(dir, file), buf);
  if (engine === 'pcsx2') {
    // Réglage de PCSX2 : ce BIOS est sélectionné, et l'assistant du premier lancement n'est plus nécessaire.
    const ini = path.join(path.dirname(dir), 'inis', 'PCSX2.ini');
    iniSet(ini, 'Filenames', 'BIOS', file);
    iniSet(ini, 'UI', 'SetupWizardIncomplete', 'false');
  }
  console.log(`[${new Date().toLocaleTimeString()}] BIOS ${engine} installé : ${path.join(dir, file)}`);
  return { ok: true, file, dir };
}

function openPath(target, select) {
  const cmd = process.platform === 'win32' ? 'explorer.exe' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
  // V99 — fichier d'un jeu : l'Explorateur s'ouvre sur son dossier, le fichier déjà sélectionné.
  const args = select ? (process.platform === 'win32' ? ['/select,', target] : process.platform === 'darwin' ? ['-R', target] : [path.dirname(target)]) : [target];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
  child.on('error', () => { });
  child.unref();
}

// ---------- extraction d'archives (tar.exe est fourni avec Windows 10/11 et lit les .zip) ----------
const MARKER = '.jarvis-archive.json';
function listGameFiles(dir) {
  const files = [];
  const walk = d => { for (const f of fs.readdirSync(d)) { const a = path.join(d, f); const st = fs.statSync(a); if (st.isDirectory()) walk(a); else if (f !== MARKER && !f.endsWith('.jarvis-part')) files.push(path.relative(GAMES_DIR, a).split(path.sep).join('/')); } };
  walk(dir);
  return files;
}
function extractArchive(archiveAbs) {
  const destDir = archiveAbs.replace(/\.(zip|7z)$/i, '');
  const archiveSize = fs.statSync(archiveAbs).size;
  fs.mkdirSync(destDir, { recursive: true });
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  return new Promise((resolve, reject) => {
    const p = spawn(tar, ['-xf', archiveAbs, '-C', destDir], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', code => {
      if (code !== 0) return reject(new Error('Extraction impossible : ' + (err.trim() || 'code ' + code)));
      // Sécurité : on vérifie qu'aucun fichier extrait ne sort du dossier prévu.
      const files = [];
      const walk = d => { for (const f of fs.readdirSync(d)) { const a = path.join(d, f); const st = fs.lstatSync(a); if (st.isSymbolicLink()) { fs.unlinkSync(a); continue; } if (st.isDirectory()) walk(a); else if (f !== MARKER) files.push(path.relative(GAMES_DIR, a).split(path.sep).join('/')); } };
      walk(destDir);
      try { fs.writeFileSync(path.join(destDir, MARKER), JSON.stringify({ name: path.basename(archiveAbs), size: archiveSize })); } catch (e) { }
      try { fs.unlinkSync(archiveAbs); } catch (e) { }
      resolve(files);
    });
  });
}

// ---------- nettoyage des anciennes versions (V48/V49 copiaient chaque lancement dans %TEMP%) ----------
function cleanupLegacyTemp() {
  let n = 0;
  const tryDel = p => { try { fs.unlinkSync(p); n++; } catch (e) { } };
  try { for (const f of fs.readdirSync(os.tmpdir())) if (f.startsWith('JARVIS_NATIVE_')) tryDel(path.join(os.tmpdir(), f)); } catch (e) { }
  const t = path.join(os.tmpdir(), 'JARVIS_ISO');
  try { for (const f of fs.readdirSync(t)) tryDel(path.join(t, f)); } catch (e) { }
  // Transferts interrompus du dossier games\
  const walk = d => { try { for (const f of fs.readdirSync(d)) { const a = path.join(d, f); const st = fs.statSync(a); if (st.isDirectory()) walk(a); else if (f.endsWith('.jarvis-part')) tryDel(a); } } catch (e) { } };
  walk(GAMES_DIR);
  return n;
}

function serveApp(res) {
  const index = path.join(APP_ROOT, 'www', 'index.html');
  if (!fs.existsSync(index)) return send(res, 404, { error: 'Interface Kartouch introuvable.' });
  const html = fs.readFileSync(index, 'utf8');
  const inject = `<script>window.JARVIS_BRIDGE_TOKEN=${JSON.stringify(TOKEN)};window.JARVIS_BRIDGE_VERSION=${JSON.stringify(VERSION)};</script>`;
  const out = html.includes('</head>') ? html.replace('</head>', inject + '</head>') : inject + html;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  res.end(out);
}

// Fichiers de l'interface (www/js, www/emulatorjs) : lecture seule, confinés au dossier www.
const WWW = path.join(APP_ROOT, 'www');
const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.woff': 'font/woff', '.woff2': 'font/woff2' };
function serveStatic(route, res) {
  let rel;
  try { rel = decodeURIComponent(route); } catch (e) { return send(res, 400, { error: 'Chemin invalide.' }); }
  const abs = path.resolve(WWW, '.' + rel);
  if (!abs.startsWith(WWW + path.sep)) return send(res, 403, { error: 'Accès refusé.' });
  let st;
  try { st = fs.statSync(abs); } catch (e) { return send(res, 404, { error: 'Not found' }); }
  if (!st.isFile()) return send(res, 404, { error: 'Not found' });
  res.writeHead(200, { 'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
  fs.createReadStream(abs).pipe(res);
}

// ---------- serveur ----------
const server = http.createServer(async (req, res) => {
  if (!ALLOWED_HOSTS.has(String(req.headers.host || '').toLowerCase())) return send(res, 403, { error: 'Hôte refusé.' });
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const route = url.pathname;

  if (req.method === 'GET' && route === '/health') return send(res, 200, { ok: true, version: VERSION, api: 5 });
  if (req.method === 'GET' && (route === '/app' || route === '/')) return serveApp(res);
  // V130 : styles et polices de l'interface ; liens Licence et Confidentialité de l'écran Réglages (renvoyaient 401).
  if (req.method === 'GET' && (route.startsWith('/js/') || route.startsWith('/emulatorjs/') || route.startsWith('/css/') || route.startsWith('/fonts/') || route === '/LICENSE.txt' || route === '/confidentialite.html')) return serveStatic(route, res);
  if (!tokenOk(req)) return send(res, 401, { error: 'Jeton Kartouch manquant ou invalide. Ouvre Kartouch via start-jarvis-pc.bat.' });

  try {
    if (req.method === 'GET' && route === '/detect') return send(res, 200, { engines: detect(), gamesDir: GAMES_DIR, enginesJson: ENGINES_JSON });
    if (req.method === 'GET' && route === '/setup') return send(res, 200, setupStatus());
    if (req.method === 'POST' && route === '/setup/emulatorjs') return send(res, 200, { ...ensureEmulatorJS({ force: true }) });

    if (req.method === 'GET' && route === '/compat/ps2') {
      try { return send(res, 200, await ps2Compat()); }
      catch (e) { return send(res, 502, { error: 'Liste de compatibilité indisponible : ' + e.message }); }
    }

    // Sauvegardes des jeux joués dans Kartouch (navigateur) : copiées dans le dossier Kartouch (saves\), donc sur le SSD.
    if (route === '/saves/info' && req.method === 'GET') {
      try { const st = fs.statSync(SAVES_FILE); return send(res, 200, { exists: true, size: st.size, mtime: st.mtimeMs, backups: saveBackups.list().length }); }
      catch (e) { const b = saveBackups.latest(); return send(res, 200, b ? { exists: true, size: b.size, mtime: b.mtime, fromBackup: b.name } : { exists: false }); }
    }
    if (route === '/saves' && req.method === 'GET') {
      const src = fs.existsSync(SAVES_FILE) ? SAVES_FILE : saveBackups.latest()?.file;
      if (!src) return send(res, 404, { error: 'Aucune sauvegarde dans le dossier Kartouch.' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return fs.createReadStream(src).pipe(res);
    }
    if (route === '/saves' && req.method === 'PUT') {
      fs.mkdirSync(path.dirname(SAVES_FILE), { recursive: true });
      const tmp = SAVES_FILE + '.part'; const out = fs.createWriteStream(tmp); let size = 0, tooBig = false;
      for await (const c of req) { size += c.length; if (size > 1024 ** 3) { tooBig = true; break; } if (!out.write(c)) await new Promise(r => out.once('drain', r)); }
      await new Promise(r => out.end(r));
      if (tooBig) { fs.rmSync(tmp, { force: true }); return send(res, 413, { error: 'Sauvegardes trop volumineuses.' }); }
      fs.renameSync(tmp, SAVES_FILE);
      let backup = null; try { backup = saveBackups.keep(SAVES_FILE); } catch (e) { console.log('[copie de secours] ' + e.message); }
      return send(res, 200, { ok: true, size, mtime: fs.statSync(SAVES_FILE).mtimeMs, backup: backup && path.basename(backup) });
    }

    // BIOS de la console du joueur (envoyé depuis l'interface, 16 Mo maximum).
    if (req.method === 'GET' && route === '/pc-console') return send(res, 200, pcConsole.status());
    if (req.method === 'POST' && route === '/pc-console') { const b = await readJson(req); return send(res, 200, pcConsole.set(b)); }
    if (req.method === 'GET' && route === '/pads') return send(res, 200, pads().status());
    if (req.method === 'POST' && route === '/pads') { const b = await readJson(req); return send(res, 200, pads().setAll(b.players, !b.auto)); }
    if (req.method === 'GET' && route === '/inbox') return send(res, 200, { ...(await inbox.scan()), gamesDir: GAMES_DIR, gamesGather });
    if (req.method === 'GET' && route === '/inbox/peek') {
      try { return send(res, 200, inbox.peek(url.searchParams.get('id'), url.searchParams.get('offset'), url.searchParams.get('length'), url.searchParams.get('ref'))); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === 'POST' && (route === '/inbox/take' || route === '/inbox/ignore' || route === '/update/apply')) {
      const b = await readJson(req);
      try {
        if (route === '/inbox/ignore') { inbox.ignore(String(b.id || '')); return send(res, 200, { ok: true }); }
        if (route === '/inbox/take') { const r = await inbox.take(String(b.id || '')); console.log(`[téléchargements] ${r.path} ajouté (venant de ${r.from})`); return send(res, 200, r); }
        const r = await inbox.applyUpdate(String(b.id || ''));
        console.log(`[mise à jour] Kartouch V${r.from} → V${r.to} (${r.changed} fichier(s)). Redémarrage…`);
        send(res, 200, { ...r, restarting: true });
        setTimeout(restartBridge, 300);
        return;
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    // Fichier de jeu complet (petits jeux ajoutés à la bibliothèque du navigateur, PS1 sans BIOS).
    if (req.method === 'GET' && route === '/stored-raw') {
      const abs = safeGamePath(url.searchParams.get('path'));
      if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: 'Fichier introuvable.' });
      const size = fs.statSync(abs).size;
      if (size > 1024 ** 3) return send(res, 413, { error: 'Fichier trop gros pour le navigateur.' });
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store' });
      return fs.createReadStream(abs).pipe(res);
    }
    if (req.method === 'POST' && route === '/import-bios') {
      const engine = url.searchParams.get('engine');
      if (!['pcsx2', 'duckstation'].includes(engine)) return send(res, 400, { error: 'BIOS non pris en charge pour cet émulateur.' });
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 16 * 1024 * 1024) return send(res, 413, { error: 'Fichier trop gros pour un BIOS.' }); chunks.push(c); }
      try { return send(res, 200, importBios(engine, url.searchParams.get('name'), Buffer.concat(chunks))); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }

    // Installation automatique d'un émulateur (téléchargement officiel en arrière-plan).
    if (req.method === 'POST' && route === '/install-engine') {
      const b = await readJson(req);
      if (!ENGINES[b.engine]) return send(res, 400, { error: 'Moteur non autorisé.' });
      if (!installer.installable(b.engine)) return send(res, 400, { error: 'Installation automatique indisponible pour ' + ENGINES[b.engine].label, code: 'NOT_INSTALLABLE' });
      if (findExe(b.engine) && !b.update) return send(res, 200, { engine: b.engine, state: 'done', path: findExe(b.engine), already: true });
      return send(res, 202, installer.start(b.engine));
    }
    if (req.method === 'GET' && route === '/install-status') {
      const id = url.searchParams.get('engine');
      if (!ENGINES[id]) return send(res, 400, { error: 'Moteur non autorisé.' });
      const st = installer.status(id);
      if (st.state === 'done' && !st.portableDone) { st.portableDone = true; portableAll(); }
      return send(res, 200, st);
    }

    // Ouvre l'émulateur SANS jeu, pour que l'utilisateur termine sa configuration (BIOS, dossiers, manette).
    if (req.method === 'POST' && route === '/open-engine') {
      const b = await readJson(req);
      if (!ENGINES[b.engine]) return send(res, 400, { error: 'Moteur non autorisé.' });
      const exe = findExe(b.engine);
      if (!exe) return send(res, 409, { error: ENGINES[b.engine].label + ' introuvable.', code: 'NO_ENGINE' });
      const child = spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) });
      child.on('error', () => { });
      child.unref();
      return send(res, 200, { ok: true });
    }

    // Ouvre (en le créant si besoin) le dossier BIOS de l'émulateur, ou le dossier games\ / engines.json.
    if (req.method === 'POST' && route === '/open-folder') {
      const b = await readJson(req);
      let target = null;
      if (b.what === 'bios' && ['pcsx2', 'duckstation'].includes(b.engine)) {
        const dirs = biosDirs(b.engine);
        target = dirs.find(d => fs.existsSync(d)) || dirs[0];
        fs.mkdirSync(target, { recursive: true });
      } else if (b.what === 'games') target = GAMES_DIR;
      else if (b.what === 'inbox') target = path.join(APP_ROOT, INBOX_DIR_NAME);
      else if (b.what === 'engines') { target = path.join(APP_ROOT, 'engines'); fs.mkdirSync(target, { recursive: true }); }
      let select = false;
      if (b.what === 'game') {
        const abs = safeGamePath(b.path);
        if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: 'Fichier du jeu introuvable dans games\\ (déplacé ou supprimé ?).' });
        target = abs; select = true;
      }
      if (!target) return send(res, 400, { error: 'Dossier inconnu.' });
      openPath(target, select);
      return send(res, 200, { ok: true, path: target });
    }

    // Le jeu est-il déjà stocké (même taille) ?
    if (req.method === 'GET' && route === '/stored') {
      const abs = safeGamePath(url.searchParams.get('path'));
      if (!abs) return send(res, 400, { error: 'Chemin de jeu invalide.' });
      const size = Number(url.searchParams.get('size'));
      let exists = false;
      try { const st = fs.statSync(abs); exists = st.isFile() && (!size || st.size === size); } catch (e) { }
      return send(res, 200, { exists });
    }

    // Envoi d'un fichier de jeu (flux direct sur le disque, sans passer par la mémoire).
    if (req.method === 'POST' && route === '/upload') {
      const rel = url.searchParams.get('path');
      const abs = safeGamePath(rel);
      if (!abs) return send(res, 400, { error: 'Chemin de jeu invalide.' });
      if (!GAME_EXTS.has(path.extname(abs).toLowerCase())) return send(res, 400, { error: 'Format de jeu non pris en charge : ' + path.extname(abs) });
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const part = abs + '.jarvis-part';
      const out = fs.createWriteStream(part);
      let failed = false;
      const fail = (code, msg) => { if (failed) return; failed = true; out.destroy(); fs.unlink(part, () => { }); if (!res.headersSent) send(res, code, { error: msg }); };
      req.on('aborted', () => fail(400, 'Transfert interrompu.'));
      out.on('error', e => fail(500, e.code === 'ENOSPC' ? 'Disque plein.' : e.message));
      out.on('finish', () => {
        if (failed) return;
        try { fs.rmSync(abs, { force: true }); fs.renameSync(part, abs); send(res, 200, { ok: true, path: rel }); }
        catch (e) { fail(500, e.message); }
      });
      req.pipe(out);
      return;
    }

    // Lecture de quelques octets d'un jeu stocké (pour identifier la console).
    if (req.method === 'GET' && route === '/peek') {
      const abs = safeGamePath(url.searchParams.get('path'));
      if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: 'Fichier introuvable.' });
      const size = fs.statSync(abs).size;
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const length = Math.min(65536, Math.max(0, Number(url.searchParams.get('length')) || 0));
      let data = Buffer.alloc(0);
      if (length && offset < size) {
        const fd = fs.openSync(abs, 'r');
        try { const buf = Buffer.alloc(Math.min(length, size - offset)); const n = fs.readSync(fd, buf, 0, buf.length, offset); data = buf.subarray(0, n); }
        finally { fs.closeSync(fd); }
      }
      return send(res, 200, { size, data: data.toString('base64') });
    }

    // Archive déjà décompressée lors d'un lancement précédent ?
    if (req.method === 'GET' && route === '/extracted') {
      const abs = safeGamePath(url.searchParams.get('path'));
      if (!abs || !/\.(zip|7z)$/i.test(abs)) return send(res, 400, { error: 'Chemin invalide.' });
      const dest = abs.replace(/\.(zip|7z)$/i, '');
      try {
        const m = JSON.parse(fs.readFileSync(path.join(dest, MARKER), 'utf8'));
        if (Number(m.size) === Number(url.searchParams.get('size'))) return send(res, 200, { done: true, files: listGameFiles(dest) });
      } catch (e) { }
      return send(res, 200, { done: false });
    }

    // Décompression d'une archive déjà envoyée.
    if (req.method === 'POST' && route === '/extract') {
      const b = await readJson(req);
      const abs = safeGamePath(b.path);
      if (!abs || !/\.(zip|7z)$/i.test(abs) || !fs.existsSync(abs)) return send(res, 400, { error: 'Archive introuvable.' });
      const files = await extractArchive(abs);
      return send(res, 200, { ok: true, files });
    }

    // V95 — état d'un lancement : 'running', 'hung' (figé puis fermé par Kartouch) ou 'exited'.
    if (req.method === 'GET' && route === '/launch-status') {
      const l = launches.get(String(url.searchParams.get('id') || ''));
      return send(res, l ? 200 : 404, l ? { state: l.state, engine: l.engine } : { error: 'Lancement inconnu.' });
    }

    // Lancement d'un jeu stocké dans games\.
    if (req.method === 'POST' && route === '/launch-stored') {
      const b = await readJson(req);
      if (!ENGINES[b.engine]) return send(res, 400, { error: 'Moteur non autorisé.' });
      const abs = safeGamePath(b.path);
      if (!abs || !fs.existsSync(abs)) return send(res, 404, { error: 'Jeu introuvable dans games\\ : ' + b.path, code: 'NOT_STORED' });
      const r = await launchEngine(b.engine, abs, b.fullscreen !== false, b.hd);
      if (!r.ok) return send(res, 502, { error: r.error, code: 'ENGINE_EXITED' });
      return send(res, 200, { ok: true, message: ENGINES[b.engine].label + ' lancé.', launchId: r.launchId });
    }

    // Lancement d'un jeu déjà présent ailleurs sur le PC (aucune copie).
    if (req.method === 'POST' && route === '/launch') {
      const b = await readJson(req);
      if (!ENGINES[b.engine]) return send(res, 400, { error: 'Moteur non autorisé.' });
      const rom = String(b.rom || '');
      if (!path.isAbsolute(rom) || !fs.existsSync(rom) || !fs.statSync(rom).isFile()) return send(res, 400, { error: 'Fichier introuvable : ' + rom });
      if (!GAME_EXTS.has(path.extname(rom).toLowerCase())) return send(res, 400, { error: 'Format de jeu non pris en charge.' });
      const r = await launchEngine(b.engine, rom, b.fullscreen !== false, b.hd);
      if (!r.ok) return send(res, 502, { error: r.error, code: 'ENGINE_EXITED' });
      return send(res, 200, { ok: true, message: ENGINES[b.engine].label + ' lancé.', launchId: r.launchId });
    }

    // Suppression d'un jeu stocké (depuis la bibliothèque).
    if (req.method === 'POST' && route === '/delete-stored') {
      const b = await readJson(req);
      const abs = safeGamePath(b.path);
      if (!abs) return send(res, 400, { error: 'Chemin invalide.' });
      const top = path.join(GAMES_DIR, path.relative(GAMES_DIR, abs).split(path.sep)[0]);
      fs.rmSync(top, { recursive: true, force: true });
      return send(res, 200, { ok: true });
    }
  } catch (e) {
    return send(res, e.code === 'NO_ENGINE' ? 409 : 500, { error: e.message, code: e.code });
  }
  return send(res, 404, { error: 'Not found' });
});

let portTries = 0;
server.on('error', e => {
  // Après une mise à jour, l'ancien bridge libère le port : on attend un peu.
  if (e.code === 'EADDRINUSE' && process.env.JARVIS_WAIT_PORT && portTries++ < 50) return setTimeout(() => server.listen(PORT, '127.0.0.1'), 300);
  if (e.code === 'EADDRINUSE') console.error(`Le port ${PORT} est déjà utilisé (un autre bridge Kartouch tourne peut-être déjà).`);
  else console.error(e);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1');
server.on('listening', () => {
  const n = cleanupLegacyTemp();
  const portable = portableAll();
  if (portable.length) console.log(`Mode portable (réglages et sauvegardes dans le dossier Kartouch) : ${portable.join(', ')}`);
  console.log(`${VERSION} — http://127.0.0.1:${PORT}/app`);
  if (!process.env.JARVIS_NO_EJS_DOWNLOAD) setTimeout(() => ensureEmulatorJS(), 4000); // V94
  console.log(`Jeux stockés dans : ${GAMES_DIR} (le même dossier pour toutes les versions)`);
  gatherGames({ appRoot: APP_ROOT, target: GAMES_DIR, log: m => console.log(`[jeux] ${m}`) })
    .then(r => Object.assign(gamesGather, { moved: r.moved.length, kept: r.kept.length }))
    .catch(e => console.log(`[jeux] rangement impossible : ${e.message}`))
    .finally(() => Object.assign(gamesGather, { running: false, at: Date.now() }));
  setTimeout(() => { try { const c = pcConsole.ensure(); if (c.desktop) console.log('Raccourci « Kartouch » sur le bureau : prêt.'); } catch (e) { console.log('[mode console] ' + e.message); } }, 1500);
  if (n) console.log(`${n} ancien(s) fichier(s) temporaire(s) supprimé(s).`);
  const d = detect();
  for (const [id, v] of Object.entries(d)) console.log(`  ${v.ok ? '✔' : '·'} ${v.label}${v.ok ? '  ' + v.path : ''}`);
  console.log(`Émulateur installé ailleurs ? Indique son chemin dans ${ENGINES_JSON}`);
});
