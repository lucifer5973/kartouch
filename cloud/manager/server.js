// JARVIS Cloud — gestionnaire de sessions de jeu en streaming. Node.js 22+, aucune dépendance.
//
// Pour chaque partie : le jeu envoyé par le joueur est placé dans un dossier de session, un conteneur
// « jarvis-cloud-emulators » (Selkies + émulateur) est démarré avec ce jeu en lecture seule, et l'image
// est relayée au navigateur via /play/<session>/<secret>/ (HTTP + WebSocket). À la fin de la session,
// le conteneur et le jeu sont supprimés. Seuls les réglages et sauvegardes du joueur sont conservés.
//
// Variables d'environnement (voir cloud/README.md) :
//   PORT=8090  DOCKER_SOCKET=/var/run/docker.sock  IMAGE=jarvis-cloud-emulators:latest  NETWORK=jarvis-cloud
//   DATA_DIR=/srv/jarvis-cloud   MAX_SESSIONS=4   MAX_UPLOAD_GB=10   SESSION_MAX_MINUTES=180   IDLE_MINUTES=10
//   ACCESS_KEYS="alice:clé1,bob:clé2:5"  (accès par clé ; 3e champ = heures par mois, absent = illimité)
//   GOOGLE_SERVICE_ACCOUNT_FILE=…  CLOUD_PRODUCTS="jarvis_cloud_monthly:20"  (abonnement Google Play : heures par période)
//   ADMIN_KEY=…  (statistiques : GET /api/admin/stats)
//   ALLOWED_ORIGINS="https://localhost,http://127.0.0.1:17839,null"   PUBLIC_URL=https://cloud.exemple.com
//   CONTAINER_PORT=3000  CONTAINER_MEMORY_GB=6  CONTAINER_CPUS=4  GPU=none|dri|nvidia
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);
const CFG = {
  port: Number(env('PORT', 8090)),
  socket: env('DOCKER_SOCKET', '/var/run/docker.sock'),
  image: env('IMAGE', 'jarvis-cloud-emulators:latest'),
  network: env('NETWORK', 'jarvis-cloud'),
  dataDir: path.resolve(env('DATA_DIR', '/srv/jarvis-cloud')),
  maxSessions: Number(env('MAX_SESSIONS', 4)),
  maxUpload: Number(env('MAX_UPLOAD_GB', 10)) * 1024 ** 3,
  sessionMaxMs: Number(env('SESSION_MAX_MINUTES', 180)) * 60000,
  idleMs: Number(env('IDLE_MINUTES', 10)) * 60000,
  origins: env('ALLOWED_ORIGINS', 'https://localhost,http://localhost,http://127.0.0.1:17839,null').split(',').map(s => s.trim()),
  publicUrl: env('PUBLIC_URL', ''),
  containerPort: Number(env('CONTAINER_PORT', 3000)),
  memory: Number(env('CONTAINER_MEMORY_GB', 6)) * 1024 ** 3,
  cpus: Number(env('CONTAINER_CPUS', 4)),
  gpu: env('GPU', 'none'),
  adminKey: env('ADMIN_KEY', ''),
  // Abonnements donnant accès au cloud, avec leur nombre d'heures par période de facturation.
  products: new Map(env('CLOUD_PRODUCTS', 'jarvis_cloud_monthly:20').split(',').map(x => x.trim().split(':')).filter(x => x[0]).map(([id, h]) => [id, Number(h) || 20]))
};

