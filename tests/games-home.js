'use strict';
// V100 — dossier de jeux unique et permanent (games-home.js).
const fs = require('fs'), os = require('os'), path = require('path');
const { gamesHome, gatherGames, README } = require('../games-home');
module.exports = async (ok) => {
  // Emplacement : disque de Windows → dossier personnel ; autre disque (SSD) → racine de ce disque.
  const env = { SystemDrive: 'C:' };
  ok(gamesHome({ appRoot: 'C:\\Users\\Aaron\\Downloads\\Kartouch_V100', env, home: 'C:\\Users\\Aaron', platform: 'win32' }) === 'C:\\Users\\Aaron\\Kartouch Jeux'
    && gamesHome({ appRoot: 'E:\\Kartouch_V100', env, home: 'C:\\Users\\Aaron', platform: 'win32' }) === 'E:\\Kartouch Jeux'
    && gamesHome({ appRoot: 'e:\\Jeux\\Kartouch_V100', env, home: 'C:\\Users\\Aaron', platform: 'win32' }) === 'E:\\Kartouch Jeux',
    'jeux : un seul dossier « Kartouch Jeux » pour toutes les versions (sur le SSD si Kartouch y est) (V100)');

  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'retrova-games-'));
  try {
    const put = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
    const v99 = path.join(T, 'Kartouch_V99'), v95 = path.join(T, 'Retrova_V95', 'Retrova_V95'), app = path.join(T, 'Kartouch_V100'), target = path.join(T, 'home', 'Kartouch Jeux');
    put(path.join(v99, 'games', 'Pokemon Rouge Feu', 'Pokemon Rouge Feu.gba'), 'rom-99');
    put(path.join(v95, 'games', 'GT4', 'GT4.iso'), 'iso-95');
    put(path.join(app, 'games', 'Metroid', 'Metroid.gba'), 'rom-100');
    put(path.join(target, 'Metroid', 'Metroid.gba'), 'deja-la');           // déjà dans le dossier permanent
    put(path.join(T, 'Autre dossier', 'games', 'x.gba'), 'pas-retrova');   // dossier qui n'est pas une version de Kartouch
    put(path.join(v99, 'games', 'Pokemon Rouge Feu', 'Pokemon.gba.jarvis-part'), 'partiel');
    const oldHome = path.join(T, 'home', 'Retrova Jeux');                    // V106 : ancien dossier permanent
    put(path.join(oldHome, 'Zelda', 'Zelda.gba'), 'rom-retrova');
    put(path.join(oldHome, 'Metroid', 'Metroid.gba'), 'autre-copie');
    const r = await gatherGames({ appRoot: app, target });
    const rd = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
    ok(rd(path.join(target, 'Pokemon Rouge Feu', 'Pokemon Rouge Feu.gba')) === 'rom-99' && rd(path.join(target, 'GT4', 'GT4.iso')) === 'iso-95'
      && !fs.existsSync(path.join(v99, 'games', 'Pokemon Rouge Feu', 'Pokemon Rouge Feu.gba')) && r.moved.includes('Pokemon Rouge Feu/Pokemon Rouge Feu.gba'),
      'jeux : ceux des anciennes versions sont rangés dans le dossier permanent, même chemin (la bibliothèque les retrouve)', JSON.stringify(r));
    ok(rd(path.join(target, 'Metroid', 'Metroid.gba')) === 'deja-la' && rd(path.join(app, 'games', 'Metroid', 'Metroid.gba')) === 'rom-100',
      'jeux : un fichier déjà présent n’est jamais écrasé (l’autre copie reste à sa place)');
    ok(rd(path.join(T, 'Autre dossier', 'games', 'x.gba')) === 'pas-retrova' && rd(path.join(v99, 'games', 'Pokemon Rouge Feu', 'Pokemon.gba.jarvis-part')) === 'partiel',
      'jeux : les dossiers qui ne sont pas Kartouch et les téléchargements inachevés ne sont pas touchés');
    ok(rd(path.join(target, 'Zelda', 'Zelda.gba')) === 'rom-retrova' && !fs.existsSync(path.join(oldHome, 'Zelda', 'Zelda.gba'))
      && rd(path.join(oldHome, 'Metroid', 'Metroid.gba')) === 'autre-copie' && /Kartouch Jeux/.test(rd(path.join(oldHome, README)) || ''),
      'jeux : l’ancien dossier « Retrova Jeux » est vidé dans « Kartouch Jeux » sans rien écraser (V106)');
    ok(/Kartouch Jeux/.test(rd(path.join(v99, 'games', README)) || ''), 'jeux : un petit fichier dans l’ancien dossier dit où sont partis les jeux');
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok).then(() => process.exit(f ? 1 : 0));
}
