// Kit de tests JARVIS — lancer avec :  npm test
// 1. Analyse du code (variables non déclarées, erreurs de syntaxe)
// 2. Identification des consoles (images de test synthétiques)
// 3. Desktop Bridge PC (sécurité, stockage, lancement)
// 4. Routage Android (plugin simulé : lecteur intégré, émulateurs externes)
// 5. Navigateur réel (Playwright) : chargement de l'interface et d'un jeu GBA
// 3c. Installation automatique des émulateurs
// 6. JARVIS Cloud : serveur de streaming (faux Docker) et parcours complet dans l'interface
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');
const fixtures = require('./fixtures');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-tests-'));
process.env.JARVIS_NO_EJS_DOWNLOAD = '1'; // V94 : aucun téléchargement réel pendant les tests
const ROMS = fixtures.make(path.join(TMP, 'roms'));
let APP_DIR = null, HOME_DIR = null;
let failed = 0, passed = 0, skipped = 0;
const ok = (cond, label, extra = '') => { if (cond) { passed++; console.log('  ✔ ' + label); } else { failed++; console.log('  ✖ ' + label + (extra ? '  → ' + extra : '')); } };
const skip = (label, why) => { skipped++; console.log(`  ○ ${label} (ignoré : ${why})`); };
const section = t => console.log('\n■ ' + t);

// Scripts de l'interface, dans l'ordre de index.html
function scriptOrder() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  return [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
}
const routingSrc = () => fs.readFileSync(path.join(WWW, 'js', 'routing.js'), 'utf8');

// Contexte d'exécution du module de routage, avec le strict nécessaire simulé.
function routingContext(extra = {}) {
  const log = { msg: '', diag: [] };
  const ctx = {
    console, fetch, File, Blob, URL, TextDecoder, Uint8Array, ArrayBuffer, Buffer, Promise, Math, Date, JSON, Number, String, Set, Map, Object, Array, RegExp, Error,
    performance: require('perf_hooks').performance,
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    location: { protocol: 'http:', port: '17839', origin: 'http://127.0.0.1:17839' },
    setStatus: t => { log.status = t; }, setMessage: t => { log.msg = String(t).replace(/<[^>]+>/g, ''); }, logDiag: (a, b) => log.diag.push(a + ': ' + b),
    escapeHtml: s => String(s),
    cores: { gba: 'mgba', gb: 'gambatte', gbc: 'gambatte', nes: 'nestopia', sfc: 'bsnes', n64: 'parallel_n64', nds: 'desmume2015', iso: 'ppsspp', cue: 'pcsx_rearmed', bin: 'pcsx_rearmed', cso: 'ppsspp', pce: 'mednafen_pce', a26: 'stella2014', vb: 'beetle_vb' },
    systemNames: { gba: 'GAME BOY ADVANCE' },
    dbPut: async () => {}, dbAll: async () => [], renderLibrary() {}, renderStats() {}, updateGameCenter() {}, libraryGames: [],
    ...extra
  };
  ctx.window = { prompt: () => '3', ...(extra.window || {}) };
  ctx.prompt = ctx.window.prompt;
  vm.createContext(ctx);
  vm.runInContext(routingSrc(), ctx, { filename: 'routing.js' });
  return { ctx, log, run: code => vm.runInContext(code, ctx) };
}
const romFile = n => new File([fs.readFileSync(path.join(ROMS, n))], n);

