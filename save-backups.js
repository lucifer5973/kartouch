// Kartouch — V121 : copies de secours des sauvegardes (PC).
// Chaque export des sauvegardes du navigateur (saves\jarvis-saves.json) est aussi copié dans le dossier de jeux
// permanent (« Kartouch Jeux\.kartouch\sauvegardes ») : une copie par jour, les 14 derniers jours gardés.
// Ce dossier ne bouge pas quand le joueur installe une nouvelle version, même dans un autre dossier :
// si le dossier Kartouch n'a plus de sauvegardes, la plus récente copie de secours est rendue à la place.
// Une copie beaucoup plus petite que celle du jour (navigateur vidé ?) n'écrase jamais une bonne copie.
const fs = require('fs');
const path = require('path');

const KEEP_DAYS = 14;
const PREFIX = 'kartouch-saves-';

class SaveBackups {
  constructor(gamesDir) { this.dir = path.join(gamesDir, '.kartouch', 'sauvegardes'); }
  list() {
    try {
      return fs.readdirSync(this.dir).filter(f => f.startsWith(PREFIX) && f.endsWith('.json'))
        .map(f => { const st = fs.statSync(path.join(this.dir, f)); return { file: path.join(this.dir, f), name: f, size: st.size, mtime: st.mtimeMs }; })
        .sort((a, b) => b.mtime - a.mtime);
    } catch (e) { return []; }
  }
  latest() { return this.list()[0] || null; }
  // Après chaque export réussi.
  keep(savesFile, now = new Date()) {
    let st; try { st = fs.statSync(savesFile); } catch (e) { return null; }
    if (st.size < 20) return null;
    fs.mkdirSync(this.dir, { recursive: true });
    const day = now.toISOString().slice(0, 10);
    let dest = path.join(this.dir, PREFIX + day + '.json');
    try {
      const old = fs.statSync(dest);
      if (old.size > 50 * 1024 && st.size < old.size / 2) dest = path.join(this.dir, PREFIX + day + '-' + now.toISOString().slice(11, 16).replace(':', 'h') + '.json');
    } catch (e) {}
    const tmp = dest + '.part'; fs.copyFileSync(savesFile, tmp); fs.renameSync(tmp, dest);
    this.prune(now);
    return dest;
  }
  prune(now = new Date()) {
    const limit = now.getTime() - KEEP_DAYS * 86400e3;
    const all = this.list(); const biggest = all.reduce((m, x) => (!m || x.size > m.size ? x : m), null);
    for (const b of all) if (b.mtime < limit && b !== biggest && b !== all[0]) fs.rmSync(b.file, { force: true });
  }
}
module.exports = { SaveBackups };
