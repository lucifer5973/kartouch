// Kartouch — installation automatique des émulateurs PC (utilisé par desktop-bridge.js).
//
// Le joueur ne télécharge rien lui-même : quand un jeu demande un émulateur absent, le bridge récupère
// la dernière version Windows officielle, sur le site ou le GitHub du projet, et la décompresse dans
// engines\<id>\. Kartouch ne redistribue aucun émulateur et ne télécharge jamais de BIOS ni de jeu.
//
// Sécurité : HTTPS uniquement, liste blanche d'hôtes à chaque redirection, décompression dans un dossier
// temporaire, liens symboliques supprimés, aucun fichier ne peut sortir du dossier de l'émulateur.
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Sources officielles. github = dernière version publiée (API GitHub), page = lien trouvé sur la page
// de téléchargement officielle, url = adresse fixe « toujours la dernière » fournie par le projet.
// V124 — 3DS (Azahar) et Wii U (Cemu) ne sont plus installés automatiquement : consoles Nintendo récentes, jeux
// chiffrés, et l'émulation 3DS a déjà été arrêtée une fois (Citra, 2024). Kartouch les lance si le joueur les a
// installés lui-même, mais ne les télécharge plus et n'en fait pas la promotion.
// V125 — DuckStation (PS1) non plus : sa licence (CC BY-NC-ND 4.0) interdit l'usage commercial, et Kartouch vend
// Premium. Les jeux PS1 tournent dans Kartouch (cœur libre PCSX ReARMed) ; DuckStation reste lancé si le joueur
// l'a installé lui-même.
const NO_AUTO_INSTALL = new Set(['azahar', 'cemu', 'duckstation']);
const CATALOG = {
  ppsspp:      { source: 'page', page: 'https://www.ppsspp.org/download', link: /\/files\/(\d+_\d+(?:_\d+)?)\/ppsspp_win\.zip/,
                 build: m => `https://www.ppsspp.org/files/${m[1]}/ppsspp_win.zip`, fallback: 'https://www.ppsspp.org/files/1_19_3/ppsspp_win.zip', home: 'ppsspp.org', license: 'GPL-2.0' },
  pcsx2:       { source: 'github', repo: 'PCSX2/pcsx2', asset: /windows-x64-Qt\.7z$/i, vc: true, home: 'pcsx2.net', license: 'GPL-3.0' },
  dolphin:     { source: 'page', page: 'https://dolphin-emu.org/download/', link: /https:\/\/dl(?:-mirror)?\.dolphin-emu\.org\/releases\/[^"'\s<>]+?-x64\.7z/i, build: m => m[0], vc: true, home: 'dolphin-emu.org', license: 'GPL-2.0' },
  flycast:     { source: 'github', repo: 'flyinghead/flycast', asset: /flycast-win64[^/]*\.zip$/i, home: 'github.com/flyinghead/flycast', license: 'GPL-2.0' },
  xemu:        { source: 'github', repo: 'xemu-project/xemu', asset: /win[^/]*x86_64[^/]*\.zip$/i, exclude: /debug|pdb|symbol/i, home: 'xemu.app', license: 'GPL-2.0' },
  xenia:       { source: 'github', repo: 'xenia-canary/xenia-canary-releases', asset: /xenia_canary[^/]*windows[^/]*\.(zip|7z)$/i, vc: true, home: 'xenia.jp', license: 'BSD-3-Clause',
                 fallback: 'https://github.com/xenia-canary/xenia-canary-releases/releases/latest/download/xenia_canary_windows.zip' },
  vita3k:      { source: 'url', url: 'https://github.com/Vita3K/Vita3K/releases/download/continuous/windows-latest.zip', vc: true, home: 'vita3k.org', license: 'GPL-2.0' },
  rpcs3:       { source: 'github', repo: 'RPCS3/rpcs3-binaries-win', asset: /_win64\.7z$/i, vc: true, home: 'rpcs3.net', license: 'GPL-2.0' },
  melonds:     { source: 'github', repo: 'melonDS-emu/melonDS', asset: /melonDS[^/]*windows[^/]*x86_64[^/]*\.zip$/i, home: 'melonds.kuribo64.net', license: 'GPL-3.0' },
  // V93 — Sega 8/16 bits
  gearsystem:  { source: 'github', repo: 'drhelius/Gearsystem', asset: /win[^/]*\.zip$/i, exclude: /arm|debug|libretro|symbols/i, home: 'github.com/drhelius/Gearsystem', license: 'GPL-3.0' },
  clownmdemu:  { source: 'github', repo: 'Clownacy/clownmdemu-frontend', asset: /win[^/]*\.zip$/i, exclude: /arm|debug|32/i, home: 'github.com/Clownacy/clownmdemu-frontend', license: 'AGPL-3.0' },
  // V70 — Play! : PS2 sans BIOS (BIOS « HLE » intégré). Programme d'installation officiel (NSIS) lancé en
  // silencieux vers engines\play\ ; la dernière version stable est le plus grand dossier de purei.org.
  play:        { source: 'page', page: 'https://purei.org/downloads/play/stable/', link: /href="(\d+)\.(\d+)\/"/g, latest: true,
                 build: m => `https://purei.org/downloads/play/stable/${m[1]}.${m[2]}/Play-x86-64.exe`,
                 fallback: 'https://purei.org/downloads/play/stable/0.72/Play-x86-64.exe', setup: 'nsis', vc: true, home: 'purei.org', license: 'BSD-2-Clause' }
};
// Mode portable : réglages, sauvegardes et BIOS rangés à côté de l'émulateur (dossier Kartouch, donc sur le SSD
// si Kartouch y est), au lieu de Documents / AppData. Méthodes officielles de chaque émulateur.
const PORTABLE = {
  pcsx2: { file: 'portable.ini' },        // PCSX2 : portable.ini (ou portable.txt) à côté de l'exécutable
  duckstation: { file: 'portable.txt' },  // DuckStation : portable.txt
  dolphin: { file: 'portable.txt' },      // Dolphin : portable.txt → dossier User à côté de Dolphin.exe
  azahar: { dir: 'user' },                // Azahar (Citra) : dossier « user »
  cemu: { dir: 'portable' },              // Cemu 2.x : dossier « portable »
  ppsspp: { removeFile: 'installed.txt' } // PPSSPP : sans installed.txt, tout va dans « memstick » à côté
};
function makePortable(engine, exeDir) {
  const p = PORTABLE[engine]; if (!p || !exeDir) return false;
  try {
    if (p.file && !fs.existsSync(path.join(exeDir, p.file))) fs.writeFileSync(path.join(exeDir, p.file), '');
    if (p.dir) fs.mkdirSync(path.join(exeDir, p.dir), { recursive: true });
    if (p.removeFile) fs.rmSync(path.join(exeDir, p.removeFile), { force: true });
    return true;
  } catch (e) { return false; }
}

const TOOL_7Z = 'https://www.7-zip.org/a/7zr.exe';               // décompresseur .7z officiel (≈ 600 Ko)
const VC_REDIST = 'https://aka.ms/vs/17/release/vc_redist.x64.exe'; // bibliothèques Microsoft Visual C++

const HOSTS = new Set(['github.com', 'api.github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com',
  'www.ppsspp.org', 'ppsspp.org', 'dolphin-emu.org', 'dl.dolphin-emu.org', 'dl-mirror.dolphin-emu.org',
  'www.7-zip.org', '7-zip.org', 'aka.ms', 'download.visualstudio.microsoft.com',
  'raw.githubusercontent.com', // base de compatibilité PS2 de PCSX2 (GameIndex.yaml)
  'purei.org', 'www.purei.org']); // Play! (PS2 sans BIOS)

class Installer {
  // root : dossier de Kartouch ; exeNames : { id: [noms d'exécutables] } (venant de desktop-bridge.js)
  // test : { hosts, http } pour les tests automatiques uniquement (serveurs locaux simulés).
  constructor(root, exeNames, test = {}) {
    this.root = root; this.exeNames = exeNames; this.jobs = new Map();
    this.hosts = new Set([...HOSTS, ...(test.hosts || [])]);
    this.allowHttp = !!test.http;
    this.catalog = test.catalog ? { ...(test.catalogOnly ? {} : CATALOG), ...test.catalog } : CATALOG;
    this.win = test.win !== undefined ? test.win : process.platform === 'win32';
    this.githubApi = test.githubApi || 'https://api.github.com';
    this.log = test.quiet ? () => { } : (...a) => console.log(...a);
  }
  installable(id) { return !!this.catalog[id]; }
  info(id) { const c = this.catalog[id]; return c ? { home: c.home, license: c.license } : null; }
  status(id) { return this.jobs.get(id) || { engine: id, state: 'idle' }; }

  // Lance l'installation en arrière-plan (une seule à la fois par émulateur) et renvoie l'état.
  start(id) {
    if (!this.catalog[id]) throw Object.assign(new Error('Installation automatique non disponible pour ' + id), { code: 'NOT_INSTALLABLE' });
    const cur = this.jobs.get(id);
    if (cur && !['done', 'error'].includes(cur.state)) return cur;
    const job = { engine: id, state: 'resolving', received: 0, total: 0, startedAt: Date.now() };
    this.jobs.set(id, job);
    this.run(id, job).catch(e => {
      job.state = 'error'; job.error = e.message;
      fs.rmSync(path.join(this.root, 'engines', id + '.jarvis-tmp'), { recursive: true, force: true });
      this.log(`[install] ${id} : échec — ${e.message}`);
    });
    return job;
  }

  async run(id, job) {
    const def = this.catalog[id];
    const engines = path.join(this.root, 'engines');
    const dl = path.join(engines, '_downloads');
    fs.mkdirSync(dl, { recursive: true });
    const url = await this.resolve(def);
    job.url = url; job.state = 'downloading';
    this.log(`[install] ${id} ← ${url}`);
    const archive = path.join(dl, id + (def.setup === 'nsis' ? '.exe' : /\.7z(\?|$)/i.test(url) ? '.7z' : '.zip'));
    try { await this.download(url, archive, (r, t) => { job.received = r; job.total = t; }); }
    catch (e) {
      // Version trouvée mais fichier absent (ex. dossier en cours de mise en ligne) : version connue de secours.
      if (!def.fallback || def.fallback === url || !/HTTP 404/.test(e.message)) throw e;
      job.url = def.fallback; this.log(`[install] ${id} ← ${def.fallback} (secours)`);
      await this.download(def.fallback, archive, (r, t) => { job.received = r; job.total = t; });
    }

    job.state = 'extracting';
    const tmp = path.join(engines, id + '.jarvis-tmp');
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    if (def.setup === 'nsis') await this.installNsis(archive, tmp); else await this.extract(archive, tmp);
    sanitize(tmp);
    const exe = findIn(tmp, this.exeNames[id] || []);
    if (!exe) throw new Error('Archive téléchargée, mais l’exécutable de l’émulateur est introuvable dedans.');
    // Remplace l'ancienne version (les réglages des émulateurs sont rangés ailleurs, dans Documents/AppData,
    // sauf mode « portable » : on garde alors les dossiers de données existants).
    const dest = path.join(engines, id);
    if (fs.existsSync(dest)) {
      const old = dest + '.old-' + Date.now();
      fs.renameSync(dest, old);
      for (const keep of ['bios', 'memcards', 'inis', 'User', 'user', 'portable', 'memstick', 'portable.txt', 'portable.ini', 'settings.ini', 'savedata', 'sstates', 'savestates', 'cheats', 'covers']) {
        const src = path.join(old, keep);
        if (fs.existsSync(src)) try { fs.renameSync(src, path.join(tmp, path.relative(tmp, path.dirname(exe)), keep)); } catch (e) { }
      }
      fs.rmSync(old, { recursive: true, force: true });
    }
    fs.renameSync(tmp, dest);
    makePortable(id, path.join(dest, path.relative(tmp, path.dirname(exe))));
    fs.rmSync(archive, { force: true });

    if (def.vc && this.win && !hasVcRuntime()) {
      job.state = 'runtime';
      try { await this.installVc(dl); } catch (e) { job.warning = 'Bibliothèques Microsoft Visual C++ non installées : ' + e.message; }
    }
    job.path = path.join(dest, path.relative(tmp, exe));
    job.state = 'done'; job.finishedAt = Date.now();
    this.log(`[install] ${id} installé : ${job.path}`);
  }

  async resolve(def) {
    if (def.source === 'url') return def.url;
    if (def.source === 'github') {
      try {
        const rel = JSON.parse(await this.text(`${this.githubApi}/repos/${def.repo}/releases/latest`, { Accept: 'application/vnd.github+json' }));
        const a = (rel.assets || []).find(x => def.asset.test(x.name) && !(def.exclude && def.exclude.test(x.name)));
        if (a) return a.browser_download_url;
        if (def.fallback) return def.fallback;
        throw new Error(`aucun fichier Windows dans la dernière version de ${def.repo}`);
      } catch (e) { if (def.fallback) return def.fallback; throw e; }
    }
    if (def.source === 'page') {
      try {
        const html = await this.text(def.page);
        // latest : plusieurs versions listées → on prend la plus récente (numéros comparés, pas l'ordre de la page).
        const m = def.latest ? [...html.matchAll(def.link)].sort((a, b) => (+a[1] - +b[1]) || (+a[2] - +b[2])).pop() : html.match(def.link);
        if (m) return def.build(m);
      } catch (e) { if (!def.fallback) throw e; }
      if (def.fallback) return def.fallback;
      throw new Error('lien de téléchargement introuvable sur ' + def.page);
    }
    throw new Error('source inconnue');
  }

  request(url, headers, redirects = 0) {
    return new Promise((resolve, reject) => {
      let u;
      try { u = new URL(url); } catch (e) { return reject(new Error('Adresse invalide : ' + url)); }
      if (!(u.protocol === 'https:' || (this.allowHttp && u.protocol === 'http:'))) return reject(new Error('Téléchargement refusé (HTTPS obligatoire) : ' + u.host));
      if (!this.hosts.has(u.hostname) && !this.hosts.has(u.host)) return reject(new Error('Téléchargement refusé : ' + u.hostname + ' n’est pas une source officielle connue.'));
      const lib = u.protocol === 'https:' ? https : http;
      const req = lib.get(u, { headers: { 'User-Agent': 'Kartouch-Retro-Arcade', ...headers }, timeout: 30000 }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirects > 8) return reject(new Error('Trop de redirections.'));
          return resolve(this.request(new URL(res.headers.location, u).toString(), headers, redirects + 1));
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error(`Serveur ${u.hostname} : HTTP ${res.statusCode}` + (res.statusCode === 403 && u.hostname === 'api.github.com' ? ' (limite GitHub atteinte, réessaie dans une heure)' : ''))); }
        resolve(res);
      });
      req.on('timeout', () => req.destroy(new Error('Délai dépassé (connexion Internet ?)')));
      req.on('error', e => reject(new Error('Téléchargement impossible : ' + e.message)));
    });
  }
  async text(url, headers = {}) {
    const res = await this.request(url, headers);
    let s = ''; res.setEncoding('utf8');
    for await (const c of res) { s += c; if (s.length > 4e6) throw new Error('Réponse trop volumineuse.'); }
    return s;
  }
  async download(url, dest, progress) {
    const res = await this.request(url, {});
    const total = Number(res.headers['content-length']) || 0;
    if (total > 2 * 1024 ** 3) { res.destroy(); throw new Error('Fichier anormalement gros, téléchargement annulé.'); }
    const part = dest + '.part';
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(part);
      let got = 0;
      res.on('data', c => { got += c.length; progress(got, total); });
      res.on('error', reject); res.on('aborted', () => reject(new Error('Téléchargement interrompu.')));
      out.on('error', e => reject(new Error(e.code === 'ENOSPC' ? 'Disque plein.' : e.message)));
      out.on('finish', () => (total && got !== total) ? reject(new Error('Téléchargement incomplet.')) : resolve());
      res.pipe(out);
    });
    fs.renameSync(part, dest);
  }

  async extract(archive, dest) {
    if (/\.7z$/i.test(archive)) {
      if (!this.win) return run('7z', ['x', '-y', '-o' + dest, archive]);
      const tool = path.join(this.root, 'engines', '_tools', '7zr.exe');
      if (!fs.existsSync(tool)) { fs.mkdirSync(path.dirname(tool), { recursive: true }); await this.download(TOOL_7Z, tool, () => { }); }
      return run(tool, ['x', '-y', '-o' + dest, archive]);
    }
    if (this.win) return run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', archive, '-C', dest]);
    return run('unzip', ['-q', '-o', archive, '-d', dest]);
  }
  // Programme d'installation NSIS officiel : /S = silencieux, /D= dossier (doit être le dernier argument, sans
  // guillemets). Si Windows exige les droits administrateur, on relance via PowerShell (fenêtre d'autorisation).
  async installNsis(setup, dest) {
    if (!this.win) return run('sh', [setup, '/S', '/D=' + dest]); // tests automatiques (programme simulé)
    try { await run(setup, ['/S', '/D=' + dest], [0], { windowsVerbatimArguments: true }); }
    catch (e) {
      if (!/EACCES|740|EPERM|élévation|elevation/i.test(e.message)) throw e;
      const q = s => "'" + s.replace(/'/g, "''") + "'";
      await run('powershell.exe', ['-NoProfile', '-Command',
        `$p = Start-Process -FilePath ${q(setup)} -ArgumentList ${q('/S /D=' + dest)} -Verb RunAs -Wait -PassThru; exit $p.ExitCode`]);
    }
  }
  async installVc(dir) {
    const exe = path.join(dir, 'vc_redist.x64.exe');
    await this.download(VC_REDIST, exe, () => { });
    // /passive : barre de progression Microsoft, sans question (Windows demande l'autorisation administrateur).
    await run(exe, ['/install', '/passive', '/norestart'], [0, 1638, 3010]);
    fs.rmSync(exe, { force: true });
  }
}

