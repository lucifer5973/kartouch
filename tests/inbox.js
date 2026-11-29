// Tests V71 : téléchargements envoyés dans JARVIS (inbox-watch.js) et mise à jour par JARVIS_Vxx.zip.
// Utilisable seul (node tests/inbox.js) ou depuis tests/run-all.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { Inbox, parseVer } = require('../inbox-watch');

module.exports = async function inboxTests(ok, skip) {
  try { execFileSync('zip', ['-v'], { stdio: 'ignore' }); execFileSync('unzip', ['-v'], { stdio: 'ignore' }); }
  catch (e) { return skip('téléchargements', 'zip/unzip absents'); }
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-inbox-'));
  const app = path.join(T, 'JARVIS_V70'), games = path.join(app, 'games'), home = path.join(T, 'home'), local = path.join(T, 'local');
  const dl = path.join(home, 'Downloads'), ssd = path.join(T, 'SSD', 'Telechargements');
  for (const d of [games, dl, ssd, path.join(app, 'www', 'js'), path.join(app, 'engines', 'ppsspp'), path.join(local, 'Google', 'Chrome', 'User Data', 'Default')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(local, 'Google', 'Chrome', 'User Data', 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: ssd } }));
  fs.writeFileSync(path.join(app, 'www', 'js', 'config.js'), "const APP_CONFIG={ version: '70' };");
  fs.writeFileSync(path.join(app, 'desktop-bridge.js'), 'ancien bridge');
  fs.writeFileSync(path.join(app, 'engines', 'ppsspp', 'PPSSPPWindows64.exe'), 'mon émulateur');
  const old = path.join(dl, 'ancien.gba'); fs.writeFileSync(old, 'x'.repeat(100)); fs.utimesSync(old, new Date(Date.now() - 86400e3), new Date(Date.now() - 86400e3));
  fs.writeFileSync(path.join(app, 'inbox-state.json'), JSON.stringify({ since: Date.now() - 60000 })); // mise en route il y a 1 min
  const inbox = new Inbox({ appRoot: app, gamesDir: games, version: '70', home, localAppData: local });
  const since = JSON.parse(fs.readFileSync(path.join(app, 'inbox-state.json'), 'utf8')).since;
  const put = (dir, name, data) => { const f = path.join(dir, name); fs.writeFileSync(f, data); const t = new Date(since + 1000); fs.utimesSync(f, t, t); return f; };
  const zipIn = (dir, name, files) => {
    const src = fs.mkdtempSync(path.join(T, 'z-'));
    for (const [n, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(src, n)), { recursive: true }); fs.writeFileSync(path.join(src, n), c); }
    const z = path.join(dir, name); execFileSync('zip', ['-qr', z, '.'], { cwd: src }); const t = new Date(since + 1000); fs.utimesSync(z, t, t); return z;
  };
  try {
    const f = inbox.folders();
    ok(f.includes(path.resolve(dl)) && f.includes(path.resolve(ssd)) && f.some(x => /JEUX A AJOUTER$/.test(x)), 'téléchargements : Téléchargements, dossier choisi dans Chrome (SSD) et « JEUX A AJOUTER » surveillés', JSON.stringify(f));
    put(dl, 'Zelda.gba', Buffer.alloc(4096, 1));
    put(dl, 'setup.exe', 'MZ'); put(dl, 'facture.pdf', '%PDF'); put(dl, 'scph1001.bin', Buffer.alloc(512 * 1024));
    put(dl, 'Chrome.crdownload', 'partiel');
    zipIn(dl, 'roms.zip', { 'Mario.nes': 'NES\x1a' });
    zipIn(dl, 'logiciel.zip', { 'install.exe': 'MZ', 'demo.gba': 'x' });
    zipIn(dl, 'photos.zip', { 'a.jpg': 'jpg' });
    put(ssd, 'Final Fantasy VII.cue', 'FILE "Final Fantasy VII.bin" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n');
    put(ssd, 'Final Fantasy VII.bin', Buffer.alloc(8192));
    let r = await inbox.scan();
    ok(r.items.length === 0, 'téléchargements : un fichier n’est proposé qu’une fois terminé (taille stable entre deux passages)');
    r = await inbox.scan();
    const names = r.items.map(i => i.name).sort();
    ok(JSON.stringify(names) === JSON.stringify(['Final Fantasy VII.cue', 'Zelda.gba', 'ancien.gba', 'roms.zip']), 'téléchargements : seuls les jeux sont proposés (pas les programmes, PDF, BIOS .bin, téléchargements en cours, archives avec un .exe)', JSON.stringify(names));
    ok(r.items.find(i => i.name === 'ancien.gba').old && !r.items.find(i => i.name === 'Zelda.gba').old, 'téléchargements : un jeu déjà là avant la mise en route est marqué « ancien » (on demande avant de le déplacer)');
    const cue = r.items.find(i => i.name === 'Final Fantasy VII.cue');
    ok(cue.refs[0] === 'Final Fantasy VII.bin' && Buffer.from(inbox.peek(cue.id, 0, 4, 0).data, 'base64').length === 4, 'téléchargements : .cue lu, sa piste .bin identifiable avant de déplacer quoi que ce soit');
    const t = await inbox.take(cue.id);
    ok(t.path === 'Final Fantasy VII/Final Fantasy VII.cue' && fs.existsSync(path.join(games, 'Final Fantasy VII', 'Final Fantasy VII.bin')) && !fs.existsSync(path.join(ssd, 'Final Fantasy VII.bin')) && !fs.existsSync(path.join(ssd, 'Final Fantasy VII.cue')),
      'téléchargements : le .cue et son .bin sont déplacés ensemble dans games\\ de JARVIS', JSON.stringify(t));
    const z = r.items.find(i => i.name === 'Zelda.gba');
    inbox.ignore(r.items.find(i => i.name === 'ancien.gba').id);
    r = await inbox.scan();
    ok(!r.items.some(i => i.name === 'ancien.gba') && r.items.some(i => i.id === z.id), 'téléchargements : un fichier refusé n’est plus jamais proposé');
    put(dl, 'Pokemon.cue', 'FILE "Pokemon.bin" BINARY\n'); await inbox.scan(); r = await inbox.scan();
    let missing = ''; try { await inbox.take(r.items.find(i => i.name === 'Pokemon.cue').id); } catch (e) { missing = e.message; }
    ok(/manquants/.test(missing) && fs.existsSync(path.join(dl, 'Pokemon.cue')), 'téléchargements : piste .bin encore en téléchargement → on attend, rien n’est déplacé', missing);

    // Mise à jour : JARVIS_V71.zip (même forme que les zips livrés) trouvé dans les téléchargements.
    ok(parseVer('54_1')[0] === 54 && parseVer('54_1')[1] === 1, 'mise à jour : numéros de version lus (ex. 54_1)');
    zipIn(ssd, 'JARVIS_V69.zip', { 'JARVIS_V69/desktop-bridge.js': 'v69', 'JARVIS_V69/www/js/config.js': "version: '69'", 'JARVIS_V69/start-jarvis-pc.bat': 'x' });
    zipIn(dl, 'JARVIS_V71.zip', { 'JARVIS_V71/desktop-bridge.js': 'nouveau bridge', 'JARVIS_V71/www/js/config.js': "const APP_CONFIG={ version: '71' };", 'JARVIS_V71/start-jarvis-pc.bat': 'bat', 'JARVIS_V71/inbox-watch.js': 'nouveau',
      'JARVIS_V71/engines/ppsspp/PPSSPPWindows64.exe': 'NE DOIT PAS ÉCRASER', 'JARVIS_V71/games/x.iso': 'non' });
    await inbox.scan(); r = await inbox.scan();
    ok(r.update && r.update.version === '71' && !r.items.some(i => /JARVIS_V/.test(i.name)), 'mise à jour : JARVIS_V71.zip proposé (la V69, plus ancienne, est ignorée ; pas pris pour un jeu)', JSON.stringify(r.update));
    const fake = zipIn(T, 'JARVIS_V72.zip', { 'JARVIS_V72/readme.txt': 'piège' }); fs.renameSync(fake, path.join(dl, 'JARVIS_V72.zip')); const tt = new Date(since + 1000); fs.utimesSync(path.join(dl, 'JARVIS_V72.zip'), tt, tt);
    await inbox.scan(); r = await inbox.scan();
    let refused = ''; try { await inbox.applyUpdate(r.update.id); } catch (e) { refused = e.message; }
    ok(r.update.version === '72' && /pas une version de Kartouch valide/.test(refused) && fs.readFileSync(path.join(app, 'desktop-bridge.js'), 'utf8') === 'ancien bridge', 'mise à jour : un zip qui n’est pas JARVIS est refusé, rien n’est modifié', refused);
    fs.rmSync(path.join(dl, 'JARVIS_V72.zip'));
    zipIn(ssd, 'Kartouch_V80.zip', { 'Kartouch_V80/desktop-bridge.js': 'x', 'Kartouch_V80/www/js/config.js': "version: '80'", 'Kartouch_V80/start-jarvis-pc.bat': 'x' });
    await inbox.scan(); r = await inbox.scan();
    ok(r.update && r.update.version === '80' && r.update.name === 'Kartouch_V80.zip', 'mise à jour : le nouveau nom « Kartouch_Vxx.zip » est reconnu aussi', JSON.stringify(r.update));
    fs.rmSync(path.join(ssd, 'Kartouch_V80.zip'));
    await inbox.scan(); r = await inbox.scan();
    const u = await inbox.applyUpdate(r.update.id);
    ok(u.from === '70' && u.to === '71' && fs.readFileSync(path.join(app, 'desktop-bridge.js'), 'utf8') === 'nouveau bridge' && fs.readFileSync(path.join(app, '_backup', 'V70', 'desktop-bridge.js'), 'utf8') === 'ancien bridge',
      'mise à jour : V71 installée sur place, ancienne version gardée dans _backup\\V70', JSON.stringify(u));
    ok(fs.readFileSync(path.join(app, 'engines', 'ppsspp', 'PPSSPPWindows64.exe'), 'utf8') === 'mon émulateur' && !fs.existsSync(path.join(games, 'x.iso')) && fs.existsSync(path.join(games, 'Final Fantasy VII', 'Final Fantasy VII.cue')),
      'mise à jour : émulateurs, jeux et sauvegardes jamais remplacés');
    r = await inbox.scan();
    ok(!fs.existsSync(path.join(dl, 'JARVIS_V71.zip')) && fs.existsSync(path.join(app, '_backup', 'JARVIS_V71.zip')) && !r.update && !fs.existsSync(path.join(app, '_update-tmp')), 'mise à jour : zip rangé, plus proposé, dossier temporaire supprimé');
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};

if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (l, w) => console.log(`  ○ ${l} (${w})`)).then(() => process.exit(f ? 1 : 0));
}
