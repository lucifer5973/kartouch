// Kartouch — V71 : téléchargements envoyés tout seuls dans Kartouch (utilisé par desktop-bridge.js).
//
// 1. Jeux : Kartouch regarde les dossiers de téléchargement (Téléchargements de Windows, dossier choisi dans
//    Chrome / Edge / Brave, et le dossier « JEUX A AJOUTER » de Kartouch). Un fichier de jeu terminé y est
//    proposé à l'interface, qui l'identifie ; s'il s'agit bien d'un jeu, il est DÉPLACÉ dans games\ et
//    ajouté à la bibliothèque. Tout ce qui n'est pas un jeu (programmes, documents, BIOS…) n'est jamais touché.
// 2. Mises à jour : un fichier JARVIS_Vxx.zip plus récent que la version en cours est proposé ; une fois
//    accepté, il est vérifié puis installé sur place. Les jeux, émulateurs, sauvegardes et le moteur Node
//    ne sont jamais remplacés ; les anciens fichiers sont gardés dans _backup\V<ancienne version>\.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

// Extensions de jeux acceptées seules (les .bin / .img seuls sont ignorés : ce sont souvent des BIOS).
const GAME_EXT = new Set(['nds', 'gba', 'gb', 'gbc', 'nes', 'sfc', 'smc', 'n64', 'z64', 'v64', 'iso', 'cso', 'chd', 'pbp',
  'cue', 'gdi', 'cdi', 'm3u', 'rvz', 'gcz', 'wia', 'wbfs', 'ciso', 'gcm', 'wud', 'wux', 'wua', '3ds', 'cci', 'cxi', 'cia', 'xex', 'sms', 'gg', 'sg', 'md', 'gen', 'smd', 'pce', 'a26', 'a78', 'ngp', 'ngc', 'ws', 'wsc', 'vb', 'vboy', 'adf', 'hdf', 'lha', 'd64', 't64', 'prg', 'crt', 'dosz']);
const ARCHIVE_EXT = new Set(['zip', '7z']);
// Une archive contenant un de ces fichiers n'est jamais prise pour un jeu.
const DANGER = /\.(exe|dll|msi|bat|cmd|ps1|vbs|js|jar|scr|com|lnk|apk|sh|py)$/i;
// V76/V106 : « Kartouch_Vxx.zip » (nom actuel), « Retrova_Vxx.zip » et « JARVIS_Vxx.zip » (anciens noms) sont reconnus.
const UPDATE_RE = /^(?:KARTOUCH|RETROVA|JARVIS)_V(\d+)(?:[_.](\d+))?\.zip$/i;
const PROTECT = new Set(['engines', 'games', 'saves', 'runtime', 'node_modules', '_backup', '_update-tmp', 'JEUX A AJOUTER']);
const INBOX_DIR_NAME = 'JEUX A AJOUTER';

const ext = n => (String(n).match(/\.([^.\\/]+)$/) || [, ''])[1].toLowerCase();
const parseVer = v => { const m = String(v).match(/(\d+)(?:[_.](\d+))?/); return m ? [Number(m[1]), Number(m[2] || 0)] : [0, 0]; };
const newer = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
function safeName(s) {
  let t = String(s || 'jeu').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(t)) t = '_' + t;
  return (t || 'jeu').slice(0, 150);
}
// Fichiers cités par un .cue / .gdi / .m3u (même règle que l'interface).
function refsOf(text, e) {
  const base = s => s.replace(/\\/g, '/').split('/').pop();
  const out = [];
  if (e === 'cue') for (const m of text.matchAll(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/gim)) out.push(base(m[1] || m[2]));
  else if (e === 'gdi') text.split(/\r?\n/).slice(1).forEach(l => { const m = l.match(/^\s*\d+\s+\d+\s+\d+\s+\d+\s+(?:"([^"]+)"|(\S+))/); if (m) out.push(base(m[1] || m[2])); });
  else if (e === 'm3u') text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).forEach(l => out.push(base(l)));
  return out;
}
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; if (out.length > 8e6) p.kill(); });
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', c => c === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} : code ${c} ${err.trim().slice(0, 200)}`)));
  });
}
const winTar = () => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
async function listArchive(abs) {
  if (process.platform === 'win32') return (await run(winTar(), ['-tf', abs])).split(/\r?\n/).filter(Boolean);
  if (/\.zip$/i.test(abs)) return (await run('unzip', ['-Z1', abs])).split(/\r?\n/).filter(Boolean);
  return (await run('7z', ['l', '-ba', '-slt', abs])).split(/\r?\n/).filter(l => l.startsWith('Path = ')).map(l => l.slice(7));
}
function extractTo(abs, dest) {
  if (process.platform === 'win32') return run(winTar(), ['-xf', abs, '-C', dest]);
  if (/\.zip$/i.test(abs)) return run('unzip', ['-q', '-o', abs, '-d', dest]);
  return run('7z', ['x', '-y', '-o' + dest, abs]);
}
async function moveFile(src, dest) {
  try { fs.renameSync(src, dest); }
  catch (e) {
    if (e.code !== 'EXDEV') throw e;
    // Autre disque (Téléchargements sur C:, Kartouch sur le SSD) : copie, vérification, puis suppression.
    await fs.promises.copyFile(src, dest + '.jarvis-part');
    if (fs.statSync(dest + '.jarvis-part').size !== fs.statSync(src).size) { fs.rmSync(dest + '.jarvis-part', { force: true }); throw new Error('copie incomplète (disque plein ?)'); }
    fs.renameSync(dest + '.jarvis-part', dest);
    fs.rmSync(src, { force: true });
  }
}