// Émulateurs disponibles dans l'image. Clé = moteur demandé par JARVIS (routing.js).
// Uniquement des émulateurs dont la licence autorise un service commercial (pas de Snes9x, Genesis Plus GX,
// DuckStation…). Xbox, Xbox 360, Wii U, PS3, 3DS et Vita ne sont pas proposés en cloud.
const ENGINES = {
  ppsspp:       { run: 'retroarch:ppsspp',               label: 'PSP',            exts: ['iso', 'cso', 'pbp', 'chd'] },
  duckstation:  { run: 'retroarch:pcsx_rearmed',         label: 'PlayStation 1',  exts: ['cue', 'bin', 'img', 'chd', 'pbp', 'm3u', 'iso'] },
  pcsx_rearmed: { run: 'retroarch:pcsx_rearmed',         label: 'PlayStation 1',  exts: ['cue', 'bin', 'img', 'chd', 'pbp', 'm3u', 'iso'] },
  pcsx2:        { run: 'pcsx2',                          label: 'PlayStation 2',  exts: ['iso', 'chd', 'cso', 'bin', 'cue'] },
  dolphin:      { run: 'dolphin',                        label: 'GameCube / Wii', exts: ['iso', 'gcm', 'gcz', 'rvz', 'wia', 'wbfs', 'ciso'] },
  flycast:      { run: 'retroarch:flycast',              label: 'Dreamcast',      exts: ['gdi', 'cdi', 'chd'] },
  parallel_n64: { run: 'retroarch:mupen64plus_next',     label: 'Nintendo 64',    exts: ['n64', 'z64', 'v64'] },
  desmume:      { run: 'retroarch:melonds',              label: 'Nintendo DS',    exts: ['nds'] },
  melonds:      { run: 'retroarch:melonds',              label: 'Nintendo DS',    exts: ['nds'] },
  mgba:         { run: 'retroarch:mgba',                 label: 'Game Boy Advance', exts: ['gba'] },
  gambatte:     { run: 'retroarch:gambatte',             label: 'Game Boy',       exts: ['gb', 'gbc'] },
  nestopia:     { run: 'retroarch:fceumm',               label: 'NES',            exts: ['nes'] },
  snes9x:       { run: 'retroarch:bsnes',                label: 'Super Nintendo', exts: ['sfc', 'smc'] }
};

const sessions = new Map(); // id → session