async function testLint() {
  section('1. Analyse du code');
  let ESLint;
  try { ({ ESLint } = require('eslint')); } catch (e) { return skip('ESLint', 'lance « npm install » pour l’installer'); }
  const code = scriptOrder().map(f => fs.readFileSync(path.join(WWW, f), 'utf8')).join('\n;\n');
  const browserGlobals = ['window', 'document', 'location', 'navigator', 'localStorage', 'sessionStorage', 'fetch', 'File', 'Blob', 'URL', 'XMLHttpRequest', 'performance', 'atob', 'btoa',
    'alert', 'confirm', 'prompt', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'indexedDB', 'crypto',
    'TextEncoder', 'TextDecoder', 'Image', 'FileReader', 'Event', 'CustomEvent', 'getComputedStyle', 'matchMedia', 'AudioContext', 'HTMLElement', 'MutationObserver', 'ResizeObserver',
    'screen', 'history', 'structuredClone', 'webkitAudioContext', 'SpeechSynthesisUtterance', 'speechSynthesis', 'DOMParser', 'AbortController', 'KeyboardEvent', 'innerWidth', 'innerHeight'];
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: { languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: Object.fromEntries(browserGlobals.map(g => [g, 'readonly'])) }, rules: { 'no-undef': 'error' } } });
  const [res] = await eslint.lintText(code, { filePath: 'jarvis-all.js' });
  ok(res.errorCount === 0, `aucune variable non déclarée ni erreur de syntaxe (${scriptOrder().length} fichiers)`, res.messages.slice(0, 5).map(m => `${m.line}: ${m.message}`).join(' | '));
  for (const f of ['desktop-bridge.js', 'scripts/patch-android.js', 'scripts/fetch-cores.js', 'scripts/fetch-emulatorjs.js', 'backend/server.js']) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue;
    try { new vm.Script(fs.readFileSync(p, 'utf8').replace(/^#!.*/, '')); ok(true, `syntaxe de ${f}`); } catch (e) { ok(false, `syntaxe de ${f}`, e.message); }
  }
}

async function testIdentification() {
  section('2. Identification des consoles');
  const { run, ctx } = routingContext();
  const cases = [['Tekken6_PSP.iso', 'ppsspp'], ['ps2.iso', 'pcsx2'], ['ps1.iso', 'duckstation'], ['gc.iso', 'dolphin'], ['wii.iso', 'dolphin'],
    ['Halo3.iso', 'xenia'], ['HaloCE.iso', 'xemu'], ['FF7.pbp', 'duckstation'], ['SoulCalibur.chd', 'flycast'], ['Zelda.3ds', 'azahar']];
  for (const [name, engine] of cases) {
    ctx.__f = romFile(name);
    const id = await run('identifyGame(fileReader(__f))');
    ok(id && id.engine === engine, `${name} → ${engine}`, JSON.stringify(id));
  }
  ctx.__f = romFile('Crash.cue'); ctx.__b = romFile('Crash (Track 1).bin');
  const cue = await run('identifyGame(fileReader(__f), fileReader(__b))');
  ok(cue && cue.system === 'PlayStation 1' && cue.id === 'SCES-00344', '.cue + .bin brut 2352 → PS1 (SCES-00344)', JSON.stringify(cue));
  ctx.__f = romFile('homebrew.gba');
  const gba = await run('identifyGame(fileReader(__f))');
  ok(gba && gba.web === 'mgba', 'homebrew.gba → navigateur (mGBA)', JSON.stringify(gba));
  for (const [n, want] of [['ULUS10466.iso', true], ['tekken_6.iso', true], ['Tekken6_PSP.iso', true], ['God of War.iso', false]]) ok(run('PSP_NAME_RE').test(n) === want, `nom « ${n} » ${want ? 'reconnu' : 'non reconnu'} comme PSP`);
}

async function testBridge() {
  section('3. Desktop Bridge PC');
  const app = path.join(TMP, 'app');
  fs.cpSync(ROOT, app, { recursive: true, filter: s => !/[\\/](node_modules|android|games|\.git)([\\/]|$)/.test(s.slice(ROOT.length)) });
  const engines = { ppsspp: 'PPSSPPWindows64.exe', pcsx2: 'pcsx2-qt.exe', duckstation: 'duckstation-qt-x64-ReleaseLTCG.exe', dolphin: 'Dolphin.exe', xenia: 'xenia_canary.exe' };
  // Faux émulateurs : ils restent ouverts 8 s, sauf DuckStation qui se ferme aussitôt (simule un BIOS manquant).
  for (const [id, exe] of Object.entries(engines)) { fs.mkdirSync(path.join(app, 'engines', id), { recursive: true }); fs.writeFileSync(path.join(app, 'engines', id, exe), id === 'duckstation' ? '#!/bin/sh\nexit 1\n' : '#!/bin/sh\necho "$@" >> "$(dirname "$0")/args.txt"\nsleep 8\n', { mode: 0o755 }); }
  const canRunFakes = process.platform !== 'win32';
  const home = path.join(TMP, 'home');
  fs.mkdirSync(path.join(home, 'Documents', 'PCSX2', 'bios'), { recursive: true });
  fs.writeFileSync(path.join(home, 'Documents', 'PCSX2', 'bios', 'scph-70012.bin'), Buffer.alloc(4 * 1024 * 1024));
  // Faux site officiel de xemu : l'interface doit l'installer toute seule au premier jeu Xbox.
  const xsrc = path.join(TMP, 'xemu-src', 'xemu-win'); fs.mkdirSync(xsrc, { recursive: true });
  fs.writeFileSync(path.join(xsrc, 'xemu.exe'), '#!/bin/sh\nsleep 8\n', { mode: 0o755 });
  const msrc = path.join(TMP, 'xemu-src', 'melonDS'); fs.mkdirSync(msrc, { recursive: true });
  fs.writeFileSync(path.join(msrc, 'melonDS.exe'), '#!/bin/sh\necho "$@" >> "$(dirname "$0")/args.txt"\nsleep 8\n', { mode: 0o755 });
  const xzip = path.join(TMP, 'xemu.zip'), mzip = path.join(TMP, 'melonds.zip');
  let installSrv = null, installEnv = {};
  try {
    require('child_process').execFileSync('zip', ['-qr', xzip, 'xemu-win'], { cwd: path.dirname(xsrc) });
    require('child_process').execFileSync('zip', ['-qr', mzip, 'melonDS'], { cwd: path.dirname(msrc) });
    // Faux installeur NSIS de Play! : écrit un faux Play.exe (qui note ses arguments) dans le dossier /D=.
    const playSetup = Buffer.from('#!/bin/sh\nfor a in "$@"; do case "$a" in /D=*) d="${a#/D=}";; esac; done\nmkdir -p "$d"\nprintf \'#!/bin/sh\\necho "$@" >> "$(dirname "$0")/args.txt"\\nsleep 8\\n\' > "$d/Play.exe"\nchmod +x "$d/Play.exe"\n');
    installSrv = require('http').createServer((q, r) => { const b = /Play-x86/.test(q.url) ? playSetup : fs.readFileSync(/melon/i.test(q.url) ? mzip : xzip); r.writeHead(200, { 'Content-Length': b.length }); r.end(b); });
    await new Promise(r => installSrv.listen(0, '127.0.0.1', r));
    installEnv = { JARVIS_TEST_INSTALL: JSON.stringify({ http: true, hosts: ['127.0.0.1'], win: false, quiet: true, catalog: { xemu: { source: 'url', url: `http://127.0.0.1:${installSrv.address().port}/xemu-win-x86_64-release.zip`, home: 'xemu.app' },
      melonds: { source: 'url', url: `http://127.0.0.1:${installSrv.address().port}/melonDS-windows-x86_64.zip`, home: 'melonds.kuribo64.net' },
      play: { source: 'url', url: `http://127.0.0.1:${installSrv.address().port}/Play-x86-64.exe`, setup: 'nsis', home: 'purei.org' } } }) };
  } catch (e) { installSrv = null; }
  APP_DIR = app; HOME_DIR = home;
  fs.mkdirSync(path.join(app, 'engines', 'pcsx2', 'resources'), { recursive: true });
  fs.writeFileSync(path.join(app, 'engines', 'pcsx2', 'resources', 'GameIndex.yaml'),
    'SLUS-21231:\n  name: "Shadow of the Colossus"\n  region: "NTSC-U"\n  compat: 5\n  gsHWFixes:\n    name: "piège"\n'
    + 'SLUS-20062:\n  name: "Grand Theft Auto III"\n  region: "NTSC-U"\n  compat: 6\n'
    + 'SLES-50000:\n  name: "Jeu Cassé"\n  region: "PAL-E"\n  compat: 2\n'
    + 'SLPM-60000:\n  name: "Jeu Inconnu"\n  region: "NTSC-J"\n');
  // V94 — faux téléchargeur d'EmulatorJS (aucun accès Internet pendant les tests) : écrit une copie locale minimale.
  fs.mkdirSync(path.join(app, 'scripts'), { recursive: true });
  fs.rmSync(path.join(app, 'www', 'emulatorjs'), { recursive: true, force: true });
  fs.writeFileSync(path.join(app, 'scripts', 'fetch-emulatorjs.js'), "const fs=require('fs'),p=require('path');const d=p.join(__dirname,'..','www','emulatorjs','data');setTimeout(()=>{fs.mkdirSync(d,{recursive:true});fs.writeFileSync(p.join(d,'loader.js'),'//test');console.log('ok');},300);");
  const bridge = spawn(process.execPath, [path.join(app, 'desktop-bridge.js')], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...installEnv, JARVIS_NO_EJS_DOWNLOAD: '', JARVIS_GAMES_DIR: path.join(app, 'games'), JARVIS_TEST_HANG: '1', JARVIS_HANG_SECONDS: '2', JARVIS_HANG_POLL_MS: '300', USERPROFILE: home, HOME: home, APPDATA: path.join(home, 'AppData'), LOCALAPPDATA: path.join(home, 'Local') } });
  let out = ''; bridge.stdout.on('data', d => out += d); bridge.stderr.on('data', d => out += d);
  await new Promise(r => setTimeout(r, 1200));
  if (/déjà utilisé/.test(out)) { bridge.kill(); return skip('Bridge', 'le port 17839 est occupé : ferme JARVIS avant de lancer les tests'); }
  const B = 'http://127.0.0.1:17839';
  try {
    const html = await (await fetch(B + '/app')).text();
    const token = (html.match(/JARVIS_BRIDGE_TOKEN="([a-f0-9]+)"/) || [])[1];
    ok(!!token, 'jeton injecté dans /app');
    const attack = await fetch(B + '/launch', { method: 'POST', body: JSON.stringify({ engine: 'ppsspp', executable: process.execPath, rom: __filename, args: ['-e', '1'] }) });
    ok(attack.status === 401, 'lancement sans jeton refusé (faille V48)');
    ok(!(await fetch(B + '/launch', { method: 'OPTIONS' })).headers.get('access-control-allow-origin'), 'aucun en-tête CORS');
    // fetch() interdit de modifier l'en-tête Host : on passe par le module http.
    const rebinding = await new Promise(res => require('http').get({ host: '127.0.0.1', port: 17839, path: '/health', headers: { Host: 'evil.example:17839' } }, r => { r.resume(); res(r.statusCode); }).on('error', () => res(0)));
    ok(rebinding === 403, 'DNS rebinding refusé');
    for (const bad of ['../evil.iso', 'x/../../evil.iso', 'C:/Windows/evil.iso', 'a/con.iso']) {
      const r = await fetch(B + '/upload?path=' + encodeURIComponent(bad), { method: 'POST', headers: { 'X-Jarvis-Token': token }, body: 'x' });
      ok(r.status === 400, `chemin malveillant refusé : ${bad}`);
    }
    ok((await fetch(B + '/js/config.js')).status === 200, 'fichiers de l’interface servis (/js/)');
    { // V94 — copie locale d'EmulatorJS téléchargée toute seule après le démarrage
      let st = null;
      for (let i = 0; i < 40; i++) { st = await (await fetch(B + '/setup', { headers: { 'X-Jarvis-Token': token } })).json(); if (st.emulatorjsLocal) break; await new Promise(r => setTimeout(r, 250)); }
      ok(st && st.emulatorjsLocal && st.emulatorjsDownload && st.emulatorjsDownload.state === 'ok', 'PC : copie locale d’EmulatorJS téléchargée toute seule au lancement (jeu hors ligne) (V94)', JSON.stringify(st && st.emulatorjsDownload));
    }
    const iso = fs.readFileSync(path.join(ROMS, 'Tekken6_PSP.iso'));
    const up = await fetch(B + '/upload?path=' + encodeURIComponent('Tekken6/Tekken6_PSP.iso'), { method: 'POST', headers: { 'X-Jarvis-Token': token }, body: iso });
    ok(up.status === 200 && fs.existsSync(path.join(app, 'games', 'Tekken6', 'Tekken6_PSP.iso')), 'jeu copié une fois dans games\\');
    const st = await (await fetch(B + `/stored?path=Tekken6/Tekken6_PSP.iso&size=${iso.length}`, { headers: { 'X-Jarvis-Token': token } })).json();
    ok(st.exists === true, 'jeu déjà stocké reconnu (pas de recopie)');
    const peek = await (await fetch(B + '/peek?path=Tekken6/Tekken6_PSP.iso&offset=32769&length=5', { headers: { 'X-Jarvis-Token': token } })).json();
    ok(Buffer.from(peek.data, 'base64').toString() === 'CD001', 'lecture partielle (/peek)');
    const launch = await fetch(B + '/launch-stored', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'ppsspp', path: 'Tekken6/Tekken6_PSP.iso' }) });
    if (canRunFakes) {
      ok(launch.status === 200 && /ppsspp ← .*Tekken6_PSP\.iso/.test(out), 'PPSSPP lancé sur le jeu stocké (et resté ouvert)');
      const argsTxt = fs.readFileSync(path.join(app, 'engines', 'ppsspp', 'args.txt'), 'utf8');
      ok(/^--fullscreen --escape-exit .*Tekken6_PSP\.iso/.test(argsTxt.trim()), 'PPSSPP lancé en plein écran (Échap ramène à JARVIS)', argsTxt);
      await fetch(B + '/launch-stored', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'ppsspp', path: 'Tekken6/Tekken6_PSP.iso', fullscreen: false }) });
      ok(!/--fullscreen/.test(fs.readFileSync(path.join(app, 'engines', 'ppsspp', 'args.txt'), 'utf8').trim().split('\n').pop()), 'réglage « plein écran » désactivable');
      const quit = await fetch(B + '/launch-stored', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'duckstation', path: 'Tekken6/Tekken6_PSP.iso' }) });
      const qj = await quit.json();
      ok(quit.status === 502 && qj.code === 'ENGINE_EXITED' && /fermé tout de suite/.test(qj.error), 'émulateur qui se ferme aussitôt : signalé à l’utilisateur');
    } else skip('lancement des faux émulateurs', 'impossible sous Windows (ils sont simulés par des scripts)');
    const missing = await fetch(B + '/launch-stored', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'azahar', path: 'Tekken6/Tekken6_PSP.iso' }) });
    ok(missing.status === 409, 'émulateur absent signalé (code NO_ENGINE)');
    const setup = await (await fetch(B + '/setup', { headers: { 'X-Jarvis-Token': token } })).json();
    ok(setup.bios.pcsx2.found.includes('scph-70012.bin') && setup.bios.duckstation.found.length === 0, 'assistant : BIOS PS2 trouvé, BIOS PS1 manquant', JSON.stringify(setup.bios));
    ok(setup.xemu.configured === false, 'assistant : xemu non configuré');
    const of = await fetch(B + '/open-folder', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ what: 'bios', engine: 'duckstation' }) });
    ok(of.status === 200 && fs.existsSync(path.join(app, 'engines', 'duckstation', 'bios')), 'assistant : dossier BIOS PS1 créé et ouvert (à côté de DuckStation : mode portable)');
    // Mode portable : émulateurs installés dans le dossier JARVIS → réglages et sauvegardes à côté d'eux (SSD).
    ok(fs.existsSync(path.join(app, 'engines', 'pcsx2', 'portable.ini')) && fs.existsSync(path.join(app, 'engines', 'duckstation', 'portable.txt')) && fs.existsSync(path.join(app, 'engines', 'dolphin', 'portable.txt')), 'mode portable activé pour PCSX2, DuckStation et Dolphin installés dans JARVIS');
    ok(fs.existsSync(path.join(app, 'engines', 'pcsx2', 'bios', 'scph-70012.bin')) && fs.existsSync(path.join(home, 'Documents', 'PCSX2', 'bios', 'scph-70012.bin')), 'BIOS déjà présent dans Documents recopié à côté de PCSX2 (l’original n’est pas touché)');
    const oe = await fetch(B + '/open-engine', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'azahar' }) });
    ok(oe.status === 409, 'assistant : ouvrir un émulateur absent → message clair');
    ok((await fetch(B + '/open-folder', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ what: 'C:/Windows' }) })).status === 400, 'assistant : dossier arbitraire refusé');
    { // V99 — 📂 dossier d'un jeu : seulement un fichier de games\, jamais ailleurs
      const post = body => fetch(B + '/open-folder', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const okGame = await post({ what: 'game', path: 'Tekken6/Tekken6_PSP.iso' });
      const missing = await post({ what: 'game', path: 'Inconnu/rien.gba' });
      const escape = await post({ what: 'game', path: '../desktop-bridge.js' });
      ok(okGame.status === 200 && missing.status === 404 && /introuvable/.test((await missing.json()).error) && escape.status === 404, 'dossier d’un jeu : ouvert sur son fichier, refusé hors du dossier games (V99)', okGame.status + '/' + missing.status + '/' + escape.status);
    }
    // BIOS du joueur : vérifié, installé au bon endroit, PCSX2 réglé.
    const ps2bios = Buffer.alloc(4 * 1024 * 1024); ps2bios.write('RESET', 0x2700, 'latin1'); ps2bios.write('ROMDIR', 0x2710, 'latin1');
    const ib = await fetch(B + '/import-bios?engine=pcsx2&name=SCPH-39004.bin', { method: 'POST', headers: { 'X-Jarvis-Token': token }, body: ps2bios });
    const ibj = await ib.json();
    const ini = (() => { try { return fs.readFileSync(path.join(app, 'engines', 'pcsx2', 'inis', 'PCSX2.ini'), 'utf8'); } catch (e) { return ''; } })();
    ok(ib.status === 200 && fs.existsSync(path.join(app, 'engines', 'pcsx2', 'bios', 'SCPH-39004.bin')) && /BIOS = SCPH-39004\.bin/.test(ini) && /SetupWizardIncomplete = false/.test(ini), 'BIOS PS2 importé : rangé à côté de PCSX2 (portable, sur le SSD) et sélectionné automatiquement', JSON.stringify(ibj) + ini);
    const fake = await fetch(B + '/import-bios?engine=pcsx2&name=jeu.iso', { method: 'POST', headers: { 'X-Jarvis-Token': token }, body: Buffer.alloc(4 * 1024 * 1024) });
    ok(fake.status === 400 && /pas un BIOS/.test((await fake.json()).error), 'fichier qui n’est pas un BIOS PS2 refusé (message clair)');
    const ps1bios = Buffer.alloc(512 * 1024); ps1bios.write('Sony Computer Entertainment Inc.', 0x108, 'latin1');
    const ib1 = await fetch(B + '/import-bios?engine=duckstation&name=../../scph1001.bin', { method: 'POST', headers: { 'X-Jarvis-Token': token }, body: ps1bios });
    ok(ib1.status === 200 && fs.existsSync(path.join(app, 'engines', 'duckstation', 'bios', 'scph1001.bin')), 'BIOS PS1 importé (nom nettoyé, pas de sortie du dossier)');
    ok((await fetch(B + '/import-bios?engine=pcsx2&name=x.bin', { method: 'POST', body: ps2bios })).status === 401, 'import de BIOS refusé sans jeton');
    fs.rmSync(path.join(app, 'engines', 'duckstation', 'bios', 'scph1001.bin'));
    // Installation automatique des émulateurs
    const det = await (await fetch(B + '/detect', { headers: { 'X-Jarvis-Token': token } })).json();
    ok((await (await fetch(B + '/health')).json()).api === 5 && (await (await fetch(B + '/health')).json()).version === 'Kartouch Desktop Bridge 5.1' && det.engines.play.installable && det.engines.pcsx2.installable && !det.engines.azahar.installable && !det.engines.cemu.installable, 'bridge 5 : émulateurs installables automatiquement signalés à l’interface ; 3DS et Wii U jamais téléchargés par Kartouch (V124)');
    ok((await (await fetch(B + '/install-engine', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'azahar' }) })).json()).code === 'NOT_INSTALLABLE', '3DS : installation automatique refusée par le bridge (V124)');
    const already = await (await fetch(B + '/install-engine', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'ppsspp' }) })).json();
    ok(already.state === 'done' && already.already === true, 'bridge 4 : émulateur déjà présent → aucun téléchargement');
    ok((await fetch(B + '/install-engine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'azahar' }) })).status === 401, 'bridge 4 : installation refusée sans jeton');
    ok((await fetch(B + '/install-engine', { method: 'POST', headers: { 'X-Jarvis-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ engine: 'malware' }) })).status === 400, 'bridge 4 : installation d’un programme hors liste refusée');
    // Émulateur décompressé dans un sous-dossier (comme Dolphin-x64\Dolphin.exe) : trouvé quand même.
    fs.mkdirSync(path.join(app, 'engines', 'cemu', 'Cemu_2.6'), { recursive: true }); fs.writeFileSync(path.join(app, 'engines', 'cemu', 'Cemu_2.6', 'Cemu.exe'), '');
    const det2 = await (await fetch(B + '/detect', { headers: { 'X-Jarvis-Token': token } })).json();
    ok(det2.engines.cemu.ok && /Cemu_2\.6/.test(det2.engines.cemu.path), 'bridge 4 : émulateur rangé dans un sous-dossier de engines\\ trouvé');
    await testUiThroughBridge(token, () => out, !!installSrv && canRunFakes);
  } finally { bridge.kill(); installSrv?.close(); }
}

// Interface ouverte exactement comme l'utilisateur : via start-jarvis-pc.bat → http://127.0.0.1:17839/app
async function testUiThroughBridge(token, _o, canInstall) {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { return skip('interface via le bridge', 'Playwright non installé'); }
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return skip('interface via le bridge', 'Chromium non installé'); }
  try {
    const page = await browser.newPage(); await page.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); if (!localStorage.getItem('kartouchSimple')) localStorage.setItem('kartouchSimple', '0'); if (!localStorage.getItem('kartouchLang')) localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} }); 
    const errors = [], bad = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && !/cdn\.emulatorjs/.test(r.url())) bad.push(r.status() + ' ' + r.url()); });
    await page.goto('http://127.0.0.1:17839/app');
    await page.waitForTimeout(1500);
    ok(errors.length === 0 && bad.length === 0, 'interface via le bridge : tous les fichiers chargés, aucune erreur', [...errors, ...bad].join(' | '));
    const msg = () => page.$eval('#msg', e => e.innerText.replace(/\s+/g, ' '));
    ok(/Desktop Bridge (connecté|connected)/.test(await msg()), 'bannière : bridge connecté');
    await page.waitForTimeout(800);
    const setupText = await page.evaluate(() => document.getElementById('setupModal').classList.contains('open') ? document.getElementById('setupBody').innerText : '');
    ok(/PlayStation 2 — prêt/.test(setupText) && /PlayStation 1 — BIOS manquant/.test(setupText) && /DOSSIER BIOS/.test(setupText), 'assistant ouvert au premier lancement, avec le bon diagnostic', setupText.slice(0, 200));
    await page.click('#closeSetup');
    await page.reload(); await page.waitForTimeout(1500);
    ok(!(await page.evaluate(() => document.getElementById('setupModal').classList.contains('open'))), 'assistant non réaffiché aux lancements suivants');
    await page.setInputFiles('#rom', ['Crash.cue', 'Crash (Track 1).bin'].map(f => path.join(ROMS, f)));
    await page.waitForTimeout(6000);
    const m = await msg();
    // Petit jeu PS1 de test (< 128 Mo) : il part dans le navigateur (pcsx_rearmed), avec ses deux fichiers.
    const st = await page.evaluate(() => ({ core: window.EJS_core, name: window.EJS_gameName, ext: Object.keys(window.EJS_externalFiles || {}) }));
    ok(!/a besoin de/.test(m) && st.core === 'pcsx_rearmed' && st.name === 'Crash.cue' && st.ext.includes('/Crash (Track 1).bin'), '.cue + .bin sélectionnés ensemble : les deux fichiers arrivent jusqu’au lancement', m.slice(0, 120) + ' ' + JSON.stringify(st));
    // Gros jeu PS1 (> 128 Mo) sans BIOS PS1 sur le PC : il reste dans JARVIS (pas besoin de BIOS), pas DuckStation.
    const bigDir = path.join(TMP, 'bigps1'); fs.mkdirSync(bigDir, { recursive: true });
    fs.copyFileSync(path.join(ROMS, 'Crash.cue'), path.join(bigDir, 'Crash.cue'));
    fs.copyFileSync(path.join(ROMS, 'Crash (Track 1).bin'), path.join(bigDir, 'Crash (Track 1).bin'));
    fs.truncateSync(path.join(bigDir, 'Crash (Track 1).bin'), 300 * 1024 * 1024);
    await page.setInputFiles('#rom', ['Crash.cue', 'Crash (Track 1).bin'].map(f => path.join(bigDir, f)));
    await page.waitForTimeout(6000);
    const big = await page.evaluate(() => ({ core: window.EJS_core, msg: document.getElementById('msg').innerText }));
    ok(big.core === 'pcsx_rearmed' && !/BIOS de ta PS1|DuckStation/.test(big.msg), 'gros jeu PS1 sans BIOS : joué dans JARVIS (aucun BIOS demandé)', JSON.stringify(big).slice(0, 200));
    await page.setInputFiles('#rom', path.join(ROMS, 'Tekken6_PSP.iso'));
    await page.waitForTimeout(6000);
    ok(/lancé dans <?b?>?PPSSPP|lancé dans PPSSPP/.test(await msg()), 'ISO PSP lancée dans PPSSPP depuis l’interface', (await msg()).slice(0, 160));
    const lib = await page.evaluate(async () => (await dbAll()).map(g => g.name));
    ok(lib.includes('Tekken6_PSP.iso'), 'jeu ajouté à la bibliothèque après le lancement', JSON.stringify(lib));
    await page.evaluate(() => renderHome());
    const cont = await page.$eval('#homeContinue', e => e.innerText.replace(/\s+/g, ' '));
    ok(/CONTINUER/.test(cont) && /Tekken6_PSP\.iso/.test(cont) && /Émulateur PC/.test(cont), 'tuile « Continuer » sur l’accueil', cont);
    await page.evaluate(() => openCompat()); await page.waitForTimeout(800);
    const live = await page.evaluate(() => document.getElementById('compatBody').innerText);
    ok(/Ton PC/i.test(live) && /S’installera tout seul/.test(live) && /Prêt/.test(live), 'fenêtre consoles sur PC : état réel de chaque console (prêt, s’installera tout seul, BIOS…)', live.slice(0, 160));
    await page.evaluate(() => document.getElementById('compatModal').classList.remove('open'));
    // Sauvegardes des jeux joués dans JARVIS → dossier JARVIS (saves\), puis restauration sur un « autre PC ».
    const sync = await page.evaluate(async () => {
      const put = (name, store, key, val) => new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore(store); r.onsuccess = () => { const tx = r.result.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); });
      const get = (name, store, key) => new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains(store)) { db.close(); return res(undefined); } const q = db.transaction(store).objectStore(store).get(key); q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => rej(q.error); }; r.onerror = () => rej(r.error); });
      await put('/data/saves', 'FILE_DATA', '/data/saves/pokemon.dsv', { contents: new Uint8Array([1, 2, 3, 250]), mode: 33206 });
      await put('EmulatorJS-core', 'core', 'desmume2015', new Uint8Array(1000));
      localStorage.setItem('jarvisTestSetting', 'gardé');
      const r = await JARVIS_SAVES.exportToJarvis('manual');
      // « Autre PC » : tout est effacé dans le navigateur…
      await new Promise(res => { const d = indexedDB.deleteDatabase('/data/saves'); d.onsuccess = d.onerror = d.onblocked = res; });
      localStorage.removeItem('jarvisTestSetting');
      await JARVIS_SAVES.importFromJarvis();
      const back = await get('/data/saves', 'FILE_DATA', '/data/saves/pokemon.dsv');
      return { size: r && r.size, back: back && Array.from(back.contents), isU8: back && back.contents instanceof Uint8Array, mode: back && back.mode, ls: localStorage.getItem('jarvisTestSetting') };
    });
    const savesFile = (() => { try { return fs.readFileSync(path.join(APP_DIR, 'saves', 'jarvis-saves.json'), 'utf8'); } catch (e) { return ''; } })();
    ok(sync.size > 0 && /pokemon\.dsv/.test(savesFile) && !/EmulatorJS-core/.test(savesFile), 'sauvegardes des jeux JARVIS copiées dans le dossier JARVIS (saves\\), sans les cœurs d’émulation', JSON.stringify(sync));
    ok(JSON.stringify(sync.back) === '[1,2,3,250]' && sync.isU8 && sync.mode === 33206 && sync.ls === 'gardé', 'sur un autre PC : sauvegarde de jeu et réglages restaurés à l’identique depuis le SSD', JSON.stringify(sync));
    { // V121 — copie de secours dans le dossier de jeux permanent ; dossier Kartouch sans sauvegardes → la copie est rendue.
      const bkDir = path.join(APP_DIR, 'games', '.kartouch', 'sauvegardes');
      const copies = fs.existsSync(bkDir) ? fs.readdirSync(bkDir).filter(f => /^kartouch-saves-.*\.json$/.test(f)) : [];
      const sf = path.join(APP_DIR, 'saves', 'jarvis-saves.json'), keep = fs.readFileSync(sf); fs.rmSync(sf);
      const fb = await page.evaluate(async () => { const i = await bridgeGet('/saves/info'); const r = await fetch(BRIDGE_URL + '/saves', { headers: { 'X-Jarvis-Token': window.JARVIS_BRIDGE_TOKEN } }).then(r => r.text()).catch(e => e.message); return { i, has: /pokemon\.dsv/.test(r) }; });
      fs.writeFileSync(sf, keep);
      ok(copies.length === 1 && fb.i.exists && /^kartouch-saves-/.test(fb.i.fromBackup || '') && fb.has, 'sauvegardes : copie de secours dans le dossier de jeux, rendue si le dossier Kartouch n’en a plus (nouvelle version ailleurs) (V121)', JSON.stringify({ copies, fb }));
    }
    // Liste des jeux PS2 jouables (base de PCSX2) et note de compatibilité de TON jeu.
    const cl = await page.evaluate(async () => { const r = await bridgeGet('/compat/ps2'); return { n: r.games.length, src: r.source, sotc: r.games.find(g => g[0] === 'SLUS-21231') }; });
    ok(cl.n === 4 && cl.src === 'PCSX2 installé' && cl.sotc[1] === 'Shadow of the Colossus' && cl.sotc[3] === 5, 'liste PS2 : base de compatibilité de PCSX2 lue (nom, région, note)', JSON.stringify(cl));
    // Jeu PS2 sans BIOS : JARVIS demande le BIOS du joueur, l'installe, puis lance le jeu.
    for (const d of [path.join(HOME_DIR, 'Documents', 'PCSX2', 'bios'), path.join(APP_DIR, 'engines', 'pcsx2', 'bios')]) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f));
    // V70 : par défaut, sans BIOS → Play! (BIOS intégré), installé tout seul puis lancé en plein écran.
    await page.setInputFiles('#rom', path.join(ROMS, 'ps2.iso'));
    let viaPlay = '';
    for (let i = 0; i < 60; i++) { await page.waitForTimeout(300); viaPlay = await msg(); if (/lancé dans/.test(viaPlay) || /❌|BIOS de ta PS2/.test(viaPlay)) break; }
    const playArgs = (() => { try { return fs.readFileSync(path.join(APP_DIR, 'engines', 'play', 'args.txt'), 'utf8'); } catch (e) { return ''; } })();
    ok(/lancé dans <?b?>?Play!/.test(viaPlay) && /sans BIOS/.test(viaPlay) && !/CHOISIR LE BIOS/.test(viaPlay), 'jeu PS2 sans BIOS : Play! s’installe tout seul et lance le jeu (aucun BIOS demandé)', viaPlay.slice(0, 200));
    ok(/--fullscreen --disc .*ps2\.iso/.test(playArgs), 'Play! lancé avec les options officielles (--fullscreen --disc jeu)', playArgs);
    { // V95 — Play! figé au démarrage (ex. Gran Turismo 4) : fermé par Kartouch, puis explication + import du BIOS
      let hang = '';
      for (let i = 0; i < 50; i++) { await page.waitForTimeout(300); hang = await msg(); if (/ne marche pas encore sans BIOS/.test(hang)) break; }
      ok(/ne marche pas encore sans BIOS/.test(hang) && /Kartouch l’a fermé/.test(hang) && !!(await page.$('#msg button[onclick*="jarvisImportPs2BiosAfterHang"]')) && /ne fournit aucun BIOS/.test(hang), 'Play! qui ne répond plus : fermé tout seul, le joueur sait quoi faire (V95)', hang.slice(0, 200));
      ok(/Play! \(PS2 sans BIOS\) ne répond plus depuis 2 s : fermé par Kartouch/.test(_o()), 'bridge : Play! figé fermé et noté dans le journal (V95)');
    }
    // Option décochée : JARVIS demande le BIOS du joueur pour PCSX2, comme avant.
    await page.evaluate(() => localStorage.setItem('jarvisPs2Play', '0'));
    await page.setInputFiles('#rom', path.join(ROMS, 'ps2.iso'));
    await page.waitForSelector('#msg button[onclick*="jarvisImportBiosAndPlay"]', { timeout: 8000 }).catch(() => {});
    const askBios = await msg();
    ok(/BIOS de ta PS2/.test(askBios) && /protégé/.test(askBios), 'jeu PS2 sans BIOS : JARVIS demande le BIOS du joueur (sans en télécharger)', askBios.slice(0, 160));
    const biosFile = path.join(TMP, 'SCPH-70004.bin'); const bb = Buffer.alloc(4 * 1024 * 1024); bb.write('RESET', 0x2700, 'latin1'); bb.write('ROMDIR', 0x2710, 'latin1'); fs.writeFileSync(biosFile, bb);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('#msg button[onclick*="jarvisImportBiosAndPlay"]')]).catch(() => [null]);
    if (chooser) await chooser.setFiles(biosFile);
    let afterBios = '';
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); afterBios = await msg(); if (/lancé dans/.test(afterBios) || /❌/.test(afterBios)) break; }
    ok(fs.existsSync(path.join(APP_DIR, 'engines', 'pcsx2', 'bios', 'SCPH-70004.bin')) && /lancé dans <?b?>?PCSX2|lancé dans PCSX2/.test(afterBios), 'BIOS choisi en un clic : installé, PCSX2 réglé, jeu lancé', afterBios.slice(0, 160));
    ok(/Compatibilité PCSX2 \(SLUS-21231\) : Jouable/.test(afterBios), 'jeu PS2 lancé : JARVIS affiche sa compatibilité réelle (Jouable)', afterBios);
    await page.evaluate(() => localStorage.removeItem('jarvisPs2Play'));
    // Le BIOS est maintenant là : même avec Play! activé, un jeu PS2 repasse sur PCSX2 (plus compatible).
    const back = await page.evaluate(async () => { const g = { name: 'ps2.iso', system: 'PlayStation 2', size: 1, native: { engine: 'play', path: 'x/ps2.iso' } }; const id = await adaptPs2({ engine: g.native.engine, system: g.system }); return id.engine; });
    ok(back === 'pcsx2', 'BIOS importé : les jeux PS2 lancés avant avec Play! passent sur PCSX2', back);
    await page.evaluate(() => openPlayable()); await page.waitForTimeout(800);
    const pl = await page.evaluate(() => ({ sum: document.getElementById('playableSummary').innerText, list: document.getElementById('playableList').innerText }));
    ok(/2 versions de jeux jouables ou parfaites sur 3 testées/.test(pl.sum) && /TES JEUX PS2/.test(pl.list) && /ps2\.iso\s+SLUS-21231\s+Jouable/.test(pl.list) && /Shadow of the Colossus/.test(pl.list) && !/Jeu Cassé/.test(pl.list), 'fenêtre « Jeux jouables » : résumé, tes jeux PS2 avec leur état, filtre « jouables »', JSON.stringify(pl).slice(0, 300));
    await page.fill('#playableSearch', 'cassé'); await page.selectOption('#playableFilter', 'all'); await page.waitForTimeout(200);
    ok(/Jeu Cassé[\s\S]*Intro/.test(await page.evaluate(() => document.getElementById('playableList').innerText)), 'recherche et filtre « tous » : jeu à problème trouvé, avec son état');
    await page.evaluate(() => document.getElementById('playableModal').classList.remove('open'));
    if (canInstall) {
      // Jeu Xbox sans xemu sur le PC : JARVIS l'installe tout seul (faux site officiel), puis lance le jeu.
      await page.setInputFiles('#rom', path.join(ROMS, 'HaloCE.iso'));
      let seenInstall = false, m2 = '';
      for (let i = 0; i < 40; i++) { await page.waitForTimeout(300); m2 = await msg(); if (/installe tout seul/.test(m2)) seenInstall = true; if (/lancé dans/.test(m2) || /❌/.test(m2)) break; }
      ok(seenInstall, 'jeu Xbox sans émulateur : « JARVIS l’installe tout seul » affiché avec la progression');
      ok(/lancé dans <?b?>?xemu|lancé dans xemu/.test(m2) && fs.existsSync(path.join(APP_DIR, 'engines', 'xemu', 'xemu-win', 'xemu.exe')), 'xemu installé automatiquement puis jeu lancé, sans rien télécharger soi-même', m2.slice(0, 200));
      // Jeu DS sur PC : melonDS installé tout seul et lancé en plein écran (son stable), au lieu du navigateur.
      const ndsPath = path.join(TMP, 'pokemon.nds'); const nds = Buffer.alloc(0x8000); nds.write('NTRJ', 0x0C); fs.writeFileSync(ndsPath, nds);
      await page.setInputFiles('#rom', ndsPath); await page.waitForTimeout(2500);
      const inJarvis = await page.evaluate(() => window.EJS_core);
      ok(inJarvis === 'desmume2015' && !fs.existsSync(path.join(APP_DIR, 'engines', 'melonds')), 'jeu DS sur PC : reste dans JARVIS par défaut (pas de fenêtre à part)', inJarvis);
      await page.evaluate(() => localStorage.setItem('jarvisDsNative', '1')); // option « DS avec melonDS » cochée
      await page.setInputFiles('#rom', ndsPath);
      let m3 = '';
      for (let i = 0; i < 40; i++) { await page.waitForTimeout(300); m3 = await msg(); if (/lancé dans/.test(m3) || /❌/.test(m3)) break; }
      const margs = (() => { try { return fs.readFileSync(path.join(APP_DIR, 'engines', 'melonds', 'melonDS', 'args.txt'), 'utf8'); } catch (e) { return ''; } })();
      ok(/lancé dans <?b?>?melonDS|lancé dans melonDS/.test(m3) && /^-f .*pokemon\.nds/.test(margs.trim()), 'jeu DS sur PC : melonDS installé tout seul et lancé en plein écran', m3.slice(0, 160) + ' | ' + margs);
      // V78 — option décochée : un gros jeu DS (128 Mo pile, comme Pokémon HeartGold) reste dans Kartouch.
      await page.evaluate(() => localStorage.removeItem('jarvisDsNative'));
      const bigNds = path.join(TMP, 'HeartGold.nds'); { const fd = fs.openSync(bigNds, 'w'); const h = Buffer.alloc(0x200); h.write('NTRJ', 0x0C); fs.writeSync(fd, h, 0, h.length, 0); fs.ftruncateSync(fd, 128 * 1024 * 1024); fs.closeSync(fd); }
      const before = fs.readFileSync(path.join(APP_DIR, 'engines', 'melonds', 'melonDS', 'args.txt'), 'utf8');
      await page.setInputFiles('#rom', bigNds); await page.waitForTimeout(4000);
      const bigCore = await page.evaluate(() => window.EJS_core);
      const after = fs.readFileSync(path.join(APP_DIR, 'engines', 'melonds', 'melonDS', 'args.txt'), 'utf8');
      ok(bigCore === 'desmume2015' && before === after, 'jeu DS de 128 Mo (ex. Pokémon HeartGold) : joué dans Kartouch, pas envoyé à melonDS', bigCore + ' ' + (after.length - before.length));
      // Ancienne entrée « melonDS » de la bibliothèque : relancée dans Kartouch, puis convertie (temps de jeu gardé).
      const conv = await page.evaluate(async () => {
        const g = (await dbAll()).find(x => x.native?.engine === 'melonds'); if (!g) return { none: true };
        g.totalTime = 3600; await dbPut(g); const realLoader = window.loadLoader; window.loadLoader = async () => {};
        window.EJS_core = ''; const okk = await launchStoredGame(g); await new Promise(r => setTimeout(r, 2500));
        window.loadLoader = realLoader; const all = await dbAll();
        return { okk, core: window.EJS_core, oldGone: !all.some(x => x.id === g.id), fresh: all.find(x => !x.native && x.name === g.name)?.totalTime };
      });
      ok(conv.okk && conv.core === 'desmume2015' && conv.oldGone && conv.fresh >= 3600, 'bibliothèque : un jeu DS lancé avant avec melonDS se relance dans Kartouch (temps de jeu gardé)', JSON.stringify(conv));
    } else skip('installation automatique depuis l’interface', 'zip absent ou faux émulateurs impossibles sous Windows');
    // V72 — une manette pour tous les émulateurs, réglée depuis 🎮 CONTROLLER.
    await page.click('#controllerBtn'); await page.waitForTimeout(600);
    const padList = await page.$eval('#padsList', e => e.innerText);
    await page.selectOption('#padsPlayers', '2'); await page.click('#padsApply'); await page.waitForTimeout(800);
    const padInfo = await page.$eval('#padsInfo', e => e.innerText);
    const pIni = (() => { try { return fs.readFileSync(path.join(APP_DIR, 'engines', 'pcsx2', 'inis', 'PCSX2.ini'), 'utf8'); } catch (e) { return ''; } })();
    const gIni = (() => { try { return fs.readFileSync(path.join(APP_DIR, 'engines', 'dolphin', 'User', 'Config', 'GCPadNew.ini'), 'utf8'); } catch (e) { return ''; } })();
    ok(/PCSX2/.test(padList) && /Dolphin/.test(padList) && /Reconnaît ta manette tout seul/.test(padList) && /Manette réglée pour 2 joueurs/.test(padInfo) && /Pad2\]\r?\nType = DualShock2/.test(pIni) && /BIOS = SCPH-\d+\.bin/.test(pIni) && /XInput\/1\/Gamepad/.test(gIni),
      'manette : « RÉGLER MA MANETTE PARTOUT » (2 joueurs) écrit les réglages de PCSX2 et Dolphin, BIOS gardé', JSON.stringify([/PCSX2/.test(padList), /Dolphin/.test(padList), /Reconnaît ta manette tout seul/.test(padList), /Pad2\]\r?\nType = DualShock2/.test(pIni), /BIOS = SCPH-\d+\.bin/.test(pIni), /XInput\/1\/Gamepad/.test(gIni)]) + ' | ' + JSON.stringify(pIni.slice(0, 300)));
    await page.click('[data-close-feature="controllerModal"]');
    // V71 — ce qui est téléchargé arrive tout seul dans JARVIS.
    if (canInstall) {
      const dl = path.join(HOME_DIR, 'Downloads'); fs.mkdirSync(dl, { recursive: true });
      fs.copyFileSync(path.join(ROMS, 'homebrew.gba'), path.join(dl, 'Metroid.gba'));
      fs.copyFileSync(path.join(ROMS, 'Tekken6_PSP.iso'), path.join(dl, 'Tekken6.iso'));
      fs.writeFileSync(path.join(dl, 'windows11.iso'), Buffer.alloc(256 * 1024));
      fs.writeFileSync(path.join(dl, 'scph1001.bin'), Buffer.alloc(512 * 1024));
      let lib = [];
      for (let i = 0; i < 50; i++) { await page.waitForTimeout(500); lib = await page.evaluate(async () => (await dbAll()).map(g => ({ n: g.name, e: g.native?.engine || 'web', d: !!(g.data || g.hasData), p: g.native?.path }))); if (lib.some(g => g.n === 'Metroid.gba') && lib.some(g => g.n === 'Tekken6.iso')) break; }
      const toastTxt = await page.evaluate(() => document.getElementById('inboxToasts')?.innerText || '');
      ok(lib.some(g => g.n === 'Metroid.gba' && g.e === 'web' && g.d) && fs.existsSync(path.join(APP_DIR, 'games', 'Metroid', 'Metroid.gba')) && !fs.existsSync(path.join(dl, 'Metroid.gba')) && /Nouveau jeu dans ta bibliothèque/.test(toastTxt),
        'téléchargements : un jeu GBA téléchargé arrive tout seul dans la bibliothèque (rangé dans JARVIS, notification ▶ JOUER)', JSON.stringify(lib) + ' | ' + toastTxt.slice(0, 120));
      const tk = lib.find(g => g.n === 'Tekken6.iso') || {};
      ok(tk.e === 'ppsspp' && !!tk.p && fs.existsSync(path.join(APP_DIR, 'games', ...tk.p.split('/'))) && !fs.existsSync(path.join(dl, 'Tekken6.iso')), 'téléchargements : un jeu PSP (.iso) reconnu par son contenu, rangé dans JARVIS, prêt pour PPSSPP', JSON.stringify(lib) + ' | ' + JSON.stringify(fs.readdirSync(path.join(APP_DIR, 'games'))));
      ok(fs.existsSync(path.join(dl, 'windows11.iso')) && fs.existsSync(path.join(dl, 'scph1001.bin')), 'téléchargements : un .iso qui n’est pas un jeu et un BIOS .bin restent dans Téléchargements (jamais déplacés)');
      // Mise à jour : JARVIS_V999.zip téléchargé → proposé, installé, JARVIS redémarre tout seul.
      const src = path.join(TMP, 'upd', 'JARVIS_V999'); fs.mkdirSync(path.join(src, 'www', 'js'), { recursive: true });
      for (const f of ['desktop-bridge.js', 'inbox-watch.js', 'engine-installer.js', 'start-jarvis-pc.bat']) fs.copyFileSync(path.join(APP_DIR, f), path.join(src, f));
      fs.writeFileSync(path.join(src, 'www', 'js', 'config.js'), fs.readFileSync(path.join(APP_DIR, 'www', 'js', 'config.js'), 'utf8').replace(/version:\s*'[^']+'/, "version: '999'"));
      require('child_process').execFileSync('zip', ['-qr', path.join(TMP, 'JARVIS_V999.zip'), 'JARVIS_V999'], { cwd: path.dirname(src) });
      fs.copyFileSync(path.join(TMP, 'JARVIS_V999.zip'), path.join(dl, 'JARVIS_V999.zip'));
      let offer = '';
      for (let i = 0; i < 40 && !/V999/.test(offer); i++) { await page.waitForTimeout(500); offer = await page.evaluate(() => (document.getElementById('inboxToasts')?.innerText || '') + ' ' + (document.getElementById('msg')?.innerText || '')).catch(() => offer); }
      ok(/Kartouch V999/.test(offer) && /automatique|Installation/.test(offer), 'mise à jour : JARVIS_V999.zip téléchargé → installé tout seul, sans rien demander (V118)', offer.slice(0, 200));
      let ver = '';
      for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); ver = await page.evaluate(() => typeof APP_CONFIG !== 'undefined' ? APP_CONFIG.version : '').catch(() => ''); if (ver === '999') break; }
      const health = await fetch('http://127.0.0.1:17839/health').then(r => r.json()).catch(() => ({}));
      ok(ver === '999' && health.ok && fs.existsSync(path.join(APP_DIR, '_backup', 'JARVIS_V999.zip')) && fs.existsSync(path.join(APP_DIR, 'games', ...tk.p.split('/'))) && fs.existsSync(path.join(APP_DIR, '_backup', 'V' + require(path.join(ROOT, 'package.json')).version.split('.')[0], 'www', 'js', 'config.js')),
        'mise à jour : JARVIS redémarre tout seul en V999 (jeux gardés, ancienne version dans _backup)', ver + ' ' + JSON.stringify(health));
      try { require('child_process').execFileSync('fuser', ['-k', '-n', 'tcp', '17839'], { stdio: 'ignore' }); } catch (e) { }
    }
  } finally { await browser.close(); }
}