class Inbox {
  // opts : { appRoot, gamesDir, version, home, localAppData, extraFolders } (home / localAppData : tests)
  constructor(opts) {
    this.root = opts.appRoot; this.games = opts.gamesDir; this.version = parseVer(opts.version);
    this.home = opts.home || process.env.USERPROFILE || process.env.HOME || '';
    this.local = opts.localAppData !== undefined ? opts.localAppData : (process.env.LOCALAPPDATA || '');
    this.extra = opts.extraFolders || [];
    this.stateFile = path.join(this.root, 'inbox-state.json');
    this.seen = new Map(); this.items = new Map();
    try { this.state = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); } catch (e) { this.state = {}; }
    this.state.ignored = this.state.ignored || {};
    // Fichiers déjà présents avant la 1re mise en route : proposés une fois, jamais déplacés sans accord.
    if (!this.state.since) { this.state.since = Date.now(); this.save(); }
    fs.mkdirSync(path.join(this.root, INBOX_DIR_NAME), { recursive: true });
  }
  save() { try { fs.writeFileSync(this.stateFile, JSON.stringify(this.state)); } catch (e) { } }

  // Dossier de téléchargement de Chrome, Edge et Brave (réglage « Emplacement » du navigateur).
  browserFolders() {
    const out = [];
    if (!this.local) return out;
    for (const b of [['Google', 'Chrome'], ['Microsoft', 'Edge'], ['BraveSoftware', 'Brave-Browser']]) {
      const ud = path.join(this.local, ...b, 'User Data');
      let profiles = [];
      try { profiles = fs.readdirSync(ud).filter(p => p === 'Default' || /^Profile \d+$/.test(p)); } catch (e) { continue; }
      for (const p of profiles) {
        try {
          const prefs = JSON.parse(fs.readFileSync(path.join(ud, p, 'Preferences'), 'utf8'));
          const d = prefs?.download?.default_directory;
          if (d) out.push(d);
        } catch (e) { }
      }
    }
    return out;
  }
  // Dossier Téléchargements de Windows, même s'il a été déplacé (ex. sur un autre disque).
  windowsDownloads() {
    if (this._winDl !== undefined) return this._winDl;
    this._winDl = null;
    if (process.platform === 'win32') {
      try {
        const out = require('child_process').execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', '{374DE290-123F-4565-9164-39C4925E467B}'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
        const m = out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/);
        if (m) this._winDl = m[1].trim().replace(/%([^%]+)%/g, (_, v) => process.env[v] || _);
      } catch (e) { }
    }
    return this._winDl;
  }
  folders() {
    const list = [path.join(this.root, INBOX_DIR_NAME), path.join(this.home, 'Downloads'), this.windowsDownloads(), ...this.browserFolders(), ...this.extra];
    const seen = new Set(), out = [];
    for (const f of list) {
      if (!f) continue;
      const r = path.resolve(f), k = r.toLowerCase();
      if (seen.has(k) || !fs.existsSync(r)) continue;
      // Jamais le dossier games\ lui-même, ni un dossier qui le contient (on ne déplace pas ce qui y est déjà).
      if (path.resolve(this.games).toLowerCase().startsWith(k + path.sep.toLowerCase()) || k === path.resolve(this.games).toLowerCase()) continue;
      seen.add(k); out.push(r);
    }
    return out;
  }

  // Un passage : fichiers terminés (taille et date inchangées depuis le passage précédent, plus de 2 s).
  async scan() {
    const now = Date.now(), live = new Set();
    let update = null;
    for (const dir of this.folders()) {
      let names = [];
      try { names = fs.readdirSync(dir); } catch (e) { continue; }
      for (const name of names) {
        const e = ext(name);
        const isUpdate = UPDATE_RE.test(name);
        if (!isUpdate && !GAME_EXT.has(e) && !ARCHIVE_EXT.has(e)) continue;
        const abs = path.join(dir, name);
        let st; try { st = fs.statSync(abs); } catch (x) { continue; }
        if (!st.isFile() || !st.size) continue;
        const key = abs.toLowerCase(); live.add(key);
        const prev = this.seen.get(key);
        this.seen.set(key, { size: st.size, mtime: st.mtimeMs });
        if (!prev || prev.size !== st.size || prev.mtime !== st.mtimeMs || now - st.mtimeMs < 2000) continue;
        const id = crypto.createHash('sha1').update(key + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 16);
        if (this.state.ignored[id]) continue;
        if (isUpdate) {
          const v = parseVer(name.match(UPDATE_RE).slice(1).filter(Boolean).join('_'));
          if (newer(v, this.version) && (!update || newer(v, update.ver))) update = { id, name, abs, size: st.size, folder: dir, ver: v, version: v[1] ? `${v[0]}_${v[1]}` : String(v[0]) };
          continue;
        }
        if (this.items.has(id)) { live.add(id); continue; }
        const item = { id, name, abs, size: st.size, folder: dir, kind: ARCHIVE_EXT.has(e) ? 'archive' : 'file', refs: [], old: st.mtimeMs < this.state.since };
        try {
          if (item.kind === 'archive') {
            const entries = await listArchive(abs);
            if (entries.some(n => DANGER.test(n)) || !entries.some(n => GAME_EXT.has(ext(n)))) { this.ignore(id); continue; }
          } else if (['cue', 'gdi', 'm3u'].includes(e) && st.size < 1e6) {
            item.refs = refsOf(fs.readFileSync(abs, 'latin1'), e);
          }
        } catch (x) { continue; }
        this.items.set(id, item);
      }
    }
    for (const [id, it] of this.items) if (!live.has(it.abs.toLowerCase())) this.items.delete(id);
    for (const k of [...this.seen.keys()]) if (!live.has(k)) this.seen.delete(k);
    this.update = update;
    return { folders: this.folders(), items: [...this.items.values()].map(({ abs, ...x }) => x), update: update && { id: update.id, name: update.name, version: update.version, size: update.size, folder: update.folder } };
  }
  ignore(id) { this.state.ignored[id] = Date.now(); this.items.delete(id); this.save(); }

  // Lecture de quelques octets (identification par l'interface). ref = index d'un fichier cité par un .cue.
  peek(id, offset, length, ref) {
    const it = this.items.get(id); if (!it) throw Object.assign(new Error('Fichier introuvable.'), { status: 404 });
    let abs = it.abs;
    if (ref !== null && ref !== undefined && ref !== '') { const r = it.refs[Number(ref)]; if (!r) throw Object.assign(new Error('Fichier cité introuvable.'), { status: 404 }); abs = path.join(path.dirname(it.abs), path.basename(r)); }
    const size = fs.statSync(abs).size;
    let data = Buffer.alloc(0);
    length = Math.min(65536, Math.max(0, Number(length) || 0)); offset = Math.max(0, Number(offset) || 0);
    if (length && offset < size) {
      const fd = fs.openSync(abs, 'r');
      try { const b = Buffer.alloc(Math.min(length, size - offset)); data = b.subarray(0, fs.readSync(fd, b, 0, b.length, offset)); } finally { fs.closeSync(fd); }
    }
    return { size, name: path.basename(abs), data: data.toString('base64') };
  }

  // Déplace le jeu (et les pistes citées par un .cue / .gdi / .m3u) dans games\<nom>\.
  async take(id) {
    const it = this.items.get(id); if (!it) throw Object.assign(new Error('Ce fichier n’est plus dans le dossier de téléchargement.'), { status: 404 });
    const src = path.dirname(it.abs);
    const files = [it.name];
    const addRefs = (name, depth) => {
      const e = ext(name); if (!['cue', 'gdi', 'm3u'].includes(e) || depth > 2) return;
      let refs; try { refs = refsOf(fs.readFileSync(path.join(src, name), 'latin1'), e); } catch (x) { refs = []; }
      for (const r of refs) { if (!files.includes(r)) { files.push(r); addRefs(r, depth + 1); } }
    };
    addRefs(it.name, 0);
    const missing = files.filter(f => !fs.existsSync(path.join(src, f)));
    if (missing.length) throw Object.assign(new Error('Fichiers du jeu encore manquants : ' + missing.slice(0, 4).join(', ')), { status: 409 });
    const stem = it.name.replace(/\.[^.]+$/, '');
    let folder = safeName(stem), n = 2;
    while (fs.existsSync(path.join(this.games, folder)) && !files.every(f => { try { return fs.statSync(path.join(this.games, folder, safeName(f))).size === fs.statSync(path.join(src, f)).size; } catch (x) { return false; } })) folder = safeName(stem) + ` (${n++})`;
    const destDir = path.join(this.games, folder);
    fs.mkdirSync(destDir, { recursive: true });
    for (const f of files) {
      const d = path.join(destDir, safeName(f));
      if (fs.existsSync(d) && fs.statSync(d).size === fs.statSync(path.join(src, f)).size) { fs.rmSync(path.join(src, f), { force: true }); continue; }
      await moveFile(path.join(src, f), d);
    }
    this.items.delete(id);
    const rel = (folder + '/' + safeName(it.name));
    return { path: rel, size: fs.statSync(path.join(destDir, safeName(it.name))).size, files: files.map(f => folder + '/' + safeName(f)), from: it.folder };
  }

  // Mise à jour de Kartouch à partir d'un JARVIS_Vxx.zip trouvé dans les téléchargements.
  async applyUpdate(id) {
    const u = this.update;
    if (!u || u.id !== id || !fs.existsSync(u.abs)) throw Object.assign(new Error('Mise à jour introuvable (fichier déplacé ?).'), { status: 404 });
    const entries = (await listArchive(u.abs)).map(e => e.replace(/\\/g, '/'));
    const top = (entries[0] || '').split('/')[0];
    const bad = !/^(?:KARTOUCH|RETROVA|JARVIS)_V\d+/i.test(top) || entries.some(e => e.split('/')[0] !== top || e.startsWith('/') || /^[a-z]:/i.test(e) || e.split('/').includes('..'));
    for (const need of ['desktop-bridge.js', 'www/js/config.js', 'start-jarvis-pc.bat'])
      if (bad || !entries.includes(top + '/' + need)) throw Object.assign(new Error('Ce fichier n’est pas une version de Kartouch valide.'), { status: 400 });
    const tmp = path.join(this.root, '_update-tmp');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    try {
      await extractTo(u.abs, tmp);
      const src = path.join(tmp, top);
      const cfg = fs.readFileSync(path.join(src, 'www', 'js', 'config.js'), 'utf8');
      const v = parseVer((cfg.match(/version:\s*'([^']+)'/) || [])[1]);
      if (!newer(v, this.version)) throw Object.assign(new Error('Cette version n’est pas plus récente que celle installée.'), { status: 400 });
      const from = this.version[1] ? `${this.version[0]}_${this.version[1]}` : String(this.version[0]);
      const backup = path.join(this.root, '_backup', 'V' + from);
      const list = [];
      const walk = d => { for (const f of fs.readdirSync(d)) { const a = path.join(d, f), st = fs.lstatSync(a); if (st.isSymbolicLink()) continue; if (st.isDirectory()) walk(a); else list.push(path.relative(src, a)); } };
      walk(src);
      let changed = 0;
      for (const rel of list) {
        const parts = rel.split(path.sep);
        if (PROTECT.has(parts[0]) || rel === 'engines.json' || rel === 'inbox-state.json' || (parts[0] === 'cloud' && parts[1] === 'secrets')) continue;
        const dest = path.join(this.root, rel), from_ = path.join(src, rel);
        const old = fs.existsSync(dest) ? fs.readFileSync(dest) : null, neu = fs.readFileSync(from_);
        if (old && old.equals(neu)) continue;
        if (old) { fs.mkdirSync(path.dirname(path.join(backup, rel)), { recursive: true }); fs.writeFileSync(path.join(backup, rel), old); }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, neu);
        changed++;
      }
      fs.mkdirSync(path.join(this.root, '_backup'), { recursive: true });
      try { await moveFile(u.abs, path.join(this.root, '_backup', path.basename(u.abs))); } catch (e) { this.ignore(u.id); }
      this.update = null;
      const to = v[1] ? `${v[0]}_${v[1]}` : String(v[0]);
      this.version = v;
      return { from, to, changed, backup };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
}

module.exports = { Inbox, INBOX_DIR_NAME, refsOf, parseVer };
