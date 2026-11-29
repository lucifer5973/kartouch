// Tests de l'installation automatique des émulateurs (engine-installer.js) contre de faux sites officiels.
// Utilisable seul (node tests/installer.js) ou depuis tests/run-all.js.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { Installer } = require('../engine-installer');

module.exports = async function installerTests(ok, skip) {
  try { execFileSync('zip', ['-v'], { stdio: 'ignore' }); execFileSync('unzip', ['-v'], { stdio: 'ignore' }); }
  catch (e) { return skip('installation automatique', 'zip/unzip absents'); }
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-inst-'));
  const mkzip = (name, files, links = {}) => {
    const d = path.join(TMP, 'src-' + name); fs.mkdirSync(d, { recursive: true });
    for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); }
    for (const [f, target] of Object.entries(links)) fs.symlinkSync(target, path.join(d, f));
    const z = path.join(TMP, name + '.zip'); execFileSync('zip', ['-qry', z, '.'], { cwd: d }); return fs.readFileSync(z);
  };
  const files = {
    '/ppsspp.zip': mkzip('ppsspp', { 'PPSSPPWindows64.exe': 'exe', 'assets/a.txt': 'x' }),
    '/dolphin-2512-x64.zip': mkzip('dolphin', { 'Dolphin-x64/Dolphin.exe': 'exe', 'Dolphin-x64/Sys/x': 'x' }),
    '/flycast-win64-2.6.zip': mkzip('flycast', { 'flycast.exe': 'v2' }, { 'evil': '/etc/passwd' }),
    '/empty.zip': mkzip('empty', { 'readme.txt': 'rien' }),
    // Faux programme d'installation NSIS de Play! : installe Play.exe dans le dossier donné par /D=.
    '/play/stable/0.72/Play-x86-64.exe': Buffer.from('#!/bin/sh\nfor a in "$@"; do case "$a" in /D=*) d="${a#/D=}";; esac; done\n[ "$1" = "/S" ] || exit 3\nmkdir -p "$d" && echo exe > "$d/Play.exe" && echo "$@" > "$d/install-args.txt"\n')
  };
  let hits = [];
  const srv = http.createServer((req, res) => {
    hits.push(req.url);
    if (req.url === '/play/stable/') return res.end('<a href="../">..</a> <a href="0.65/">0.65/</a> <a href="0.72/">0.72/</a> <a href="0.8/">0.8/</a> <a href="0.73/">0.73/</a>');
    if (req.url === '/download') return res.end('<a href="https://dl.dolphin-emu.org/builds/dev.7z">dev</a> <a href="/dolphin-2512-x64.zip">2512</a>');
    if (req.url === '/repos/flyinghead/flycast/releases/latest') return res.end(JSON.stringify({ assets: [{ name: 'flycast-win64-2.6-debug.zip', browser_download_url: B + '/nope' }, { name: 'flycast-win64-2.6.zip', browser_download_url: B + '/redir' }] }));
    if (req.url === '/redir') { res.writeHead(302, { Location: '/flycast-win64-2.6.zip' }); return res.end(); }
    if (req.url === '/evil-redirect') { res.writeHead(302, { Location: 'https://evil.example/x.zip' }); return res.end(); }
    const f = files[req.url];
    if (!f) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Length': f.length }); res.end(f);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const B = `http://127.0.0.1:${srv.address().port}`;
  const catalog = {
    ppsspp: { source: 'url', url: B + '/ppsspp.zip' },
    dolphin: { source: 'page', page: B + '/download', link: /href="(\/dolphin-[^"]+-x64\.zip)"/, build: m => B + m[1], vc: true },
    flycast: { source: 'github', repo: 'flyinghead/flycast', asset: /flycast-win64[^/]*\.zip$/i, exclude: /debug/i },
    cemu: { source: 'url', url: B + '/empty.zip' },
    xemu: { source: 'url', url: B + '/evil-redirect' },
    vita3k: { source: 'url', url: 'http://example.com/x.zip' },
    play: { source: 'page', page: B + '/play/stable/', link: require('../engine-installer').CATALOG.play.link, latest: true,
      build: m => `${B}/play/stable/${m[1]}.${m[2]}/Play-x86-64.exe`, fallback: B + '/play/stable/0.72/Play-x86-64.exe', setup: 'nsis' }
  };
  const root = path.join(TMP, 'jarvis');
  const names = { ppsspp: ['PPSSPPWindows64.exe'], dolphin: ['Dolphin.exe'], flycast: ['flycast.exe'], cemu: ['Cemu.exe'], xemu: ['xemu.exe'], vita3k: ['Vita3K.exe'], play: ['Play.exe'] };
  const inst = new Installer(root, names, { http: true, hosts: ['127.0.0.1'], catalog, githubApi: B, win: false, quiet: true, catalogOnly: true });
  const strict = new Installer(root, names, { catalog, win: false, quiet: true, catalogOnly: true });
  const wait = async id => { for (let i = 0; i < 100; i++) { const s = inst.status(id); if (['done', 'error'].includes(s.state)) return s; await new Promise(r => setTimeout(r, 50)); } return inst.status(id); };
  try {
    inst.start('ppsspp'); let s = await wait('ppsspp');
    ok(s.state === 'done' && fs.existsSync(path.join(root, 'engines', 'ppsspp', 'PPSSPPWindows64.exe')) && s.received === files['/ppsspp.zip'].length, 'auto-install : PPSSPP téléchargé et installé dans engines\\ppsspp\\', JSON.stringify(s));
    ok(!fs.existsSync(path.join(root, 'engines', '_downloads', 'ppsspp.zip')), 'auto-install : archive supprimée après installation');
    inst.start('dolphin'); s = await wait('dolphin');
    ok(s.state === 'done' && /Dolphin-x64[\\/]Dolphin\.exe$/.test(s.path) && !hits.includes('/builds/dev.7z'), 'auto-install : lien de la version stable trouvé sur la page officielle (Dolphin, sous-dossier)', JSON.stringify(s));
    ok(fs.existsSync(path.join(root, 'engines', 'dolphin', 'Dolphin-x64', 'portable.txt')), 'auto-install : Dolphin installé en mode portable (portable.txt à côté de Dolphin.exe)');
    hits = [];
    inst.start('flycast'); s = await wait('flycast');
    ok(s.state === 'done' && hits.includes('/repos/flyinghead/flycast/releases/latest') && !hits.includes('/nope') && hits.includes('/redir'), 'auto-install : dernière version GitHub, bon fichier Windows (pas la version debug), redirection suivie', JSON.stringify(hits));
    ok(!fs.existsSync(path.join(root, 'engines', 'flycast', 'evil')), 'auto-install : lien symbolique piégé supprimé de l’archive');
    // Mise à jour : les BIOS et réglages portables rangés à côté de l'émulateur sont conservés.
    fs.mkdirSync(path.join(root, 'engines', 'flycast', 'bios'), { recursive: true }); fs.writeFileSync(path.join(root, 'engines', 'flycast', 'bios', 'dc_boot.bin'), 'bios');
    inst.start('flycast'); s = await wait('flycast');
    ok(s.state === 'done' && fs.existsSync(path.join(root, 'engines', 'flycast', 'bios', 'dc_boot.bin')), 'auto-install : mise à jour sans perdre le dossier bios');
    inst.start('cemu'); s = await wait('cemu');
    ok(s.state === 'error' && /introuvable/.test(s.error) && !fs.existsSync(path.join(root, 'engines', 'cemu')), 'auto-install : archive sans émulateur → erreur claire, rien d’installé', JSON.stringify(s));
    inst.start('xemu'); s = await wait('xemu');
    ok(s.state === 'error' && /evil\.example/.test(s.error) && /source officielle/.test(s.error), 'auto-install : redirection vers un site inconnu refusée', JSON.stringify(s));
    strict.start('vita3k'); for (let i = 0; i < 40 && !['done', 'error'].includes(strict.status('vita3k').state); i++) await new Promise(r => setTimeout(r, 50));
    ok(strict.status('vita3k').state === 'error' && /HTTPS/.test(strict.status('vita3k').error), 'auto-install : téléchargement non chiffré (http) refusé');
    // Play! (PS2 sans BIOS) : plus récente version stable (0.73 > 0.72 > 0.8, comparées en nombres), installeur NSIS
    // silencieux vers engines\play ; si le fichier de la nouvelle version manque encore (404), version de secours.
    hits = [];
    inst.start('play'); s = await wait('play');
    const pargs = (() => { try { return fs.readFileSync(path.join(root, 'engines', 'play', 'install-args.txt'), 'utf8'); } catch (e) { return ''; } })();
    ok(s.state === 'done' && fs.existsSync(path.join(root, 'engines', 'play', 'Play.exe')) && hits.includes('/play/stable/0.73/Play-x86-64.exe') && hits.includes('/play/stable/0.72/Play-x86-64.exe') && !hits.some(h => /0\.8\//.test(h)),
      'auto-install : Play! — dernière version trouvée sur purei.org, version de secours si le fichier manque', JSON.stringify({ s, hits }));
    ok(/^\/S \/D=.*play\.jarvis-tmp\s*$/.test(pargs) && !fs.existsSync(path.join(root, 'engines', '_downloads', 'play.exe')), 'auto-install : installeur officiel de Play! lancé en silencieux (/S /D=dossier JARVIS), puis supprimé', pargs);
    let threw = false; try { inst.start('pcsx2'); } catch (e) { threw = e.code === 'NOT_INSTALLABLE'; }
    ok(threw, 'auto-install : émulateur hors catalogue refusé');
    const real = require('../engine-installer').CATALOG;
    ok(['ppsspp', 'pcsx2', 'dolphin', 'flycast', 'xemu', 'xenia', 'vita3k', 'rpcs3', 'melonds', 'play'].every(k => real[k]) && !real.azahar && !real.cemu && !real.duckstation, 'auto-install : 10 émulateurs PC au catalogue ; 3DS, Wii U et DuckStation (licence non commerciale) jamais téléchargés (V125)');
    const pm = [...'<a href="0.71/">0.71/</a> <a href="0.72/">0.72/</a>'.matchAll(real.play.link)].pop();
    ok(pm && real.play.build(pm) === 'https://purei.org/downloads/play/stable/0.72/Play-x86-64.exe' && real.play.setup === 'nsis' && /^https:\/\/purei\.org\//.test(real.play.fallback), 'auto-install : lien officiel de Play! (purei.org, Windows 64 bits) reconnu');
    ok(real.melonds.asset.test('melonDS-windows-x86_64.zip') && real.melonds.asset.test('melonDS-1.1-windows-x86_64.zip') && !real.melonds.asset.test('melonDS-appimage-x86_64.zip'), 'auto-install : fichier Windows officiel de melonDS reconnu');
    ok(/windows-x64-Qt\.7z$/i.test('pcsx2-v2.6.3-windows-x64-Qt.7z') && real.pcsx2.asset.test('pcsx2-v2.6.3-windows-x64-Qt.7z') && real.flycast.asset.test('flycast-win64-2.6.zip')
      && real.rpcs3.asset.test('rpcs3-v0.0.34-17229-38571067_win64.7z')
      && real.xemu.asset.test('xemu-win-x86_64-release.zip') && real.xenia.asset.test('xenia_canary_windows.zip'), 'auto-install : noms des fichiers officiels reconnus (PCSX2, Flycast, RPCS3, xemu, Xenia)');
    ok(real.dolphin.link.test('href="https://dl.dolphin-emu.org/releases/2509/dolphin-2509-x64.7z"') && !real.dolphin.link.test('https://dl.dolphin-emu.org/builds/a1/b2/dolphin-master-2509-12-x64.7z') && '<a href="/files/1_19_3/ppsspp_win.zip">'.match(real.ppsspp.link)[1] === '1_19_3', 'auto-install : liens officiels Dolphin (version stable) et PPSSPP reconnus');
  } finally { srv.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
};

if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (l, w) => console.log(`  ○ ${l} (${w})`)).then(() => process.exit(f ? 1 : 0));
}