async function testBackend() {
  section('3b. Serveur de vérification des achats');
  const port = 18000 + Math.floor(Math.random() * 1000);
  const srv = spawn(process.execPath, [path.join(ROOT, 'backend', 'server.js')], { env: { ...process.env, PORT: String(port), GOOGLE_SERVICE_ACCOUNT_FILE: '' }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));
  const B = `http://127.0.0.1:${port}`;
  try {
    ok((await fetch(B + '/health')).status === 200, 'serveur démarré');
    ok((await fetch(B + '/verify', { method: 'POST', body: '{"productId":1}' })).status === 400, 'requête invalide refusée');
    const r = await fetch(B + '/verify', { method: 'POST', body: JSON.stringify({ productId: 'jarvis_premium_monthly', purchaseToken: 'x' }) });
    ok(r.status === 502, 'sans compte de service : erreur propre, jamais « actif »');
    ok(!(await fetch(B + '/verify', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).headers.get('access-control-allow-origin'), 'origine inconnue refusée (CORS)');
  } finally { srv.kill(); }
}

async function testAndroid() {
  section('4. Routage Android (plugin simulé)');
  const launched = [];
  const plugin = {
    async listEmulators() { return { engines: { dolphin: { ok: true, label: 'Dolphin' }, ppsspp: { ok: false }, pcsx2: { ok: false }, xenia: { ok: false, unsupported: true } } }; },
    async listCores() { return { cores: { ppsspp: true, pcsx_rearmed: true, mgba: true, melonds: true } }; },
    async unzip({ uri, name }) {
      if (/cassé/.test(name)) throw new Error('Archive ZIP illisible : archive vide ou illisible');
      const inner = name.replace(/\.zip$/i, '');
      return { files: [{ uri: 'content://test/' + inner, name: inner, size: fs.statSync(path.join(ROMS, inner)).size }, { uri: 'content://test/lisez-moi.txt', name: 'lisez-moi.txt', size: 5 }] };
    },
    async readBytes({ uri, offset, length }) {
      const p = path.join(ROMS, uri.replace('content://test/', '')); const fd = fs.openSync(p, 'r'); const size = fs.fstatSync(fd).size;
      const n = Math.max(0, Math.min(length, size - offset)); const b = Buffer.alloc(n); if (n) fs.readSync(fd, b, 0, n, offset); fs.closeSync(fd);
      return { size, data: b.toString('base64') };
    },
    async play(o) { launched.push('lecteur:' + o.core + ':' + o.files.length); return { ok: true }; },
    async launch(o) { launched.push('externe:' + o.engine); return { ok: true, label: o.engine }; }
  };
  const { run, ctx, log } = routingContext({ window: { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { JarvisLauncher: plugin } } } });
  const A = n => run(`makeAndroidFile(${JSON.stringify({ uri: 'content://test/' + n, name: n, size: fs.statSync(path.join(ROMS, n)).size })})`);
  const plan = async names => { ctx.__files = names.map(A); return run('planLaunch(__files)'); };
  let p = await plan(['Tekken6_PSP.iso']); ok(p && p.mode === 'embedded' && p.core === 'ppsspp', 'PSP → lecteur intégré (PPSSPP)', JSON.stringify(p && p.mode));
  p = await plan(['gc.iso']); ok(p && p.mode === 'native' && p.id.engine === 'dolphin', 'GameCube → app Dolphin');
  p = await plan(['Crash.cue', 'Crash (Track 1).bin']); ok(p && p.mode === 'embedded' && p.core === 'pcsx_rearmed' && p.files.length === 2, 'PS1 .cue + .bin → lecteur intégré avec ses pistes');
  p = await plan(['Crash.cue']); ok(p === null && /Crash \(Track 1\)\.bin/.test(log.msg), 'PS1 .cue seul → pistes manquantes signalées');
  p = await plan(['homebrew.gba']); ok(p && p.mode === 'embedded' && p.core === 'mgba', 'GBA → lecteur intégré (mGBA)');
  { const nds = Buffer.alloc(0x8000); nds.write('NTRJ', 0x0C); fs.writeFileSync(path.join(ROMS, 'homebrew.nds'), nds); }
  p = await plan(['homebrew.nds']); ok(p && p.mode === 'embedded' && p.core === 'melonds', 'DS → lecteur intégré (melonDS) sur Android', JSON.stringify(p && { mode: p.mode, core: p.core }));
  p = await plan(['ps2.iso']); ok(p === null && /PlayStation 2/.test(log.msg), 'PS2 sans cœur ni app → proposition du Play Store');
  p = await plan(['Halo3.iso']); ok(p === null && /PC/.test(log.msg), 'Xbox 360 → « version PC uniquement »');
  { // V93 — nouvelles consoles sur Android
    for (const [n, size] of [['sonic.md', 512 * 1024], ['alex.sms', 128 * 1024], ['bonk.pce', 256 * 1024], ['pitfall.a26', 4096], ['wario.vb', 1024 * 1024]]) fs.writeFileSync(path.join(ROMS, n), Buffer.alloc(size, 1));
    const realCores = plugin.listCores;
    plugin.listCores = async () => ({ cores: { clownmdemu: true, gearsystem: true, mednafen_pce_fast: true, stella2014: true, mednafen_vb: true, mgba: true } });
    await run('refreshBridge(true)');
    p = await plan(['sonic.md']); ok(p && p.mode === 'embedded' && p.core === 'clownmdemu', 'Android : Mega Drive → lecteur intégré (ClownMDEmu) (V93)', JSON.stringify(p && { mode: p.mode, core: p.core }) + ' ' + log.msg);
    p = await plan(['alex.sms']); ok(p && p.mode === 'embedded' && p.core === 'gearsystem', 'Android : Master System → lecteur intégré (Gearsystem)');
    p = await plan(['bonk.pce']); ok(p && p.mode === 'embedded' && p.core === 'mednafen_pce_fast', 'Android : PC Engine → lecteur intégré');
    p = await plan(['pitfall.a26']); ok(p && p.mode === 'embedded' && p.core === 'stella2014', 'Android : Atari 2600 → lecteur intégré');
    p = await plan(['wario.vb']); ok(p && p.mode === 'embedded' && p.core === 'mednafen_vb', 'Android : Virtual Boy → lecteur intégré');
    plugin.listCores = async () => ({ cores: { mgba: true } });
    await run('refreshBridge(true)');
    p = await plan(['sonic.md']); ok(p === null && /pas inclus dans cette version/.test(log.msg), 'Android : Mega Drive sans son émulateur dans l’APK → « mets l’appli à jour »', log.msg);
    p = await plan(['bonk.pce']); ok(p && p.mode === 'web', 'Android : PC Engine sans cœur intégré → émulateur du navigateur (secours)');
    plugin.listCores = realCores; await run('refreshBridge(true)');
  }
  // V80 — jeu en .zip : décompressé par le téléphone, puis lecteur intégré (plus d'« Erreur ZIP » sans Internet)
  const Z = n => run(`makeAndroidFile(${JSON.stringify({ uri: 'content://test/' + n, name: n, size: 1234 })})`);
  ctx.__files = [Z('homebrew.gba.zip')]; p = await run('planLaunch(__files)');
  ok(p && p.mode === 'embedded' && p.core === 'mgba' && p.main.name === 'homebrew.gba', 'Android : GBA en .zip → décompressé puis lecteur intégré (mGBA)', JSON.stringify(p && { mode: p.mode, core: p.core }) + ' ' + log.msg);
  ctx.__files = [Z('gc.iso.zip')]; p = await run('planLaunch(__files)');
  ok(p === null && /Décompresse d’abord/.test(log.msg), 'Android : zip pour une app externe (GameCube) → conseil de décompresser');
  ctx.__files = [Z('cassé.zip')]; p = await run('planLaunch(__files)');
  ok(p === null && /Erreur ZIP/.test(log.status || '') && /illisible/.test(log.msg), 'Android : zip abîmé → message clair', JSON.stringify(log));
  { const real = plugin.unzip; plugin.unzip = async () => { throw Object.assign(new Error('"JarvisLauncher.unzip()" is not implemented on android'), { code: 'UNIMPLEMENTED' }); };
    ctx.__files = [Z('homebrew.gba.zip')]; p = await run('planLaunch(__files)'); plugin.unzip = real;
    ok(p && p.mode === 'web', 'Android : ancien APK sans décompression → chemin de secours (pas d’« Erreur ZIP »)', JSON.stringify(p && p.mode) + ' ' + log.msg); }
  { // V82 — taille inconnue (0) donnée par le téléphone : le fichier est quand même lu en entier
    fs.writeFileSync(path.join(ROMS, 'grand.bin'), Buffer.alloc(9 * 1024 * 1024 + 123, 7));
    ctx.__f = run(`makeAndroidFile(${JSON.stringify({ uri: 'content://test/grand.bin', name: 'grand.bin', size: 0 })})`);
    const f = await run('androidToBrowserFile(__f)');
    ok(f && f.size === 9 * 1024 * 1024 + 123, 'Android : fichier de taille inconnue lu en entier (plus de zip « corrompu »)', String(f && f.size));
    fs.unlinkSync(path.join(ROMS, 'grand.bin')); }
  ok(run(`crashSummary(${JSON.stringify('Sat Nov 21 — Android 14 — Xiaomi 23\njava.lang.RuntimeException: Unable to start activity\n\tat a.b(c)\nCaused by: java.lang.UnsatisfiedLinkError: libmgba introuvable\n\tat x.y(z)')})`) === 'java.lang.UnsatisfiedLinkError: libmgba introuvable',
    'Android : rapport de plantage résumé à sa vraie cause (V83)');
  ctx.__files = ['Tekken6_PSP.iso'].map(A); const r = await run('planLaunch(__files).then(runEmbeddedPlan)');
  ok(r && r.androidFile && launched.includes('lecteur:ppsspp:1'), 'lancement + fiche bibliothèque pour la relance');
}

