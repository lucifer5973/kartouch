// Tests du gestionnaire JARVIS Cloud contre un FAUX Docker (aucun vrai conteneur n'est lancé).
// Chaque « conteneur » est un mini-serveur HTTP + WebSocket sur 127.0.0.x qui imite l'interface Selkies.
// Utilisable seul (node tests/cloud.js) ou depuis tests/run-all.js.
const http = require('http');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

async function harness() {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cloud-'));
  const SOCK = path.join(TMP, 'docker.sock');
  const DATA = path.join(TMP, 'data');
  const CPORT = 39000 + Math.floor(Math.random() * 500);
  const PORT = 39600 + Math.floor(Math.random() * 300);
  const containers = new Map();
  let ipCounter = 10;

  // ----- faux conteneur Selkies -----
  function fakeContainer(ip) {
    const srv = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' }); res.end('<title>Selkies</title>' + req.url); });
    srv.on('upgrade', (req, socket) => {
      const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
      socket.on('data', d => socket.write(d)); // écho brut
    });
    return new Promise(r => srv.listen(CPORT, ip, () => r(srv)));
  }
  // ----- faux démon Docker -----
  const dockerSrv = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c);
    req.on('end', async () => {
      const u = new URL(req.url, 'http://d'), p = u.pathname, j = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)); };
      if (p === '/networks/jarvis-cloud') return j(404, { message: 'no such network' });
      if (p === '/networks/create') return j(201, { Id: 'net' });
      if (p === '/containers/json') return j(200, []);
      if (p === '/containers/create') { const id = crypto.randomBytes(6).toString('hex'); containers.set(id, { id, spec: JSON.parse(body), name: u.searchParams.get('name'), running: false }); return j(201, { Id: id }); }
      const m = p.match(/^\/containers\/([^/]+)(?:\/(start|json|stop))?$/);
      const c = m && containers.get(m[1]);
      if (!c) return j(404, { message: 'no such container' });
      if (m[2] === 'start') { c.ip = '127.0.0.' + (ipCounter++); c.srv = await fakeContainer(c.ip); c.running = true; return j(204); }
      if (m[2] === 'json') return j(200, { State: { Running: c.running }, NetworkSettings: { Networks: { 'jarvis-cloud': { IPAddress: c.ip } } } });
      if (m[2] === 'stop' || req.method === 'DELETE') { if (c.srv) { c.srv.close(); c.srv = null; } c.running = false; if (req.method === 'DELETE') c.deleted = true; return j(204); }
      j(404, {});
    });
  });
  await new Promise(r => dockerSrv.listen(SOCK, r));

  const mgr = spawn(process.execPath, [path.join(__dirname, '..', 'cloud', 'manager', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DOCKER_SOCKET: SOCK, DATA_DIR: DATA, CONTAINER_PORT: String(CPORT), MAX_SESSIONS: '2', MAX_UPLOAD_GB: '0.0005',
      ACCESS_KEYS: 'alice:cle-alice-123,bob:cle-bob-456,carol:cle-carol-789,dave:cle-dave-000:0.0015', ADMIN_KEY: 'admin-secret-42', IDLE_MINUTES: '10', GOOGLE_SERVICE_ACCOUNT_FILE: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; mgr.stdout.on('data', d => out += d); mgr.stderr.on('data', d => out += d);
  await new Promise(r => setTimeout(r, 900));
  const B = `http://127.0.0.1:${PORT}`;
  const stop = () => { mgr.kill(); dockerSrv.close(); for (const c of containers.values()) c.srv?.close(); fs.rmSync(TMP, { recursive: true, force: true }); };
  return { B, DATA, containers, stop, log: () => out };
}

module.exports = async function cloudTests(ok, skip) {
  if (process.platform === 'win32') return skip('JARVIS Cloud', 'le faux Docker utilise un socket Unix (Linux/macOS uniquement)');
  const { B, DATA, containers, stop } = await harness();
  const H = k => ({ Authorization: 'Bearer ' + k });
  const upload = (q, key, buf) => fetch(`${B}/api/sessions?${q}`, { method: 'POST', headers: { ...H(key), 'Content-Type': 'application/octet-stream' }, body: buf });
  const waitReady = async (id, key) => { for (let i = 0; i < 20; i++) { const s = await (await fetch(`${B}/api/sessions/${id}`, { headers: H(key) })).json(); if (s.state === 'ready' || s.state === 'ended') return s; await new Promise(r => setTimeout(r, 300)); } return null; };
  const iso = Buffer.alloc(64 * 1024, 1);

  try {
    ok((await (await fetch(B + '/api/health')).json()).ok === true, 'cloud : gestionnaire démarré');
    ok((await upload('engine=ppsspp&name=a.iso', 'mauvaise-cle', iso)).status === 401, 'cloud : accès refusé sans clé ni abonnement');
    const unsup = await upload('engine=xenia&name=a.iso', 'cle-alice-123', iso);
    ok(unsup.status === 400 && (await unsup.json()).code === 'ENGINE_UNSUPPORTED', 'cloud : console non proposée (Xbox 360) refusée proprement');
    ok((await upload('engine=ppsspp&name=a.exe', 'cle-alice-123', iso)).status === 400, 'cloud : format de fichier refusé');
    ok((await upload('engine=ppsspp&name=big.iso', 'cle-alice-123', Buffer.alloc(700 * 1024))).status === 413, 'cloud : fichier trop volumineux refusé');

    // Session PSP d'Alice
    const r1 = await upload('engine=ppsspp&name=' + encodeURIComponent('../../Tekken 6.iso'), 'cle-alice-123', iso);
    const s1 = await r1.json();
    ok(r1.status === 201 && s1.state === 'starting', 'cloud : session PSP créée', JSON.stringify(s1));
    const c1 = [...containers.values()].find(c => c.name === 'jarvis-' + s1.id);
    const env1 = c1?.spec.Env || [];
    ok(env1.includes('JARVIS_ENGINE=retroarch:ppsspp') && env1.includes('JARVIS_GAME=/game/Tekken 6.iso'), 'cloud : conteneur lancé avec le bon émulateur et le jeu (nom nettoyé)', JSON.stringify(env1));
    const hc = c1?.spec.HostConfig || {};
    ok(hc.Binds.some(b => b.endsWith(':/game:ro')) && !hc.PortBindings && hc.Memory > 0 && hc.NetworkMode === 'jarvis-cloud', 'cloud : jeu en lecture seule, aucun port public, mémoire limitée');
    ok(fs.existsSync(path.join(DATA, 'sessions', s1.id, 'Tekken 6.iso')), 'cloud : jeu rangé dans le dossier de session (pas de sortie du dossier)');
    const ready = await waitReady(s1.id, 'cle-alice-123');
    ok(ready && ready.state === 'ready' && /^\/play\//.test(ready.playUrl), 'cloud : session prête, adresse de jeu fournie', JSON.stringify(ready));

    // Relais HTTP et WebSocket
    const page = await fetch(B + ready.playUrl);
    ok(page.status === 200 && /Selkies/.test(await page.text()) && !page.headers.get('x-frame-options'), 'cloud : image relayée (HTTP), affichable dans JARVIS');
    ok((await fetch(B + ready.playUrl.replace(/\/[\w-]+\/$/, '/mauvais-secret-0000000000/'))).status === 404, 'cloud : mauvais secret de session refusé');
    const echo = await new Promise(resolve => {
      const sock = net.connect(Number(new URL(B).port), '127.0.0.1', () => sock.write(`GET ${ready.playUrl}websocket HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`));
      let buf = '', sent = false;
      sock.on('data', d => { buf += d; if (!sent && buf.includes('\r\n\r\n')) { sent = true; sock.write('MANETTE:A'); } if (buf.includes('MANETTE:A')) { sock.destroy(); resolve(buf.startsWith('HTTP/1.1 101')); } });
      setTimeout(() => { sock.destroy(); resolve(false); }, 3000);
    });
    ok(echo, 'cloud : flux temps réel relayé dans les deux sens (WebSocket : image et manette)');
    ok((await fetch(`${B}/api/sessions/${s1.id}`, { headers: H('cle-bob-456') })).status === 404, 'cloud : un joueur ne voit pas la session d’un autre');

    // PS1 en .cue + .bin : le conteneur attend toutes les pistes
    const r2 = await upload('engine=duckstation&name=Crash.cue&files=1', 'cle-bob-456', Buffer.from('FILE "Crash.bin" BINARY\n'));
    const s2 = await r2.json();
    ok(s2.state === 'awaiting-files' && ![...containers.values()].some(c => c.name === 'jarvis-' + s2.id), 'cloud : .cue reçu, démarrage en attente des pistes');
    const f2 = await fetch(`${B}/api/sessions/${s2.id}/files?name=Crash.bin`, { method: 'POST', headers: H('cle-bob-456'), body: iso });
    const s2b = await f2.json();
    ok(f2.status === 200 && s2b.state === 'starting' && fs.existsSync(path.join(DATA, 'sessions', s2.id, 'Crash.bin')), 'cloud : piste .bin reçue, la session démarre');

    // Capacité : 2 sessions maximum
    const full = await upload('engine=mgba&name=g.gba', 'cle-carol-789', iso);
    ok(full.status === 503 && (await full.json()).code === 'FULL', 'cloud : serveurs pleins signalés (capacité atteinte)');

    // BIOS du joueur
    const bios = await fetch(`${B}/api/bios?name=scph-70012.bin`, { method: 'POST', headers: H('cle-alice-123'), body: Buffer.alloc(4096) });
    ok(bios.status === 200 && fs.existsSync(path.join(DATA, 'users', 'key-alice', 'bios', 'scph-70012.bin')), 'cloud : BIOS du joueur conservé dans son espace');

    // Fin de partie signalée par l'émulateur
    fs.writeFileSync(path.join(DATA, 'users', 'key-alice', 'config', '.jarvis-ended-' + s1.id), '');
    await new Promise(r => setTimeout(r, 3000));
    const after = await (await fetch(`${B}/api/sessions/${s1.id}`, { headers: H('cle-alice-123') })).json();
    ok(after.state === 'ended' && !fs.existsSync(path.join(DATA, 'sessions', s1.id)) && c1.deleted, 'cloud : partie quittée → conteneur supprimé et jeu effacé', JSON.stringify(after));
    ok((await fetch(B + ready.playUrl)).status === 404, 'cloud : adresse de jeu inutilisable après la fin');

    // Nouvelle partie du même joueur : l'ancienne se ferme
    const r3 = await upload('engine=mgba&name=g.gba', 'cle-bob-456', iso);
    const s3 = await r3.json();
    const old = await (await fetch(`${B}/api/sessions/${s2.id}`, { headers: H('cle-bob-456') })).json();
    ok(r3.status === 201 && old.state === 'ended', 'cloud : une seule partie à la fois par joueur');
    const del = await fetch(`${B}/api/sessions/${s3.id}`, { method: 'DELETE', headers: H('cle-bob-456') });
    ok(del.status === 200 && (await del.json()).state === 'ended', 'cloud : le joueur peut arrêter sa partie');
    const pre = await fetch(B + '/api/sessions', { method: 'OPTIONS', headers: { Origin: 'https://localhost' } });
    const bad = await fetch(B + '/api/sessions', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } });
    ok(pre.headers.get('access-control-allow-origin') === 'https://localhost' && !bad.headers.get('access-control-allow-origin'), 'cloud : seule l’app JARVIS peut appeler le service (CORS)');

    // Heures de jeu : Dave a un forfait minuscule (5,4 s) pour le test.
    const me0 = await (await fetch(B + '/api/me', { headers: H('cle-dave-000') })).json();
    ok(me0.unlimited === false && me0.usedMinutes === 0, 'cloud : forfait d’heures du joueur consultable', JSON.stringify(me0));
    ok((await (await fetch(B + '/api/me', { headers: H('cle-alice-123') })).json()).unlimited === true, 'cloud : clé sans forfait = illimitée (toi, tes testeurs)');
    const d1 = await (await upload('engine=mgba&name=g.gba', 'cle-dave-000', iso)).json();
    const dr = await waitReady(d1.id, 'cle-dave-000');
    ok(dr && dr.state === 'ready' && dr.remainingMinutes === 0, 'cloud : heures restantes indiquées pendant la partie', JSON.stringify(dr));
    let dEnd = null;
    for (let i = 0; i < 15; i++) { await new Promise(r => setTimeout(r, 1000)); dEnd = await (await fetch(`${B}/api/sessions/${d1.id}`, { headers: H('cle-dave-000') })).json(); if (dEnd.state === 'ended') break; }
    ok(dEnd.state === 'ended' && /épuisées/.test(dEnd.reason || ''), 'cloud : la partie s’arrête quand les heures sont épuisées', JSON.stringify(dEnd));
    const q = await upload('engine=mgba&name=g.gba', 'cle-dave-000', iso);
    const qj = await q.json();
    ok(q.status === 402 && qj.code === 'QUOTA' && /1er du mois/.test(qj.error), 'cloud : nouvelle partie refusée sans heures (message clair)', JSON.stringify(qj));
    ok(JSON.parse(fs.readFileSync(path.join(DATA, 'users', 'key-dave', 'usage.json'), 'utf8')).ms >= 5000, 'cloud : heures enregistrées sur le disque (survivent à un redémarrage)');
    ok((await fetch(B + '/api/admin/stats', { headers: H('cle-alice-123') })).status === 401, 'cloud : statistiques réservées à l’administrateur');
    const st = await (await fetch(B + '/api/admin/stats', { headers: H('admin-secret-42') })).json();
    ok(st.capacity === 2 && st.users.some(u => u.player === 'key-dave' && u.minutes === 0) && typeof st.totalHours === 'number', 'cloud : statistiques administrateur (joueurs, heures, parties)', JSON.stringify(st).slice(0, 200));
    ok((await fetch(B + '/api/sessions?engine=mgba&name=g.gba', { method: 'POST', headers: { 'X-Purchase-Product': 'jarvis_premium_lifetime', 'X-Purchase-Token': 'x' }, body: iso })).status === 401, 'cloud : Premium « à vie » ne donne pas accès au cloud (abonnement séparé)');
  } finally { stop(); }
};
module.exports.harness = harness;

if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (l, w) => console.log(`  ○ ${l} (${w})`)).then(() => process.exit(f ? 1 : 0));
}