// ---------- utilitaires ----------
const log = (...a) => console.log(new Date().toISOString(), ...a);
const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
function safeName(n) {
  const b = path.basename(String(n || '')).replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').replace(/^\.+/, '').slice(0, 150);
  return b || null;
}
function extOf(n) { return (String(n).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase(); }
function rmrf(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { } }

// ---------- API Docker (socket Unix, sans dépendance) ----------
function docker(method, p, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ socketPath: CFG.socket, method, path: p, headers: { 'Content-Type': 'application/json', ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } }, res => {
      let s = '';
      res.on('data', c => s += c);
      res.on('end', () => {
        let j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = { raw: s }; }
        if (res.statusCode >= 400) return reject(Object.assign(new Error(`Docker ${method} ${p} → ${res.statusCode} ${j?.message || ''}`), { status: res.statusCode }));
        resolve(j);
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function ensureNetwork() {
  try { await docker('GET', `/networks/${CFG.network}`); }
  catch (e) { if (e.status !== 404) throw e; await docker('POST', '/networks/create', { Name: CFG.network, Driver: 'bridge', Internal: true }); /* Internal : pas d'accès Internet */ log('Réseau créé :', CFG.network); }
}

function userDirs(uid) {
  const base = path.join(CFG.dataDir, 'users', uid);
  const dirs = { config: path.join(base, 'config'), bios: path.join(base, 'bios') };
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  return dirs;
}

async function startContainer(s) {
  const u = userDirs(s.uid);
  const devices = CFG.gpu === 'dri' ? [{ PathOnHost: '/dev/dri', PathInContainer: '/dev/dri', CgroupPermissions: 'rwm' }] : [];
  const deviceRequests = CFG.gpu === 'nvidia' ? [{ Driver: 'nvidia', Count: 1, Capabilities: [['gpu']] }] : [];
  const created = await docker('POST', `/containers/create?name=jarvis-${s.id}`, {
    Image: CFG.image,
    Env: [
      `JARVIS_ENGINE=${s.run}`, `JARVIS_GAME=/game/${s.main}`, `JARVIS_SESSION=${s.id}`, `TITLE=JARVIS Cloud`, `SELKIES_UI_TITLE=JARVIS Cloud — ${s.label}`,
      `SUBFOLDER=${s.prefix}`, 'PIXELFLUX_WAYLAND=false', 'HARDEN_DESKTOP=true', 'SELKIES_FILE_TRANSFERS=none',
      'SELKIES_ENABLE_CLIPBOARD=false', 'NO_WEBCAM=true', 'PUID=1000', 'PGID=1000', 'TZ=Etc/UTC'
    ],
    Labels: { 'jarvis.cloud': '1', 'jarvis.session': s.id },
    HostConfig: {
      NetworkMode: CFG.network,
      Binds: [`${s.dir}:/game:ro`, `${u.config}:/config`, `${u.bios}:/bios:ro`],
      Memory: CFG.memory, NanoCpus: Math.round(CFG.cpus * 1e9), PidsLimit: 1024,
      ShmSize: 1024 ** 3, Devices: devices, DeviceRequests: deviceRequests,
      AutoRemove: true
    }
  });
  s.containerId = created.Id;
  await docker('POST', `/containers/${s.containerId}/start`);
  const info = await docker('GET', `/containers/${s.containerId}/json`);
  s.ip = info?.NetworkSettings?.Networks?.[CFG.network]?.IPAddress;
  if (!s.ip) throw new Error('Adresse du conteneur introuvable');
}

async function endSession(s, reason) {
  if (s.state === 'ended') return;
  if (s.state === 'ready') { account(s, Date.now()); saveUsage(s.uid, true); }
  s.state = 'ended'; s.endedAt = Date.now(); s.reason = reason;
  log(`Session ${s.id} terminée (${reason})`);
  if (s.containerId) {
    try { await docker('POST', `/containers/${s.containerId}/stop?t=5`); } catch (e) { }
    try { await docker('DELETE', `/containers/${s.containerId}?force=true`); } catch (e) { }
  }
  rmrf(s.dir); // le jeu du joueur n'est jamais conservé
  setTimeout(() => sessions.delete(s.id), 10 * 60000);
}

// Le conteneur est prêt quand l'interface Selkies répond.
function probe(s) {
  return new Promise(resolve => {
    const req = http.get({ host: s.ip, port: CFG.containerPort, path: s.prefix, timeout: 1500 }, res => { res.resume(); resolve(res.statusCode < 500); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// ---------- accès ----------
// Clé d'accès « nom:clé » (illimitée) ou « nom:clé:heures » (heures par mois civil).
const KEYS = new Map(env('ACCESS_KEYS', '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
  const [name, key, hours] = x.split(':');
  return [key || '', { name, hours: Number(hours) || 0 }];
}).filter(([k]) => k.length >= 8));
const subCache = new Map(); // empreinte du jeton → { user, until }
const monthKey = () => new Date().toISOString().slice(0, 7);
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
async function authenticate(req) {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) {
    const key = auth.slice(7).trim();
    for (const [k, v] of KEYS) if (safeEq(k, key)) return { uid: 'key-' + v.name.replace(/[^\w-]/g, '_'), hours: v.hours, period: monthKey(), renews: null };
  }
  // Abonnement JARVIS Cloud acheté sur Google Play : vérifié auprès de Google (cache 10 min).
  const product = String(req.headers['x-purchase-product'] || ''), token = String(req.headers['x-purchase-token'] || '');
  if (product && token && CFG.products.has(product) && process.env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    const h = sha(product + ':' + token), c = subCache.get(h);
    if (c && c.until > Date.now()) return c.user;
    const { verify } = require('../../backend/google-play');
    const v = await verify(product, token).catch(() => ({ active: false }));
    if (v.active) {
      // Période = jusqu'à la prochaine échéance : les heures reviennent à chaque renouvellement.
      const user = { uid: 'gp-' + h.slice(0, 20), hours: CFG.products.get(product), period: 'gp-' + (v.expiryTime || monthKey()), renews: v.expiryTime || null };
      subCache.set(h, { user, until: Date.now() + 10 * 60000 });
      return user;
    }
  }
  return null;
}

// ---------- heures de jeu (quota) ----------
const usageMem = new Map(); // uid → { period, ms, saved }
function usageOf(uid, period) {
  let u = usageMem.get(uid);
  if (!u) {
    try { u = JSON.parse(fs.readFileSync(path.join(CFG.dataDir, 'users', uid, 'usage.json'), 'utf8')); } catch (e) { u = { period, ms: 0 }; }
    u.saved = u.ms; usageMem.set(uid, u);
  }
  if (u.period !== period) { u.period = period; u.ms = 0; u.saved = -1; }
  return u;
}
function saveUsage(uid, force) {
  const u = usageMem.get(uid);
  if (!u || (!force && Math.abs(u.ms - u.saved) < 30000)) return;
  const dir = path.join(CFG.dataDir, 'users', uid);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'usage.json'), JSON.stringify({ period: u.period, ms: u.ms }));
  u.saved = u.ms;
}
function remainingMs(user) { return user.hours ? Math.max(0, user.hours * 3600000 - usageOf(user.uid, user.period).ms) : null; }
function account(s, now) { // ajoute le temps de jeu écoulé depuis le dernier passage
  if (!s.countedAt) return;
  const u = usageOf(s.user.uid, s.user.period);
  u.ms += now - s.countedAt; s.countedAt = now;
  saveUsage(s.user.uid);
}
function quotaView(user) {
  const rem = remainingMs(user);
  return { unlimited: !user.hours, hours: user.hours || null, usedMinutes: Math.floor(usageOf(user.uid, user.period).ms / 60000), remainingMinutes: rem === null ? null : Math.floor(rem / 60000), renews: user.renews };
}

// ---------- serveur ----------
function cors(req) {
  const o = req.headers.origin;
  return o && CFG.origins.includes(o) ? { 'Access-Control-Allow-Origin': o, 'Vary': 'Origin', 'Access-Control-Expose-Headers': 'Content-Type' } : {};
}
function send(req, res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req) });
  res.end(JSON.stringify(obj));
}
function view(s) {
  const base = CFG.publicUrl || '';
  return { id: s.id, state: s.state, engine: s.engine, label: s.label, game: s.main, startedAt: s.createdAt, reason: s.reason || null,
    playUrl: s.state === 'ready' ? base + s.prefix : null, expiresAt: s.createdAt + CFG.sessionMaxMs, remainingMinutes: quotaView(s.user).remainingMinutes };
}
const activeCount = () => [...sessions.values()].filter(s => s.state !== 'ended').length;

// Réception d'un fichier en flux direct sur le disque, avec plafond de taille.
function receiveFile(req, dest, max) {
  return new Promise((resolve, reject) => {
    const len = Number(req.headers['content-length']);
    if (!len) return reject(Object.assign(new Error('Taille du fichier absente.'), { status: 411 }));
    if (len > max) return reject(Object.assign(new Error(`Fichier trop volumineux (maximum ${(max / 1024 ** 3).toFixed(0)} Go).`), { status: 413 }));
    const out = fs.createWriteStream(dest, { flags: 'wx' });
    let got = 0;
    req.on('data', c => { got += c.length; if (got > max) { req.destroy(); out.destroy(); reject(Object.assign(new Error('Fichier trop volumineux.'), { status: 413 })); } });
    req.on('aborted', () => { out.destroy(); reject(new Error('Transfert interrompu.')); });
    out.on('error', reject);
    out.on('finish', () => resolve(got));
    req.pipe(out);
  });
}

async function createSession(req, res, url, user) {
  const engine = url.searchParams.get('engine');
  const def = ENGINES[engine];
  if (!def) return send(req, res, 400, { error: 'Cette console n’est pas disponible en cloud.', code: 'ENGINE_UNSUPPORTED' });
  const name = safeName(url.searchParams.get('name'));
  if (!name || !def.exts.includes(extOf(name))) return send(req, res, 400, { error: `Format non accepté pour ${def.label} : .${extOf(name || '')}` });
  for (const s of sessions.values()) if (s.uid === user.uid && s.state !== 'ended') await endSession(s, 'nouvelle partie');
  if (remainingMs(user) === 0) {
    const when = user.renews ? ' Elles reviennent au renouvellement de ton abonnement (' + new Date(user.renews).toLocaleDateString('fr-FR') + ').' : ' Elles reviennent le 1er du mois.';
    return send(req, res, 402, { error: `Tes ${user.hours} h de jeu cloud sont utilisées.` + when, code: 'QUOTA', ...quotaView(user) });
  }
  if (activeCount() >= CFG.maxSessions) return send(req, res, 503, { error: 'Tous les serveurs de jeu sont occupés. Réessaie dans quelques minutes.', code: 'FULL' });

  const extra = Math.max(0, Math.min(40, Number(url.searchParams.get('files')) || 0)); // pistes .bin à suivre
  const s = { id: rid(9), secret: rid(18), uid: user.uid, user, engine, run: def.run, label: def.label, main: name, state: 'uploading', pending: extra, createdAt: Date.now(), lastActivity: Date.now() };
  s.prefix = `/play/${s.id}/${s.secret}/`;
  s.dir = path.join(CFG.dataDir, 'sessions', s.id);
  fs.mkdirSync(s.dir, { recursive: true });
  sessions.set(s.id, s);
  try {
    const size = await receiveFile(req, path.join(s.dir, name), CFG.maxUpload);
    log(`Session ${s.id} : ${def.label}, ${name} (${(size / 1048576).toFixed(0)} Mo), joueur ${s.uid}`);
    if (s.pending > 0) { s.state = 'awaiting-files'; return send(req, res, 201, view(s)); }
    s.state = 'starting';
    await startContainer(s);
    send(req, res, 201, view(s));
  } catch (e) {
    await endSession(s, 'échec : ' + e.message);
    send(req, res, e.status || 500, { error: e.status ? e.message : 'Impossible de démarrer la session de jeu.' });
    log('Erreur création session :', e.message);
  }
}

// Fichiers associés (pistes .bin d'un .cue…) envoyés après la création, avant que le jeu ne démarre.
async function addFile(req, res, s, url) {
  const name = safeName(url.searchParams.get('name'));
  if (!name || !['bin', 'img', 'sub', 'iso', 'chd', 'raw', 'cue'].includes(extOf(name))) return send(req, res, 400, { error: 'Fichier associé refusé.' });
  if (s.state !== 'awaiting-files') return send(req, res, 409, { error: 'Cette session n’attend plus de fichier.' });
  try {
    await receiveFile(req, path.join(s.dir, name), CFG.maxUpload);
    s.pending--; s.lastActivity = Date.now();
    if (s.pending <= 0) { s.state = 'starting'; await startContainer(s); }
    send(req, res, 200, view(s));
  } catch (e) {
    if (s.state === 'starting') await endSession(s, 'échec : ' + e.message);
    send(req, res, e.status || 500, { error: e.message });
  }
}

async function uploadBios(req, res, url, user) {
  const name = safeName(url.searchParams.get('name'));
  if (!name) return send(req, res, 400, { error: 'Nom invalide.' });
  const dest = path.join(userDirs(user.uid).bios, name);
  rmrf(dest);
  try { await receiveFile(req, dest, 16 * 1024 * 1024); send(req, res, 200, { ok: true, name }); }
  catch (e) { rmrf(dest); send(req, res, e.status || 500, { error: e.message }); }
}

// ---------- relais vers le conteneur (HTTP + WebSocket) ----------
function sessionFromPath(p) {
  const m = p.match(/^\/play\/([\w-]{8,32})\/([\w-]{16,64})\//);
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s || s.state !== 'ready' || s.secret.length !== m[2].length || !crypto.timingSafeEqual(Buffer.from(s.secret), Buffer.from(m[2]))) return null;
  return s;
}
function proxyHttp(req, res, s) {
  s.lastActivity = Date.now();
  const up = http.request({ host: s.ip, port: CFG.containerPort, method: req.method, path: req.url, headers: { ...req.headers, host: `${s.ip}:${CFG.containerPort}` } }, r => {
    const headers = { ...r.headers };
    delete headers['x-frame-options']; // le lecteur s'affiche dans JARVIS (iframe)
    res.writeHead(r.statusCode, headers);
    r.pipe(res);
  });
  up.on('error', () => { if (!res.headersSent) { res.writeHead(502); res.end('Session indisponible'); } });
  req.pipe(up);
}
function proxyUpgrade(req, socket, head) {
  const s = sessionFromPath(req.url);
  if (!s) { socket.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
  s.lastActivity = Date.now();
  const up = net.connect(CFG.containerPort, s.ip, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i].toLowerCase() === 'host' ? `${s.ip}:${CFG.containerPort}` : req.rawHeaders[i + 1]}`);
    up.write(lines.join('\r\n') + '\r\n\r\n');
    if (head && head.length) up.write(head);
    socket.pipe(up); up.pipe(socket);
  });
  const touch = () => { s.lastActivity = Date.now(); };
  socket.on('data', touch); up.on('data', touch);
  const close = () => { socket.destroy(); up.destroy(); };
  up.on('error', close); socket.on('error', close); up.on('close', close); socket.on('close', close);
}

// Statistiques pour le propriétaire du service (clé ADMIN_KEY) : parties en cours, heures jouées, joueurs.
function adminStats(req, res) {
  const key = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!CFG.adminKey || !safeEq(CFG.adminKey, key)) return send(req, res, 401, { error: 'Clé administrateur requise.' });
  const users = [];
  let dirs = [];
  try { dirs = fs.readdirSync(path.join(CFG.dataDir, 'users')); } catch (e) { }
  for (const uid of dirs) {
    let u = usageMem.get(uid);
    if (!u) { try { u = JSON.parse(fs.readFileSync(path.join(CFG.dataDir, 'users', uid, 'usage.json'), 'utf8')); } catch (e) { continue; } }
    users.push({ player: uid, period: u.period, minutes: Math.floor(u.ms / 60000) });
  }
  users.sort((a, b) => b.minutes - a.minutes);
  send(req, res, 200, {
    capacity: CFG.maxSessions, active: activeCount(),
    sessions: [...sessions.values()].filter(s => s.state !== 'ended').map(s => ({ player: s.uid, console: s.label, state: s.state, minutes: Math.floor((Date.now() - s.createdAt) / 60000) })),
    players: users.length, subscribers: users.filter(u => u.player.startsWith('gp-')).length,
    totalHours: Math.round(users.reduce((a, u) => a + u.minutes, 0) / 6) / 10, users
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p.startsWith('/play/')) { const s = sessionFromPath(p); return s ? proxyHttp(req, res, s) : send(req, res, 404, { error: 'Session terminée ou introuvable.' }); }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...cors(req), 'Access-Control-Allow-Methods': 'GET,POST,DELETE', 'Access-Control-Allow-Headers': 'Authorization,Content-Type,X-Purchase-Product,X-Purchase-Token', 'Access-Control-Max-Age': '600' });
      return res.end();
    }
    if (req.method === 'GET' && p === '/api/health') return send(req, res, 200, { ok: true, active: activeCount(), capacity: CFG.maxSessions, engines: Object.fromEntries(Object.entries(ENGINES).map(([k, v]) => [k, v.label])) });

    if (req.method === 'GET' && p === '/api/admin/stats') return adminStats(req, res);
    const user = await authenticate(req);
    if (!user) return send(req, res, 401, { error: 'Accès cloud réservé : abonnement JARVIS Cloud ou clé d’accès requis.', code: 'AUTH' });

    if (req.method === 'GET' && p === '/api/me') return send(req, res, 200, quotaView(user));
    if (req.method === 'POST' && p === '/api/sessions') return createSession(req, res, url, user);
    if (req.method === 'POST' && p === '/api/bios') return uploadBios(req, res, url, user);
    const m = p.match(/^\/api\/sessions\/([\w-]+)(\/files)?$/);
    if (m) {
      const s = sessions.get(m[1]);
      if (!s || s.uid !== user.uid) return send(req, res, 404, { error: 'Session introuvable.' });
      if (req.method === 'POST' && m[2]) return addFile(req, res, s, url);
      if (req.method === 'GET' && !m[2]) return send(req, res, 200, view(s));
      if (req.method === 'DELETE' && !m[2]) { await endSession(s, 'arrêtée par le joueur'); return send(req, res, 200, view(s)); }
    }
    send(req, res, 404, { error: 'Not found' });
  } catch (e) {
    log('Erreur :', e.message);
    if (!res.headersSent) send(req, res, 500, { error: 'Erreur interne.' });
  }
});
server.on('upgrade', proxyUpgrade);
server.requestTimeout = 0; // gros envois de jeux
server.headersTimeout = 60000;

// ---------- surveillance : démarrage, inactivité, durée maximale ----------
setInterval(async () => {
  const now = Date.now();
  for (const s of sessions.values()) {
    if (s.state === 'starting') {
      if (await probe(s)) { s.state = 'ready'; s.lastActivity = now; s.countedAt = now; log(`Session ${s.id} prête`); }
      else if (now - s.createdAt > 120000) await endSession(s, 'le conteneur n’a pas démarré');
    } else if (s.state === 'awaiting-files') { // (un envoi en cours n'expire pas : une coupure termine la session)
      if (now - s.lastActivity > 30 * 60000) await endSession(s, 'envoi abandonné');
    } else if (s.state === 'ready') {
      account(s, now); // les heures ne comptent que pendant le jeu (pas pendant l'envoi ni le démarrage)
      // Le script de l'image signale la fin de la partie (le joueur a quitté l'émulateur).
      const mark = path.join(userDirs(s.uid).config, `.jarvis-ended-${s.id}`);
      if (fs.existsSync(mark)) { rmrf(mark); await endSession(s, 'partie terminée'); }
      else if (now - s.lastActivity > CFG.idleMs) await endSession(s, 'inactivité');
      else if (now - s.createdAt > CFG.sessionMaxMs) await endSession(s, 'durée maximale atteinte');
      else if (remainingMs(s.user) === 0) await endSession(s, 'heures de jeu du mois épuisées');
    }
  }
}, 2000).unref();

// Au démarrage : on supprime les conteneurs et jeux d'une exécution précédente.
async function cleanupOrphans() {
  try {
    const list = await docker('GET', '/containers/json?all=true&filters=' + encodeURIComponent(JSON.stringify({ label: ['jarvis.cloud=1'] })));
    for (const c of list || []) await docker('DELETE', `/containers/${c.Id}?force=true`).catch(() => { });
    if (list?.length) log(`${list.length} ancien(s) conteneur(s) supprimé(s)`);
  } catch (e) { log('Nettoyage impossible :', e.message); }
  rmrf(path.join(CFG.dataDir, 'sessions'));
}

async function shutdown() {
  log('Arrêt : fermeture des sessions…');
  for (const s of sessions.values()) await endSession(s, 'arrêt du serveur');
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

(async () => {
  fs.mkdirSync(path.join(CFG.dataDir, 'sessions'), { recursive: true });
  try { await ensureNetwork(); } catch (e) { log('⚠ Docker injoignable :', e.message); }
  await cleanupOrphans();
  server.listen(CFG.port, () => log(`JARVIS Cloud sur le port ${CFG.port} — image ${CFG.image}, ${CFG.maxSessions} session(s) max, accès : ${KEYS.size} clé(s)${process.env.GOOGLE_SERVICE_ACCOUNT_FILE ? ' + abonnements Google Play (' + [...CFG.products].map(([p, h]) => p + ' = ' + h + ' h').join(', ') + ')' : ''}`));
})();
