// Vérification des achats Google Play (Google Play Developer API) — module partagé par
// backend/server.js (vérification des achats) et cloud/manager (accès au jeu en streaming).
const fs = require('fs');
const crypto = require('crypto');

const PACKAGE = process.env.PACKAGE_NAME || 'com.jarvis.retroarcade';
const SUBSCRIPTIONS = new Set(['jarvis_premium_monthly', 'jarvis_premium_yearly', 'jarvis_cloud_monthly']);
const ONE_TIME = new Set(['jarvis_premium_lifetime']);
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';

let account = null;
function serviceAccount() {
  if (!account) {
    const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
    if (!file) throw new Error('GOOGLE_SERVICE_ACCOUNT_FILE non défini');
    account = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return account;
}

// Jeton OAuth2 du compte de service (JWT signé RS256), mis en cache jusqu'à expiration.
let cached = { token: null, exp: 0 };
async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  });
  const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature })
  });
  const data = await res.json();
  if (!res.ok) throw new Error('OAuth Google : ' + (data.error_description || data.error || res.status));
  cached = { token: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

async function google(path) {
  const res = await fetch(API + encodeURIComponent(PACKAGE) + path, { headers: { Authorization: 'Bearer ' + await accessToken() } });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 || res.status === 410) return null; // jeton inconnu ou expiré
  if (!res.ok) throw new Error('API Google Play : ' + (data.error?.message || res.status));
  return data;
}

async function verify(productId, token) {
  if (SUBSCRIPTIONS.has(productId)) {
    const s = await google('/purchases/subscriptionsv2/tokens/' + encodeURIComponent(token));
    if (!s) return { active: false };
    const item = (s.lineItems || []).find(l => l.productId === productId) || (s.lineItems || [])[0];
    const active = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'].includes(s.subscriptionState) && !!item && item.productId === productId;
    return { active, productId, state: s.subscriptionState, expiryTime: item?.expiryTime || null };
  }
  if (ONE_TIME.has(productId)) {
    const p = await google('/purchases/products/' + encodeURIComponent(productId) + '/tokens/' + encodeURIComponent(token));
    if (!p) return { active: false };
    return { active: p.purchaseState === 0, productId, state: p.purchaseState === 0 ? 'PURCHASED' : 'NOT_PURCHASED', expiryTime: null };
  }
  return { active: false, error: 'Produit inconnu' };
}


module.exports = { verify, SUBSCRIPTIONS, ONE_TIME, PACKAGE };