async function testBrowser() {
  section('5. Navigateur réel');
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { return skip('Playwright', 'lance « npm install » puis « npx playwright install chromium »'); }
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return skip('Chromium', 'lance « npx playwright install chromium »'); }
  try {
    const page = await browser.newPage(); await page.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); if (!localStorage.getItem('kartouchSimple')) localStorage.setItem('kartouchSimple', '0'); if (!localStorage.getItem('kartouchLang')) localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} }); 
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/'));
    await page.waitForTimeout(800);
    ok(errors.length === 0, 'interface chargée sans erreur JavaScript', errors.join(' | '));
    await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
    ok(await page.evaluate(() => loadJSZip().then(z => typeof z?.loadAsync === 'function', () => false)), 'support ZIP inclus dans Kartouch : marche sans Internet (V81)');
    { const m = await page.evaluate(async () => { await unwrapRomArchive(new File([new Uint8Array(64)], 'jeu.zip')); return document.getElementById('msg').textContent; });
      ok(/n'est pas un \.zip valide/.test(m) && !/central directory/.test(m), 'zip abîmé : explication en français (V82)', m.slice(0, 200)); }
    { const t = await page.evaluate(async () => { openCompat(); await new Promise(r => setTimeout(r, 300)); const x = document.getElementById('compatBody').innerText; document.getElementById('compatModal').classList.remove('open'); return x; });
      ok(/Sur PC/.test(t) && /Sur téléphone/.test(t) && /ARMSX2\), ce BIOS est obligatoire/.test(t) && !/Cet appareil/.test(t), 'consoles : tableau PC / téléphone, sans colonne « Cet appareil » sur PC (V92)', t.slice(0, 120)); }
    { // V93 — nouvelles consoles dans le navigateur
      const r = await page.evaluate(async () => {
        const out = {};
        for (const [n, want] of [['bonk.pce', 'mednafen_pce'], ['pitfall.a26', 'stella2014'], ['a.a78', 'prosystem'], ['k.ngc', 'mednafen_ngp'], ['g.wsc', 'mednafen_wswan'], ['w.vb', 'beetle_vb'], ['d.adf', 'puae'], ['c.d64', 'vice_x64sc']]) {
          const id = await identifyGame(fileReader(new File([new Uint8Array(4096)], n)));
          out[n] = id && id.web === want;
        }
        // Saturn : en-tête « SEGA SEGASATURN » (image .iso 2048 et .bin brut 2352)
        const iso = new Uint8Array(40000); iso.set(new TextEncoder().encode('SEGA SEGASATURN '), 0);
        const raw = new Uint8Array(40000); raw.set(new TextEncoder().encode('SEGA SEGASATURN '), 16);
        out.satIso = (await identifyGame(fileReader(new File([iso], 'nights.iso'))))?.system === 'Sega Saturn';
        out.satBin = (await sniffDisc(fileReader(new File([raw], 'nights.bin'))))?.web === 'yabause';
        // Mega Drive / Master System : émulateur PC dédié
        out.md = (await identifyGame(fileReader(new File([new Uint8Array(512)], 'sonic.md'))))?.engine === 'clownmdemu';
        out.sms = (await identifyGame(fileReader(new File([new Uint8Array(512)], 'alex.sms'))))?.engine === 'gearsystem';
        // DOS : zip avec un .exe → DOSBox Pure, zip lancé tel quel
        const JSZip = await loadJSZip(); const z = new JSZip(); z.file('KEEN/KEEN.EXE', 'MZ'); z.file('KEEN/README.TXT', 'x');
        const blob = await z.generateAsync({ type: 'blob' });
        const prep = await unwrapRomArchive(new File([blob], 'keen.zip'));
        out.dos = !!(prep && prep.dos && prep.file.name === 'keen.zip');
        out.accept = ['.pce', '.a26', '.md', '.sms', '.gg', '.adf', '.d64', '.dosz'].every(x => document.getElementById('rom').accept.split(',').includes(x));
        out.home = /Mega Drive/.test(document.getElementById('supportedSystems').textContent) && /Amiga/.test(document.getElementById('supportedSystems').textContent);
        return out;
      });
      ok(Object.entries(r).every(([, v]) => v), 'nouvelles consoles : PC Engine, Atari, NGP, WonderSwan, Virtual Boy, Amiga, C64, Saturn, DOS, Mega Drive, Master System (V93)', JSON.stringify(r));
    }
    { // V84 — jaquettes et mur de jaquettes en fond
      const r = await page.evaluate(async () => {
        const mk = col => { const c = document.createElement('canvas'); c.width = 200; c.height = 260; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 200, 260); x.fillStyle = '#fff'; x.fillRect(20, 20, 80, 40); return c; };
        const out = {};
        await dbPut({ id: 'cov:a', name: 'A.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: Date.now(), addedAt: 1, totalTime: 0 });
        await dbPut({ id: 'cov:b', name: 'B.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: 0, addedAt: 1, totalTime: 0 });
        libraryGames = await dbAll(); renderLibrary();
        out.noWall = !document.getElementById('coverWall');
        const manual = await jarvisCoverDataUrl(mk('#c33'));
        await jarvisSaveCover('cov:a', manual, false);
        out.wall = document.querySelectorAll('#coverWall img').length > 0 && document.body.classList.contains('has-cover-wall');
        out.card = !!document.querySelector('#homeRecent .home-game.has-cover');
        out.size = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.width + 'x' + i.height); i.src = manual; });
        await jarvisSaveCover('cov:a', await jarvisCoverDataUrl(mk('#33c')), true);
        out.keepManual = (await dbGet('cov:a')).cover === manual;
        await jarvisSaveCover('cov:b', await jarvisCoverDataUrl(mk('#3c3')), true);
        out.neverPlayedNotInWall = !libraryGames.filter(g => g.id === 'cov:b' && g.lastPlayed).length && document.querySelectorAll('#coverWall img[src="' + (await dbGet('cov:b')).cover + '"]').length === 0;
        const t = document.getElementById('coverWallToggle'); t.checked = false; t.onchange();
        out.off = !document.getElementById('coverWall') && !document.body.classList.contains('has-cover-wall');
        t.checked = true; t.onchange(); out.on = !!document.getElementById('coverWall');
        for (const id of ['cov:a', 'cov:b']) await dbDelete(id); libraryGames = await dbAll(); renderLibrary();
        return out;
      });
      ok(r.noWall && r.wall && r.card && r.size === '320x427', 'jaquettes : fond « jeux récents » + jaquette sur la carte (V84)', JSON.stringify(r));
      ok(r.keepManual, 'jaquettes : une image choisie n’est jamais remplacée par une capture automatique');
      ok(r.neverPlayedNotInWall, 'jaquettes : seuls les jeux déjà joués apparaissent au fond');
      ok(r.off && r.on, 'jaquettes : le fond se désactive et se réactive dans les réglages');
    }
    { // V97 — plus de capture de jaquette en pleine partie (blocage possible au 1er escalier) : seulement en quittant
      const r = await page.evaluate(async () => {
        const saved = { emu: window.EJS_emulator, id: currentGameId, started: emulatorStarted }, realNow = Date.now;
        let shots = 0;
        await dbPut({ id: 'cov:c', name: 'C.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: Date.now(), addedAt: 1, totalTime: 0 });
        try {
          window.EJS_emulator = { gameManager: { screenshot: () => { shots++; return null; } } };
          currentGameId = 'cov:c'; emulatorStarted = true;
          jarvisAutoCover();
          await new Promise(ok => setTimeout(ok, 300));
          await jarvisCaptureAutoCover();
          const early = shots;
          Date.now = () => realNow() + 21000;
          await jarvisCaptureAutoCover();
          return { early, after: shots };
        } finally {
          Date.now = realNow; window.EJS_emulator = saved.emu; currentGameId = saved.id; emulatorStarted = saved.started;
          await dbDelete('cov:c'); libraryGames = await dbAll();
        }
      });
      ok(r.early === 0 && r.after === 1, 'jaquettes : capture seulement en quittant le jeu (après 20 s), jamais pendant que le joueur joue (V97)', JSON.stringify(r));
      const rs = await page.evaluate(async () => {
        let n = 0; const h = () => n++; window.addEventListener('resize', h);
        const g = document.getElementById('game'), old = g.style.width; g.style.width = '400px';
        await new Promise(ok => setTimeout(ok, 400)); g.style.width = old; await new Promise(ok => setTimeout(ok, 400));
        window.removeEventListener('resize', h); return n;
      });
      ok(rs >= 1, 'écran de jeu : EmulatorJS prévenu quand la zone de jeu change de taille (image plus coupée ni trop grande) (V97)', String(rs));
    }
    { // V98 — Recommencer du début : sauvegarde mise de côté (récupérable), rien d'autre touché
      const r = await page.evaluate(async () => {
        const open = (name, store, opts) => new Promise((ok, ko) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore(store, opts); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
        const put = async (name, store, opts, key, val) => { const db = await open(name, store, opts); await new Promise(ok => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = ok; }); db.close(); };
        const get = async (name, store, key) => { const db = await new Promise(ok => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); }); const v = await new Promise(ok => { const g = db.transaction(store).objectStore(store).get(key); g.onsuccess = () => ok(g.result); }); db.close(); return v; };
        await put('/data/saves', 'FILE_DATA', undefined, '/data/saves/Reset Test.srm', { timestamp: new Date(), mode: 33206, contents: new Uint8Array([1, 2, 3]) });
        await put('/data/saves', 'FILE_DATA', undefined, '/data/saves/Autre Jeu.srm', { timestamp: new Date(), mode: 33206, contents: new Uint8Array([9]) });
        await put('EmulatorJS-states', 'states', undefined, 'Reset Test.slot9.state', new Uint8Array([7]));
        await put('EmulatorJS-states', 'states', undefined, 'Reset Test.slot1.state', new Uint8Array([8]));
        await dbPut({ id: 'rst:a', name: 'Reset Test.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: Date.now(), addedAt: 1, totalTime: 0, resumeAt: Date.now() });
        libraryGames = await dbAll(); renderLibrary();
        const out = { button: !!document.querySelector('#libraryList [data-fresh="rst:a"]') };
        out.moved = await jarvisBackupAndClearSaves(await dbGet('rst:a'));
        out.srmGone = !(await get('/data/saves', 'FILE_DATA', '/data/saves/Reset Test.srm'));
        out.resumeGone = !(await get('EmulatorJS-states', 'states', 'Reset Test.slot9.state'));
        out.otherKept = !!(await get('/data/saves', 'FILE_DATA', '/data/saves/Autre Jeu.srm'));
        out.slotKept = !!(await get('EmulatorJS-states', 'states', 'Reset Test.slot1.state'));
        const g = await dbGet('rst:a'); out.backup = (g.saveBackups || []).length === 1 && !g.resumeAt;
        renderLibrary(); out.restoreBtn = !!document.querySelector('#libraryList [data-restore="rst:a"]');
        await put('/data/saves', 'FILE_DATA', undefined, '/data/saves/Reset Test.srm', { timestamp: new Date(), mode: 33206, contents: new Uint8Array([5]) });
        await jarvisRestoreSaveBackup(await dbGet('rst:a'));
        const back = await get('/data/saves', 'FILE_DATA', '/data/saves/Reset Test.srm');
        out.restored = !!back && back.contents.length === 3 && back.contents[0] === 1 && !!(await get('EmulatorJS-states', 'states', 'Reset Test.slot9.state')) && !(await dbGet('rst:a')).saveBackups.length;
        await dbPut({ id: 'rst:n', name: 'GT4.iso', system: 'PlayStation 2', ext: 'iso', size: 1, native: { engine: 'pcsx2', path: 'x' }, lastPlayed: Date.now(), addedAt: 1, totalTime: 0 });
        await jarvisFreshStart('rst:n'); out.nativeExplained = /Nouvelle partie/.test(document.getElementById('msg').textContent);
        for (const id of ['rst:a', 'rst:n']) await dbDelete(id); libraryGames = await dbAll(); renderLibrary();
        for (const n of ['/data/saves', 'EmulatorJS-states']) await new Promise(ok => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = ok; });
        return out;
      });
      ok(r.button && r.moved === 2 && r.srmGone && r.resumeGone && r.backup, 'recommencer du début : sauvegarde du jeu et point de reprise mis de côté (V98)', JSON.stringify(r));
      ok(r.otherKept && r.slotKept, 'recommencer du début : les autres jeux et les états faits à la main ne sont pas touchés', JSON.stringify(r));
      ok(r.restoreBtn && r.restored, 'recommencer du début : l’ancienne partie se récupère avec ↩', JSON.stringify(r));
      ok(r.nativeExplained, 'recommencer du début : pour un émulateur PC, Kartouch explique « Nouvelle partie » dans le jeu', JSON.stringify(r));
    }
    { // V101 — codes de triche Rouge Feu : seulement pour la version américaine, et jamais restés cochés
      const r = await page.evaluate(async () => {
        const rom = code => { const u = new Uint8Array(0x200); for (let i = 0; i < 4; i++) u[0xAC + i] = code.charCodeAt(i); return new Blob([u]); };
        const out = { fr: await gbaGameCode(rom('BPRF')), us: await gbaGameCode(rom('BPRE')) };
        
        out.usCheats = cheatsForGame('Pokemon Fire Red.gba', out.us).length;
        const fr = cheatsForGame('Pokemon Rouge Feu.gba', 'BPRF'); out.frOk = fr.length >= 50 && !fr.some(c => /D8BAE4D9/.test(c.code)) && !fr.some(c => /mur|combat|argent/i.test(c.name)) && fr.filter(c => /PC|badges/.test(c.name)).every(c => c.code.startsWith('6C8DAA2C 2D74C262')) && fr.find(c => /Mew$/.test(c.name)).code === '0D968D0A B682640D';
        out.offBtn = !!document.getElementById('cheatsOff');
        out.otherNote = (cheatsForGame('Pokemon Rouge Feu.gba', 'BPRD').length === 0) && /ni la française ni l’américaine/.test(window.__jarvisCheatNote);
        localStorage.setItem('ejs-test-settings', JSON.stringify({ volume: 1, cheats: [{ desc: 'Walk Through Walls', checked: true, code: '509197D3 542975F4' }, { desc: 'x', checked: false, code: '1' }] }));
        out.cleared = clearSavedEjsCheats();
        out.after = JSON.parse(localStorage.getItem('ejs-test-settings')).cheats.every(c => !c.checked);
        localStorage.removeItem('ejs-test-settings');
        return out;
      });
      ok(r.fr === 'BPRF' && r.us === 'BPRE' && r.usCheats > 10, 'triche : la version du jeu est lue dans la ROM (V101)', JSON.stringify(r));
      ok(r.frOk && r.otherNote && r.offBtn, 'triche : codes version française pour Rouge Feu FR (format GameShark, données de sauvegarde bloquées en place (V109), sans Master/murs/combats/argent), rien pour les autres versions (V107)', JSON.stringify(r));
      ok(r.cleared === 1 && r.after, 'triche : un code resté coché dans EmulatorJS est décoché au lancement (V101)', JSON.stringify(r));
    }
    { // V111 — rembobiner / avance rapide
      const r = await page.evaluate(async () => {
        const S = window.JARVIS_SPEED, out = {};
        out.btns = !!document.getElementById('rewindBtn') && !!document.getElementById('ffBtn') && document.getElementById('ffBtn').disabled;
        out.opts = window.jarvisSpeedOptions('mgba').rewindEnabled === 'enabled' && !('rewindEnabled' in window.jarvisSpeedOptions('mupen64plus_next'));
        const sent = []; const prevEmu = window.EJS_emulator, prevCore = window.EJS_core;
        window.EJS_core = 'mgba'; window.EJS_emulator = { gameManager: { simulateInput: (p, i, v) => sent.push([p, i, v]) } };
        await new Promise(res => setTimeout(res, 650));
        out.enabled = !document.getElementById('ffBtn').disabled && !document.getElementById('rewindBtn').disabled;
        sent.length = 0;
        S.setFast(true); S.setRewind(true); S.setRewind(false); S.setFast(false);
        out.sent = JSON.stringify(sent);
        // V112 : si le cœur expose toggleFastForward, la vitesse est commandée en absolu (plus d'inversion).
        const ff = []; window.EJS_emulator.gameManager.functions = { toggleFastForward: v => ff.push(v) };
        S.setFast(true); S.setFast(true); S.setFast(false); out.ffAbs = JSON.stringify(ff);
        delete window.EJS_emulator.gameManager.functions;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); out.tab = S.state().ffOn; S.setFast(false);
        window.EJS_core = 'mupen64plus_next'; sent.length = 0; S.setRewind(true); out.n64NoRewind = sent.length === 0;
        window.EJS_emulator = prevEmu; window.EJS_core = prevCore;
        await new Promise(res => setTimeout(res, 650));
        out.disabledAfter = document.getElementById('ffBtn').disabled;
        return out;
      });
      ok(r.btns && r.opts, 'vitesse : boutons ⏪/⏩ présents, rembobinage activé seulement sur les consoles légères (V111)', JSON.stringify(r));
      ok(r.enabled && r.sent === '[[0,27,1],[0,28,1],[0,28,0],[0,27,0]]' && r.tab && r.n64NoRewind && r.disabledAfter && r.ffAbs === '[1,0]', 'vitesse : vraies commandes EmulatorJS, avance rapide en marche/arrêt sans inversion (V112), Tab, rien sur N64 (V111)', JSON.stringify(r));
    }
    { // V113 — filtres rétro et jeux 3D en HD
      const r = await page.evaluate(async () => {
        const out = {}, V = window.JARVIS_VISUALS;
        out.ui = !!document.getElementById('retroFilter') && !!document.getElementById('hdLevel');
        V.set({ filter: 'crt', hd: 2 });
        out.opts = JSON.stringify(window.jarvisVisualsOptions('mupen64plus_next'));
        const calls = []; const prev = window.EJS_emulator;
        window.EJS_emulator = { changeSettingOption: (k, v) => calls.push(k + '=' + v), enableShader: n => calls.push('enable:' + n),
          gameManager: { getCoreOptions: () => 'mupen64plus-43screensize; Résolution|640x480|960x720|1280x960\nmupen64plus-aspect; Format|4:3|16:9\nautre; X|a' } };
        window.jarvisVisualsOnStart(); out.calls = calls.join(' ');
        window.EJS_emulator.gameManager.getCoreOptions = () => 'x; y|1'; calls.length = 0;
        window.jarvisVisualsOnStart(); out.noHd = !calls.some(c => /43screensize|ppsspp|swanstation/.test(c));
        V.set({ filter: 'none', hd: 1 }); out.reset = window.jarvisVisualsOptions('ppsspp').shader === 'disabled' && !('ppsspp_internal_resolution' in window.jarvisVisualsOptions('ppsspp'));
        out.native = window.jarvisNativeHd() === 1;
        window.EJS_emulator = prev;
        return out;
      });
      ok(r.ui && r.opts === '{"shader":"crt-easymode.glslp","mupen64plus-43screensize":"960x720"}' && r.reset && r.native, 'graphismes : filtre rétro + niveau HD transmis au lancement (V113)', JSON.stringify(r));
      ok(r.calls === 'shader=crt-easymode.glslp enable:crt-easymode.glslp mupen64plus-43screensize=960x720' && r.noHd, 'graphismes : au démarrage, seuls les réglages annoncés par le cœur sont changés (V113)', JSON.stringify(r));
    }
    { // V114 — accueil simple + langues
      const r = await page.evaluate(async () => {
        const out = {}, S = window.KARTOUCH_SIMPLE;
        out.allLangs = Object.values(KT.STRINGS).every(e => ['fr', 'en', 'es', 'de', 'it', 'pt'].every(l => typeof e[l] === 'string' && e[l].length));
        await dbPut({ id: 'sh:1', name: 'Pokemon Rouge Feu.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, data: new Uint8Array([1]).buffer, lastPlayed: Date.now(), addedAt: 1, totalTime: 3600, favorite: true });
        await dbPut({ id: 'sh:2', name: 'Mario Kart 64.z64', system: 'Nintendo 64', ext: 'z64', size: 1, data: new Uint8Array([1]).buffer, lastPlayed: 0, addedAt: 2, totalTime: 0 });
        libraryGames = await dbAll(); renderLibrary();
        S.setSimple(true);
        const home = document.getElementById('simpleHome');
        out.simple = document.body.classList.contains('simple-ui') && getComputedStyle(home).display !== 'none' && getComputedStyle(document.querySelector('main>.panel')).display === 'none';
        out.add = document.getElementById('shAdd')?.textContent;
        out.cont = /Pokemon Rouge Feu/.test(home.querySelector('.sh-continue')?.textContent || '') && home.querySelectorAll('.sh-card').length === 2;
        out.chips = [...home.querySelectorAll('[data-sh-filter]')].map(b => b.textContent).join(',');
        home.querySelector('[data-sh-filter="N64"]')?.click(); out.filtered = document.querySelectorAll('#simpleHome .sh-card').length === 1;
        const n = document.getElementById('shNote'); n.value = 'aller à Céladopole'; n.dispatchEvent(new Event('input')); S.render(); out.note = document.getElementById('shNote').value === 'aller à Céladopole';
        KT.setLang('en'); out.en = document.getElementById('shAdd').textContent === '＋ Add a game' && document.getElementById('simpleSettingsBtn').textContent === '⚙ Settings';
        S.openSettings(); out.settings = !!document.getElementById('ssLang') && document.getElementById('simpleSettings').classList.contains('open');
        document.getElementById('ssClose').click();
        KT.setLang('fr'); out.fr = document.getElementById('shAdd').textContent === '＋ Ajouter un jeu';
        out.ejs = KT.ejsLanguage() === 'fr-FR';
        S.setSimple(false); out.advanced = !document.body.classList.contains('simple-ui') && getComputedStyle(document.querySelector('main>.panel')).display !== 'none';
        for (const id of ['sh:1', 'sh:2']) { await dbDelete(id); localStorage.removeItem('kartouchNote:' + id); } libraryGames = await dbAll(); renderLibrary();
        return out;
      });
      ok(r.allLangs && r.simple && r.add === '＋ Ajouter un jeu' && r.cont && /Tous/.test(r.chips) && /GBA/.test(r.chips) && r.filtered && r.note, 'accueil simple : « Continuer », jeux par console, filtre, note (V114)', JSON.stringify(r));
      ok(r.en && r.settings && r.fr && r.ejs && r.advanced, 'langues : français/anglais à la volée, menu Réglages, retour au mode avancé (V114)', JSON.stringify(r));
    }
    { // V99 — retrouver le fichier d'un jeu depuis la bibliothèque
      const r = await page.evaluate(async () => {
        await dbPut({ id: 'gf:pc', name: 'Tekken6_PSP.iso', system: 'PSP', ext: 'iso', size: 1, native: { engine: 'ppsspp', path: 'Tekken6/Tekken6_PSP.iso' }, lastPlayed: 0, addedAt: 1, totalTime: 0 });
        await dbPut({ id: 'gf:web', name: 'Copie.gba', system: 'Game Boy Advance', ext: 'gba', size: 3, data: new Uint8Array([1, 2, 3]).buffer, lastPlayed: 0, addedAt: 1, totalTime: 0 });
        libraryGames = await dbAll(); renderLibrary();
        const pc = document.querySelector('#libraryList [data-game-file="gf:pc"]'), web = document.querySelector('#libraryList [data-game-file="gf:web"]');
        const out = { pc: pc?.textContent === '📂', web: web?.textContent === '💾' };
        const realFetch = window.fetch; let sent = null; window.fetch = async (u, o) => { if (/\/open-folder$/.test(String(u))) { sent = '/open-folder ' + o.body; return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }); } return realFetch(u, o); }; const tok = window.JARVIS_BRIDGE_TOKEN; window.JARVIS_BRIDGE_TOKEN = tok || 'test'; try { await jarvisRevealGame('gf:pc'); } finally { window.fetch = realFetch; window.JARVIS_BRIDGE_TOKEN = tok; } out.revealMsg = sent === '/open-folder {"what":"game","path":"Tekken6/Tekken6_PSP.iso"}' && /games\\Tekken6/.test(document.getElementById('msg').textContent);
        let name = ''; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ name = this.download; };
        try { await jarvisDownloadGame('gf:web'); } finally { HTMLAnchorElement.prototype.click = orig; }
        out.download = name === 'Copie.gba';
        for (const id of ['gf:pc', 'gf:web']) await dbDelete(id); libraryGames = await dbAll(); renderLibrary();
        return out;
      });
      ok(r.pc && r.web && r.revealMsg && r.download, 'bibliothèque : 📂 ouvre le dossier du jeu sur le PC, 💾 redonne une copie d’un jeu gardé dans le navigateur (V99)', JSON.stringify(r));
    }
    ok(await page.evaluate(() => !document.getElementById('authModal')?.classList.contains('open')), 'pas d’écran de connexion obligatoire au démarrage');
    await page.click('#graphicsBtn');
    const gate = await page.evaluate(() => ({ premium: document.getElementById('premiumModal').classList.contains('open'), graphics: document.getElementById('graphicsModal').classList.contains('open'), locked: document.getElementById('contrast').disabled, free: !document.getElementById('graphicsScale').disabled }));
    ok(!gate.premium && gate.graphics && gate.locked && gate.free, 'GRAPHICS ouvre les réglages graphiques (réglages avancés réservés à Premium, cadenas)', JSON.stringify(gate));
    await page.evaluate(() => document.getElementById('closeGraphics').click());
    await page.evaluate(() => document.getElementById('openLicences').click());
    ok(await page.evaluate(() => document.getElementById('licencesModal').classList.contains('open') && /GPL-3\.0/.test(document.getElementById('licencesBody').innerText)), 'écran Licences accessible');
    await page.evaluate(() => document.querySelector('[data-close-feature="licencesModal"]').click());
    // Panneau de gauche : tous les boutons visibles sur un écran de portable (1366 × 768), sans défiler.
    await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(300);
    const fit = await page.evaluate(() => { const pan = document.querySelector('main>.panel').getBoundingClientRect(); return [...document.querySelectorAll('main>.panel button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().bottom <= pan.bottom + 1); });
    ok(fit, 'panneau de gauche : tous les boutons visibles en 1366 × 768 (aucun bouton coupé)');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.click('#compatBtn'); await page.waitForTimeout(400);
    const consolesWin = await page.evaluate(() => ({ open: document.getElementById('compatModal').classList.contains('open'), text: document.getElementById('compatBody').innerText }));
    ok(consolesWin.open && /PlayStation 2/.test(consolesWin.text) && /Play!/.test(consolesWin.text) && /BIOS de ta PS2/.test(consolesWin.text) && /PSP/.test(consolesWin.text) && /Rien : ton jeu suffit/.test(consolesWin.text) && /ne télécharge jamais/.test(consolesWin.text), 'fenêtre « Ce que JARVIS peut faire » : chaque console, ce qu’il faut (BIOS PS2…), formats', consolesWin.text.slice(0, 120));
    await page.evaluate(() => document.querySelector('[data-close-feature="compatModal"]').click());
    await page.setInputFiles('#rom', path.join(ROMS, 'homebrew.gba'));
    await page.waitForTimeout(2500);
    const s = await page.evaluate(() => ({ core: window.EJS_core, url: typeof window.EJS_gameUrl, name: window.EJS_gameName, msg: document.getElementById('msg').innerText }));
    ok(s.core === 'mgba' && s.url === 'string' && s.name === 'homebrew.gba', 'jeu GBA transmis à EmulatorJS (cœur mGBA, URL texte)', JSON.stringify(s));
    ok(!/is not defined|Unsupported data type/.test(s.msg) && errors.length === 0, 'aucune erreur pendant le lancement', s.msg + ' ' + errors.join(' | '));
    // Manette : détection en direct dans ⌁ CONTROLLER et message à la connexion (manette simulée).
    const pad = await page.evaluate(async () => {
      let pads = [];
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
      document.getElementById('controllerBtn').click();
      await new Promise(r => setTimeout(r, 300));
      const before = document.getElementById('controllerStatus').innerText;
      pads = [{ index: 0, id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', buttons: [], axes: [] }];
      const ev = new Event('gamepadconnected'); ev.gamepad = pads[0]; window.dispatchEvent(ev);
      await new Promise(r => setTimeout(r, 800));
      const after = document.getElementById('controllerStatus').innerText, msg = document.getElementById('msg').innerText;
      document.querySelector('[data-close-feature="controllerModal"]').click();
      return { before, after, msg };
    });
    ok(/bouton A/.test(pad.before) && /Xbox Wireless Controller/.test(pad.after) && /Manette connectée/.test(pad.msg), 'manette : aide claire si absente, détectée en direct dès le premier appui', JSON.stringify(pad));
    // Nintendo DS : stylet en mode absolu (« touch ») et pas de verrouillage du pointeur.
    const ndsPath = path.join(TMP, 'homebrew.nds'); const nds = Buffer.alloc(0x8000); nds.write('HOMEBREW', 0); nds.write('NTRJ', 0x0C); fs.writeFileSync(ndsPath, nds);
    await page.setInputFiles('#rom', ndsPath);
    await page.waitForTimeout(2500);
    const ds = await page.evaluate(async () => {
      const calls = [];
      const real = window.EJS_emulator;
      window.EJS_emulator = { changeSettingOption: (k, v) => calls.push(k + '=' + v) };
      applyDsTouch(window.EJS_core);
      window.EJS_emulator = real;
      let locked = 'non';
      try { await document.createElement('canvas').requestPointerLock(); locked = document.pointerLockElement ? 'oui' : 'non'; } catch (e) { locked = 'erreur'; }
      return { frameskip: window.EJS_defaultOptions?.desmume_frameskip, core: window.EJS_core, opt: window.EJS_defaultOptions?.desmume_pointer_type, noLock: window.__jarvisNoPointerLock, calls, locked };
    });
    ok(ds.frameskip === '1' && ds.calls.includes('desmume_frameskip=1'), 'DS : mode fluide actif par défaut (une image sur deux → son stable)', JSON.stringify(ds));
    ok(ds.core === 'desmume2015' && ds.opt === 'touch' && ds.noLock === true && ds.calls.includes('desmume_pointer_type=touch') && ds.locked === 'non', 'DS : le stylet suit la vraie souris (mode touch, sans verrouillage du pointeur)', JSON.stringify(ds));
    // Émulateur simulé (EmulatorJS ne peut pas se charger sans Internet dans l'environnement de test).
    const resume = await page.evaluate(async () => {
      const store = {};
      window.EJS_emulator = { getBaseFileName: () => 'homebrew', gameManager: { getState: () => new Uint8Array([7, 7, 7]), loadState: st => { window.__loaded = Array.from(st); } },
        storage: { states: { put: async (k, v) => { store[k] = v; }, get: async k => store[k] } } };
      emulatorStarted = true;
      const g = (await dbAll()).find(x => x.name === 'homebrew.gba') || await addToLibrary(new File([new Uint8Array(4096)], 'homebrew.gba'));
      currentGameId = g.id;
      const saved = await saveResumePoint('test');
      const rec = await dbGet(g.id);
      resumeRequestId = g.id;
      await new Promise(r => setTimeout(r, 2000));
      return { saved, keys: Object.keys(store), resumeAt: !!rec.resumeAt, loaded: window.__loaded, msg: document.getElementById('msg').innerText };
    });
    ok(resume.saved && resume.keys.includes('homebrew.slot9.state') && resume.resumeAt, 'point de reprise enregistré (emplacement 9) et daté', JSON.stringify(resume));
    ok(JSON.stringify(resume.loaded) === '[7,7,7]' && /reprise/.test(resume.msg), '« Continuer » recharge le point de reprise', JSON.stringify(resume));
    // V75 — ⏹ QUITTER LE JEU : sauvegarde, arrêt complet de l'émulateur et du son, retour à l'accueil.
    const stop = await page.evaluate(async () => {
      const store = {}; let saved = 0, exited = 0;
      window.__jarvisAudioTag = true;
      const ctx = new AudioContext(); const osc = ctx.createOscillator(); osc.connect(ctx.destination); osc.start();
      window.__jarvisAudioTag = false;
      const uiCtx = new AudioContext(); // son de l'interface JARVIS : ne doit pas être coupé
      window.EJS_emulator = { getBaseFileName: () => 'homebrew', exit: () => { exited++; }, gameManager: { getState: () => new Uint8Array([5]), saveSaveFiles: () => { saved++; } },
        storage: { states: { put: async (k, v) => { store[k] = v; }, get: async k => store[k] } } };
      emulatorStarted = true; setHomeMode(false);
      const g = (await dbAll()).find(x => x.name === 'homebrew.gba'); currentGameId = g.id;
      await new Promise(r => setTimeout(r, 700));
      const enabled = !document.getElementById('stopGame').disabled;
      const t0 = performance.now(); document.getElementById('stopGame').click();
      while (!document.getElementById('game').classList.contains('home-mode') && performance.now() - t0 < 2000) await new Promise(r => setTimeout(r, 5));
      const homeMs = Math.round(performance.now() - t0);
      await new Promise(r => setTimeout(r, 1500));
      return { homeMs, enabled, ctx: ctx.state, ui: uiCtx.state, exited, saved, resume: Object.keys(store), emu: typeof window.EJS_emulator, started: emulatorStarted,
        home: document.getElementById('game').classList.contains('home-mode'), msg: document.getElementById('msg').innerText, disabledAfter: document.getElementById('stopGame').disabled };
    });
    ok(stop.enabled && stop.ctx === 'closed' && stop.ui !== 'closed' && stop.exited === 1 && stop.emu === 'undefined' && !stop.started && stop.home && stop.disabledAfter,
      '⏹ QUITTER LE JEU : émulateur arrêté, son du jeu coupé (le son de l’interface reste), retour à l’accueil', JSON.stringify(stop));
    ok(stop.saved === 1 && stop.resume.includes('homebrew.slot9.state') && /Jeu arrêté/.test(stop.msg), '⏹ QUITTER LE JEU : partie et point de reprise sauvegardés avant l’arrêt', JSON.stringify(stop));
    ok(stop.homeMs < 150, '⏹ QUITTER LE JEU : accueil affiché tout de suite, le rangement se fait en arrière-plan (V115)', JSON.stringify(stop));
    // État créé par un autre cœur (DeSmuME → DeSmuME 2015 en V60) : jamais rechargé (écran blanc sinon).
    const compat = await page.evaluate(async () => {
      const store = {}; let loaded = 0;
      window.EJS_emulator = { getBaseFileName: () => 'pokemon', gameManager: { getState: () => new Uint8Array([1]), loadState: () => { loaded++; } },
        storage: { states: { put: async (k, v) => { store[k] = v; }, get: async k => store[k] } } };
      window.EJS_core = 'desmume2015'; emulatorStarted = true;
      store['pokemon.slot9.state'] = new Uint8Array([9]); // ancien point de reprise, sans étiquette
      const old = await loadResumePoint();
      await saveResumePoint('test');                     // nouveau point, étiqueté desmume2015
      const fresh = await loadResumePoint();
      localStorage.setItem('jarvisStateCore:pokemon.slot3.state', 'desmume');
      const slot = await emulatorState('load', 3);
      return { old, fresh, slot, loaded };
    });
    ok(compat.old === 'incompatible' && compat.fresh === true && compat.slot === false && compat.loaded === 1, 'état d’un ancien cœur refusé (plus d’écran blanc), état du cœur actuel rechargé', JSON.stringify(compat));
    { // V116 — bibliothèque d'avant (fichiers dans la liste des jeux) : migrée, accueil léger, jeu toujours lançable.
      const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage();
      await p2.addInitScript(() => { try { if (!sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); localStorage.setItem('kartouchSimple', '0'); localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} });
      await p2.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p2.waitForTimeout(500);
      await p2.evaluate(async () => {
        try { jdb && jdb.close(); } catch (e) {} jdb = null;
        await new Promise(r => { const d = indexedDB.deleteDatabase(JDB_NAME); d.onsuccess = d.onerror = d.onblocked = () => r(); });
        await new Promise((res, rej) => { const r = indexedDB.open(JDB_NAME, 2); r.onupgradeneeded = () => { r.result.createObjectStore('games', { keyPath: 'id' }); r.result.createObjectStore('states', { keyPath: 'key' }); };
          r.onsuccess = () => { const db = r.result, tx = db.transaction('games', 'readwrite'); tx.objectStore('games').put({ id: 'old1', name: 'Ancien.gba', system: 'GAME BOY ADVANCE', ext: 'gba', size: 4, data: new Uint8Array([1, 2, 3, 4]).buffer, addedAt: 1, totalTime: 60 }); tx.oncomplete = () => { db.close(); res(); }; }; r.onerror = () => rej(r.error); });
      });
      await p2.reload(); await p2.waitForTimeout(500);
      const m = await p2.evaluate(async () => { await migrateLibrary(); const all = await dbAll(); const g = all.find(x => x.id === 'old1'); const f = await gameFile(g);
        const bytes = f ? [...new Uint8Array(await f.arrayBuffer())] : null; await dbDelete('old1'); const left = await dbGetData('old1');
        return { n: all.length, light: !!g && !g.data && g.hasData === true, time: g?.totalTime, bytes, left, ver: jdb.version }; });
      ok(m.n === 1 && m.light && m.time === 60 && JSON.stringify(m.bytes) === '[1,2,3,4]' && m.left === null && m.ver === 3, 'démarrage rapide : liste des jeux séparée des fichiers, ancienne bibliothèque migrée sans perte (V116)', JSON.stringify(m));
      await ctx2.close();
    }
    { // V117 — accueil affiché depuis la copie légère de la liste, même si la bibliothèque du navigateur est lente.
      const ctx3 = await browser.newContext(); const p3 = await ctx3.newPage();
      await p3.addInitScript(() => { localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchLibCache', JSON.stringify([{ id: 'c1', name: 'Rapide.gba', system: 'GAME BOY ADVANCE', ext: 'gba', addedAt: 1, totalTime: 0 }]));
        const o = indexedDB.open.bind(indexedDB); indexedDB.open = (...a) => { const r = o(...a); const add = r.addEventListener.bind(r); let h = null; Object.defineProperty(r, 'onsuccess', { set(f) { h = f; }, get() { return h; } }); add('success', e => setTimeout(() => h && h.call(r, e), 4000)); return r; }; });
      const t0 = Date.now(); await p3.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/'));
      const shown = await p3.waitForFunction(() => [...document.querySelectorAll('#simpleHome .sh-card')].some(c => /Rapide/.test(c.textContent)), null, { timeout: 3000 }).then(() => Date.now() - t0, () => -1);
      ok(shown > 0 && shown < 2500, 'accueil affiché tout de suite grâce à la liste gardée en mémoire, même si le navigateur est lent (V117)', String(shown));
      await ctx3.close();
    }
    { // V126 — GPL : texte de la licence dans l'appli, écran Licences accessible depuis la nouvelle interface.
      const c8 = await browser.newContext(); const p8 = await c8.newPage();
      await p8.addInitScript(() => { localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('jarvisSetupSeenV54', '1'); });
      await p8.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p8.waitForTimeout(500);
      await p8.evaluate(() => KARTOUCH_SIMPLE.openSettings()); await p8.click('#ssLicences'); await p8.waitForTimeout(300);
      const r8 = await p8.evaluate(() => { const m = document.getElementById('licencesModal'); return { open: m.classList.contains('open'), lic: !!m.querySelector('a[href="LICENSE.txt"]'), emu: /PCSX2/.test(m.innerText) }; });
      const licTxt = fs.readFileSync(path.join(WWW, 'LICENSE.txt'), 'utf8'), root = fs.readFileSync(path.join(WWW, '..', 'LICENSE'), 'utf8');
      ok(r8.open && r8.lic && r8.emu && /GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/.test(licTxt) && licTxt === root, 'GPL-3.0 : licence dans le projet et dans l’appli, écran « Licences et code source » accessible depuis les réglages (V126)', JSON.stringify(r8));
      await c8.close();
    }
    { // V122 — sans serveur de streaming, l'offre payante Kartouch Cloud est cachée.
      const c7 = await browser.newContext(); const p7 = await c7.newPage();
      await p7.addInitScript(() => { localStorage.setItem('kartouchSimple', '0'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.removeItem('jarvisCloudUrl'); });
      await p7.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p7.waitForTimeout(500);
      const r7 = await p7.evaluate(() => { document.getElementById('premiumBtn').click(); const c = document.getElementById('cloudOffer'); return { hidden: getComputedStyle(c).display === 'none', html: cloudOfferHtml({ engine: 'pcsx2' }, [new Blob(['x'])]) }; });
      ok(r7.hidden && r7.html === '', 'sans serveur de streaming : offre « Kartouch Cloud » cachée et aucun bouton « Jouer en cloud » (V122)', JSON.stringify(r7));
      await c7.close();
    }
    { // V121 — rapports d'erreur : rien sans accord, données personnelles retirées ; messages visibles dans la nouvelle interface.
      const ctx6 = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p6 = await ctx6.newPage();
      const sent = []; await ctx6.route('**/rest/v1/rpc/report_error', r => { sent.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
      await p6.addInitScript(() => { if (!sessionStorage.getItem('v121')) { sessionStorage.setItem('v121', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('jarvisSetupSeenV54', '1'); } });
      await p6.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p6.waitForTimeout(600);
      await p6.evaluate(() => setTimeout(() => { throw new Error('Lecture impossible C:\\Users\\aaron\\Jeux\\Pokemon Rouge Feu.gba pour aaron@mail.fr content://com.android/doc/42'); }, 0));
      await p6.waitForTimeout(700);
      const before = sent.length;
      const bubble = await p6.evaluate(() => { const d = document.getElementById('errAsk'); return { show: !!d, txt: d?.innerText || '' }; });
      await p6.click('#errYes'); await p6.waitForTimeout(800);
      const r = sent[0] || {};
      ok(before === 0 && bubble.show && /rapport anonyme/.test(bubble.txt), 'rapports d’erreur : rien n’est envoyé sans accord, la question s’affiche dans la nouvelle interface (V121)', JSON.stringify({ before, bubble }));
      ok(sent.length === 1 && !/aaron|Pokemon|mail\.fr|content:/.test(JSON.stringify(r)) && /\[chemin\]/.test(r.p_message) && /\[email\]/.test(r.p_message) && /\[fichier\]/.test(r.p_message) && r.p_platform === 'web' && /^\d+$/.test(r.p_version),
        'rapports d’erreur : envoyés après « Oui », sans nom, sans jeu, sans chemin ni e-mail (V121)', JSON.stringify(r));
      await ctx6.close();
    }
    { // V120 — mode avancé : un bouton bien visible pour revenir à la nouvelle interface ; COMPTE = compte en ligne.
      const ctx5 = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p5 = await ctx5.newPage();
      await p5.addInitScript(() => { if (!sessionStorage.getItem('v120')) { sessionStorage.setItem('v120', '1'); localStorage.setItem('kartouchSimple', '0'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('jarvisSetupSeenV54', '1'); } });
      await p5.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p5.waitForTimeout(600);
      const seen = await p5.evaluate(() => ['simpleSettingsBtn', 'simpleBackPanel'].map(id => { const e = document.getElementById(id), r = e?.getBoundingClientRect(); const t = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!r && r.width > 40 && e.contains(t) && /Nouvelle interface/.test(e.textContent); }));
      await p5.click('#simpleBackPanel'); await p5.waitForTimeout(300);
      const back = await p5.evaluate(() => document.body.classList.contains('simple-ui') && localStorage.getItem('kartouchSimple') === '1');
      await p5.click('#accountBtn'); await p5.waitForTimeout(400);
      const acc = await p5.evaluate(() => { const m = document.getElementById('friendsModal'), box = m?.querySelector('.feature-box')?.getBoundingClientRect(), f = document.getElementById('fEmail')?.getBoundingClientRect();
        return { open: m?.classList.contains('open'), onScreen: !!box && box.top >= 0, auth: document.getElementById('authModal')?.classList.contains('open'), wide: !!f && f.width > 250 }; });
      ok(seen.every(Boolean) && back, 'mode avancé : bouton « Nouvelle interface » visible (en haut et dans le panneau) et il ramène à la nouvelle interface (V120)', JSON.stringify({ seen, back }));
      ok(acc.open && acc.onScreen && !acc.auth && acc.wide, 'COMPTE ouvre le compte Kartouch en ligne (le même que les amis et la reprise), fenêtre entière et lisible (V120)', JSON.stringify(acc));
      await ctx5.close();
    }
    { // V118 — tout à la manette : accueil, réglages, menu pause en jeu ; « Continuer » reprend au point exact.
      const ctx4 = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const p4 = await ctx4.newPage();
      await p4.addInitScript(() => { localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('jarvisSetupSeenV54', '1');
        const pad = { id: 'Xbox Test Pad', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
        window.__pad = pad; navigator.getGamepads = () => [pad]; document.hasFocus = () => true;
        window.__press = async (ids, ms = 160) => { for (const i of ids) pad.buttons[i] = { pressed: true, value: 1 }; await new Promise(r => setTimeout(r, ms)); for (const i of ids) pad.buttons[i] = { pressed: false, value: 0 }; await new Promise(r => setTimeout(r, 90)); }; });
      await p4.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/')); await p4.waitForTimeout(600);
      const r = await p4.evaluate(async () => {
        const out = {}; const now = Date.now();
        for (let i = 0; i < 4; i++) await dbPut({ id: 'pn' + i, name: 'Jeu' + i + '.gba', system: 'GAME BOY ADVANCE', ext: 'gba', size: 4, data: new Uint8Array(4).buffer, addedAt: i, lastPlayed: i === 2 ? now : 0, resumeAt: i === 2 ? now : 0, totalTime: 30 });
        libraryGames = await dbAll(); renderHome(); await new Promise(r => setTimeout(r, 50));
        const calls = []; window.playLibraryGame = async (g, resume) => { calls.push([g.id, resume]); };
        const cur = () => KARTOUCH_PADNAV.current;
        await __press([0]); out.first = cur()?.id;                       // 1er appui : « Continuer » sélectionné
        await __press([0]); for (let i = 0; i < 20 && !calls.length; i++) await new Promise(r => setTimeout(r, 100)); out.resume = JSON.stringify(calls);             // A : reprise au point exact
        await __press([13]); out.down = cur()?.className || '';             // bas : une carte de jeu
        await __press([15]); out.right = cur()?.dataset?.shPlay || '';
        await __press([3]); await new Promise(r => setTimeout(r, 80)); out.fav = (await dbGet(out.right))?.favorite === true; // Y : favori
        await __press([9]); await new Promise(r => setTimeout(r, 250)); out.settings = document.getElementById('simpleSettings').classList.contains('open');
        await __press([1]); out.closed = !document.getElementById('simpleSettings').classList.contains('open');
        // en jeu : la manette est au jeu, SELECT + START maintenus → menu pause
        const loops = []; window.EJS_emulator = { gameManager: { toggleMainLoop: v => loops.push(v) } }; emulatorStarted = true; setHomeMode(false);
        await __press([13]); out.inGameIgnored = !document.querySelector('#padMenu.open');
        await __press([8, 9], 1300); out.menu = !!document.querySelector('#padMenu.open') && cur()?.id === 'padMenuResume';
        await __press([13]); out.menuMove = cur()?.id;
        await __press([1]); out.menuClosed = !document.querySelector('#padMenu.open'); out.loops = loops.join(',');
        emulatorStarted = false; setHomeMode(true); delete window.EJS_emulator;
        return out;
      });
      ok(r.first === 'shContinue' && r.resume === '[["pn2",true]]', 'manette : A sur « Continuer » relance la dernière partie au point exact (V118)', JSON.stringify(r));
      ok(/sh-card/.test(r.down) && /^pn/.test(r.right) && r.fav, 'manette : la croix se déplace entre les jeux, Y met en favori (V118)', JSON.stringify(r));
      ok(r.settings && r.closed, 'manette : START ouvre les réglages, B les ferme (V118)', JSON.stringify(r));
      ok(r.inGameIgnored && r.menu && r.menuMove === 'padMenuCheats' && r.menuClosed && r.loops === '0,1', 'manette en jeu : rien n’est capté, SELECT + START = menu pause (jeu en pause), B = reprendre (V118)', JSON.stringify(r));
      await ctx4.close();
    }
  } finally { await browser.close(); }
}

async function testInstaller() {
  section('3c. Installation automatique des émulateurs (faux sites officiels)');
  await require('./installer')(ok, skip);
  section('3d. Téléchargements envoyés dans JARVIS et mises à jour (V71)');
  await require('./inbox')(ok, skip);
  section('3e. Une manette pour tous les émulateurs (V72)');
  await require('./pads')(ok);
  section('3e3. Copies de secours des sauvegardes (V121)');
  { const { SaveBackups } = require('../save-backups');
    const T = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-bk-')), sv = path.join(T, 'jarvis-saves.json'), bk = new SaveBackups(path.join(T, 'Jeux'));
    const big = JSON.stringify({ x: 'a'.repeat(200000) }); fs.writeFileSync(sv, big);
    const d0 = new Date('2026-11-01T10:00:00Z');
    bk.keep(sv, d0); fs.utimesSync(path.join(bk.dir, 'kartouch-saves-2026-11-01.json'), d0, d0); fs.writeFileSync(sv, JSON.stringify({ x: 'presque vide, navigateur nettoyé' })); const second = bk.keep(sv, new Date('2026-11-01T18:30:00Z')); fs.utimesSync(second, d0, d0);
    const kept = fs.readFileSync(path.join(bk.dir, 'kartouch-saves-2026-11-01.json'), 'utf8') === big;
    for (let d = 2; d <= 25; d++) { fs.writeFileSync(sv, big + d); const t = new Date(Date.UTC(2026, 10, d, 10)); bk.keep(sv, t); fs.utimesSync(path.join(bk.dir, 'kartouch-saves-2026-11-' + String(d).padStart(2, '0') + '.json'), t, t); }
    bk.prune(new Date('2026-11-25T12:00:00Z'));
    const names = bk.list().map(x => x.name);
    ok(kept && /18h30/.test(second || '') && names.length <= 16 && names[0] === 'kartouch-saves-2026-11-25.json' && !names.includes('kartouch-saves-2026-11-05.json'),
      'copies de secours : une par jour, 14 jours gardés, une copie quasi vide n’écrase jamais une bonne copie', JSON.stringify({ kept, second: path.basename(second || ''), n: names.length, first: names[0] }));
    fs.rmSync(T, { recursive: true, force: true }); }
  section('3e2. Mode console sur PC : raccourcis bureau et démarrage (V118)');
  { const { PcConsole } = require('../pc-console');
    const T = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-console-')), desk = path.join(T, 'Bureau'), start = path.join(T, 'Demarrage'), games = path.join(T, 'Kartouch Jeux');
    const env = { JARVIS_TEST_DESKTOP: desk, JARVIS_TEST_STARTUP: start };
    const a = new PcConsole({ appRoot: path.join(T, 'Kartouch_V118'), gamesDir: games, env });
    let st = a.ensure();
    ok(st.desktop && !st.startup && !st.fullscreen && JSON.parse(fs.readFileSync(path.join(desk, 'Kartouch.lnk'), 'utf8')).target.endsWith('start-jarvis-pc.bat'), 'mode console : raccourci Kartouch créé tout seul sur le bureau au 1er lancement, rien d’autre', JSON.stringify(st));
    st = a.set({ startup: true, fullscreen: true });
    ok(st.startup && st.fullscreen && JSON.parse(fs.readFileSync(path.join(start, 'Kartouch.lnk'), 'utf8')).minimized === true, 'mode console : « Ouvrir au démarrage de Windows » et « plein écran » activés');
    a.set({ desktop: false });
    const b = new PcConsole({ appRoot: path.join(T, 'Kartouch_V119'), gamesDir: games, env }); st = b.ensure();
    ok(!st.desktop && !fs.existsSync(path.join(desk, 'Kartouch.lnk')) && st.startup && JSON.parse(fs.readFileSync(path.join(start, 'Kartouch.lnk'), 'utf8')).target.includes('Kartouch_V119'),
      'mode console : réglages gardés pour la version suivante, raccourci supprimé jamais recréé, démarrage pointé vers la nouvelle version', JSON.stringify(st));
    b.set({ startup: false });
    ok(!fs.existsSync(path.join(start, 'Kartouch.lnk')), 'mode console : démarrage avec Windows désactivé → raccourci retiré');
    fs.rmSync(T, { recursive: true, force: true }); }
  section('3f. Projet Android : identifiant, plugins, icône et écran de démarrage Kartouch (V77)');
  await require('./android-patch')(ok);
  await require('./android-unzip')(ok, skip);
  section('3g. Un seul dossier de jeux pour toutes les versions (V100)');
  await require('./games-home')(ok);
  section('3h. Liste d’amis en ligne (V102, Supabase)');
  await require('./amis-sql')(ok, skip);
  await require('./amis-ui')(ok, skip);
  await require('./qr-wizz')(ok, skip);
  await require('./connexion-sociale')(ok, skip);
  await require('./voice-ui')(ok, skip);
  section('3i. Commence sur ton PC, continue sur ton téléphone (V119)');
  await require('./reprise-ui')(ok, skip);
  await require('./console-frame')(ok, skip);
  await require('./plein-ecran-fenetres')(ok, skip);
  await require('./guide-cartouches')(ok, skip);
  await require('./fetes')(ok, skip);
  await require('./clavier-tv')(ok, skip);
  await require('./usb-import')(ok, skip);
}

async function testCloud() {
  section('6. JARVIS Cloud (jeu en streaming, faux Docker)');
  if (process.platform === 'win32') return skip('JARVIS Cloud', 'socket Unix requis (Linux/macOS)');
  await require('./cloud')(ok, skip);
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { return skip('cloud dans l’interface', 'Playwright non installé'); }
  const h = await require('./cloud').harness();
  let browser;
  try { browser = await chromium.launch(); } catch (e) { h.stop(); return skip('cloud dans l’interface', 'Chromium non installé'); }
  try {
    const page = await browser.newPage(); // pas de script d'init ici : il pouvait écraser les réglages enregistrés juste avant le rechargement
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('file://' + path.join(WWW, 'index.html').replace(/\\/g, '/'));
    await page.evaluate(B => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('jarvisCloudUrl', B); localStorage.setItem('jarvisCloudKey', 'cle-alice-123'); localStorage.setItem('kartouchSimple', '0'); localStorage.setItem('kartouchLang', 'fr'); }, h.B);
    await page.reload(); await page.waitForTimeout(600);
    await page.setInputFiles('#rom', path.join(ROMS, 'ps2.iso'));
    await page.waitForSelector('.cloud-offer', { timeout: 6000 }).catch(() => {});
    ok(await page.$('.cloud-offer') !== null, 'PS2 sans émulateur sur l’appareil → bouton « Jouer en cloud » proposé', await page.evaluate(() => document.getElementById('msg').innerText));
    await page.click('.cloud-offer');
    await page.waitForFunction(() => /\/play\//.test(document.getElementById('cloudFrame').getAttribute('src') || ''), null, { timeout: 15000 }).catch(() => {});
    const st = await page.evaluate(() => ({ src: document.getElementById('cloudFrame').getAttribute('src'), shown: !document.getElementById('cloudPlayer').hidden, msg: document.getElementById('msg').innerText }));
    const c = [...h.containers.values()][0];
    ok(st.shown && /\/play\//.test(st.src || '') && c && c.spec.Env.includes('JARVIS_ENGINE=pcsx2'), 'jeu envoyé, PCSX2 démarré sur le serveur, image affichée dans JARVIS', JSON.stringify(st));
    let framed = '';
    for (let i = 0; i < 20 && !/Selkies/.test(framed); i++) { await page.waitForTimeout(250); const f = page.frames().find(x => /\/play\//.test(x.url())); framed = f ? await f.content().catch(() => '') : ''; }
    ok(/Selkies/.test(framed || ''), 'flux du serveur visible dans la fenêtre de jeu');
    await page.click('#cloudQuit'); await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.getElementById('cloudPlayer').hidden) && c.deleted && !fs.readdirSync(path.join(h.DATA, 'sessions')).length, '« Quitter » arrête la partie et efface le jeu du serveur');
    ok(errors.length === 0, 'aucune erreur JavaScript pendant la partie cloud', errors.join(' | '));
    // Sans clé ni abonnement : l'offre JARVIS Cloud est présentée au lieu de lancer la partie.
    await page.evaluate(() => { localStorage.removeItem('jarvisCloudKey'); localStorage.removeItem('jarvisCloudSub'); });
    await page.reload(); await page.waitForTimeout(600);
    await page.setInputFiles('#rom', path.join(ROMS, 'ps2.iso'));
    await page.waitForSelector('.cloud-offer', { timeout: 6000 }).catch(() => {});
    await page.click('.cloud-offer'); await page.waitForTimeout(500);
    const offer = await page.evaluate(() => ({ premium: document.getElementById('premiumModal').classList.contains('open'), hi: document.getElementById('cloudOffer').classList.contains('highlight'), sent: !document.getElementById('cloudPlayer').hidden }));
    ok(offer.premium && offer.hi && !offer.sent, 'sans abonnement : offre JARVIS Cloud 9,99 € présentée, aucun envoi', JSON.stringify(offer));
    const n = h.containers.size;
    // Abonnement Premium « à vie » seul : ne suffit pas pour le cloud.
    await page.evaluate(() => { localStorage.setItem('jarvisPremiumState', JSON.stringify({ active: true, source: 'google-play', product: 'jarvis_premium_lifetime', token: 'tok' })); });
    await page.reload(); await page.waitForTimeout(600);
    await page.setInputFiles('#rom', path.join(ROMS, 'ps2.iso'));
    await page.waitForSelector('.cloud-offer', { timeout: 6000 }).catch(() => {});
    await page.click('.cloud-offer'); await page.waitForTimeout(500);
    ok(h.containers.size === n && await page.evaluate(() => document.getElementById('cloudOffer').classList.contains('highlight')), 'Premium seul ne lance pas de partie cloud (abonnement séparé)');
  } finally { await browser.close(); h.stop(); }
}

(async () => {
  console.log(`Tests JARVIS — images de test dans ${ROMS}`);
  for (const t of [testLint, testIdentification, testBridge, testInstaller, testBackend, testAndroid, testBrowser, testCloud]) {
    try { await t(); } catch (e) { failed++; console.log('  ✖ plantage du test : ' + (e.stack || e)); }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${passed} réussi(s), ${failed} échoué(s), ${skipped} ignoré(s)`);
  process.exit(failed ? 1 : 0);
})();
