// Kartouch — V100 : un dossier de jeux UNIQUE et PERMANENT, en dehors des dossiers de version.
//
// Avant, chaque version (Kartouch_V94, V95…) avait son propre dossier games\ : en dézippant une nouvelle version
// dans un nouveau dossier, les jeux restaient dans l'ancien et devenaient « introuvables ».
// Maintenant :
//   - Kartouch sur le disque de Windows (C:)   → C:\Users\<toi>\Kartouch Jeux
//   - Kartouch sur un autre disque (SSD, clé)  → <ce disque>:\Kartouch Jeux  (les jeux suivent le SSD)
// Toutes les versions utilisent ce même dossier. Kartouch n'y efface jamais rien tout seul : seul le joueur supprime
// un jeu (bouton ✕ de la bibliothèque, avec confirmation).
// Au démarrage, les jeux restés dans games\ de cette version ou des anciennes versions posées à côté
// (Kartouch_Vxx, JARVIS_Vxx) y sont rangés, avec le même chemin : la bibliothèque les retrouve tels quels.
const fs = require('fs');
const path = require('path');

const FOLDER_NAME = 'Kartouch Jeux';
const VERSION_DIR = /^(kartouch|retrova|jarvis)[_ -]?v\d+/i;
// V106 : Retrova s'appelle maintenant Kartouch. L'ancien dossier permanent « Retrova Jeux » (à côté du nouveau)
// est vidé dans « Kartouch Jeux » comme les autres anciens dossiers : rien n'est perdu, rien n'est écrasé.
const OLD_FOLDER_NAMES = ['Retrova Jeux'];
const README = 'OU SONT MES JEUX.txt';

function gamesHome({ appRoot, env = process.env, home = require('os').homedir(), platform = process.platform }) {
  if (env.JARVIS_GAMES_DIR) return path.resolve(env.JARVIS_GAMES_DIR);
  const p = platform === 'win32' ? path.win32 : path;
  const appDrive = p.parse(p.resolve(appRoot)).root.toUpperCase();
  const sysDrive = platform === 'win32' ? ((env.SystemDrive || 'C:').toUpperCase() + '\\') : '/';
  if (appDrive && appDrive !== sysDrive) return p.join(appDrive, FOLDER_NAME);
  return p.join(home, FOLDER_NAME);
}

// Dossiers games\ à vider dans le dossier permanent : celui de cette version + ceux des versions voisines.
function oldGameDirs(appRoot, target) {
  const dirs = [path.join(appRoot, 'games')];
  for (const old of OLD_FOLDER_NAMES) dirs.push(path.join(path.dirname(path.resolve(target)), old));
  const parent = path.dirname(appRoot);
  try {
    for (const name of fs.readdirSync(parent)) {
      const d = path.join(parent, name);
      if (d === appRoot || !VERSION_DIR.test(name)) continue;
      // une archive dézippée crée souvent Kartouch_V98\Kartouch_V98\ : on regarde aussi un niveau plus bas
      for (const root of [d, path.join(d, name)]) dirs.push(path.join(root, 'games'));
    }
  } catch (e) { /* dossier parent illisible : on garde seulement celui-ci */ }
  const t = path.resolve(target);
  return [...new Set(dirs.map(x => path.resolve(x)))].filter(x => x !== t && !t.startsWith(x + path.sep) && fs.existsSync(x));
}

function listFiles(dir) {
  const out = [];
  const walk = d => {
    for (const f of fs.readdirSync(d)) {
      const a = path.join(d, f), st = fs.lstatSync(a);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(a);
      else if (f !== README && !f.endsWith('.jarvis-part')) out.push(path.relative(dir, a));
    }
  };
  walk(dir);
  return out;
}

async function moveFile(src, dest) {
  try { await fs.promises.rename(src, dest); return; }
  catch (e) { if (e.code !== 'EXDEV') throw e; }
  // autre disque : copie, vérification de la taille, puis suppression de l'original
  const part = dest + '.jarvis-part';
  await fs.promises.copyFile(src, part);
  if ((await fs.promises.stat(part)).size !== (await fs.promises.stat(src)).size) { await fs.promises.unlink(part).catch(() => {}); throw new Error('copie incomplète'); }
  await fs.promises.rename(part, dest);
  await fs.promises.unlink(src);
}

function removeEmptyDirs(dir, keepRoot) {
  for (const f of fs.readdirSync(dir)) { const a = path.join(dir, f); try { if (fs.lstatSync(a).isDirectory()) removeEmptyDirs(a, false); } catch (e) {} }
  if (!keepRoot) { try { if (!fs.readdirSync(dir).length) fs.rmdirSync(dir); } catch (e) {} }
}

// Range les jeux des anciens dossiers dans le dossier permanent. Un fichier déjà présent à l'arrivée n'est
// jamais écrasé : l'ancien reste où il est. Renvoie { moved: [chemins relatifs], kept: [...] }.
async function gatherGames({ appRoot, target, log = () => {} }) {
  fs.mkdirSync(target, { recursive: true });
  const moved = [], kept = [];
  for (const dir of oldGameDirs(appRoot, target)) {
    let files = [];
    try { files = listFiles(dir); } catch (e) { continue; }
    for (const rel of files) {
      const src = path.join(dir, rel), dest = path.join(target, rel);
      if (fs.existsSync(dest)) { kept.push(src); continue; }
      try { fs.mkdirSync(path.dirname(dest), { recursive: true }); await moveFile(src, dest); moved.push(rel.split(path.sep).join('/')); }
      catch (e) { kept.push(src); log(`${rel} : ${e.message}`); }
    }
    try {
      removeEmptyDirs(dir, true);
      fs.writeFileSync(path.join(dir, README), `Tes jeux Kartouch sont rangés ici, pour toutes les versions :\r\n${target}\r\n\r\nKartouch n'y efface jamais rien tout seul.\r\n`);
    } catch (e) {}
  }
  if (moved.length) log(`${moved.length} fichier(s) de jeu rangé(s) dans ${target}`);
  return { moved, kept };
}

module.exports = { gamesHome, oldGameDirs, gatherGames, FOLDER_NAME, OLD_FOLDER_NAMES, README };