function run(cmd, args, okCodes = [0], opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, ...opts });
    let err = ''; p.stderr.on('data', d => { err += d; });
    p.on('error', e => reject(new Error(`${path.basename(cmd)} : ${e.message}`)));
    p.on('close', code => okCodes.includes(code) ? resolve() : reject(new Error(`${path.basename(cmd)} a échoué (code ${code}) ${err.trim().slice(0, 200)}`)));
  });
}
// Supprime les liens symboliques et vérifie que rien n'est sorti du dossier.
function sanitize(dir) {
  const root = path.resolve(dir) + path.sep;
  const walk = d => {
    for (const f of fs.readdirSync(d)) {
      const a = path.join(d, f), st = fs.lstatSync(a);
      if (!path.resolve(a).startsWith(root)) throw new Error('Archive suspecte refusée.');
      if (st.isSymbolicLink()) fs.unlinkSync(a); else if (st.isDirectory()) walk(a);
    }
  };
  walk(dir);
}
function findIn(dir, names, depth = 0) {
  const lower = names.map(n => n.toLowerCase());
  let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return null; }
  for (const e of entries) if (e.isFile() && lower.includes(e.name.toLowerCase())) return path.join(dir, e.name);
  if (depth >= 3) return null;
  for (const e of entries) if (e.isDirectory() && !e.name.startsWith('_')) { const r = findIn(path.join(dir, e.name), names, depth + 1); if (r) return r; }
  return null;
}
function hasVcRuntime() {
  const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  return ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll'].every(f => fs.existsSync(path.join(sys, f)));
}

module.exports = { Installer, CATALOG, findIn, makePortable, PORTABLE, NO_AUTO_INSTALL };
