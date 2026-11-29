// Serveur de vérification des achats JARVIS (Google Play Developer API) — Node.js 22+, sans dépendance.
//
// L'app envoie { productId, purchaseToken } après un achat ou une restauration ; ce serveur demande
// à Google si l'achat est réel et actif, et répond { active, productId, expiryTime }.
//
// Variables d'environnement :
//   GOOGLE_SERVICE_ACCOUNT_FILE  chemin du fichier JSON du compte de service (Play Console → API access)
//   PACKAGE_NAME                 identifiant de l'app (ex. com.jarvis.retroarcade)
//   ALLOWED_ORIGINS              origines autorisées, séparées par des virgules (défaut : https://localhost)
//   PORT                         port d'écoute (défaut 8787)
// Lancement :  node backend/server.js   (à héberger derrière HTTPS, jamais en HTTP sur Internet)
const http = require('http');

const PORT = Number(process.env.PORT || 8787);
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://localhost').split(',').map(s => s.trim());
const { verify, PACKAGE } = require('./google-play');

// Limite simple : 30 requêtes par minute et par adresse IP.
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  return h.length > 30;
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const cors = ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors }); res.end(JSON.stringify(obj)); };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/verify') return send(404, { error: 'Not found' });
  if (limited(req.socket.remoteAddress)) return send(429, { error: 'Trop de requêtes' });
  let body = '';
  req.on('data', c => { body += c; if (body.length > 8192) req.destroy(); });
  req.on('end', async () => {
    try {
      const { productId, purchaseToken } = JSON.parse(body || '{}');
      if (typeof productId !== 'string' || typeof purchaseToken !== 'string' || purchaseToken.length > 4096) return send(400, { error: 'Paramètres invalides' });
      send(200, await verify(productId, purchaseToken));
    } catch (e) {
      console.error(e.message);
      send(502, { error: 'Vérification impossible pour le moment' });
    }
  });
}).listen(PORT, () => console.log(`Vérification des achats JARVIS sur le port ${PORT} (paquet ${PACKAGE})`));
