'use strict';
// V129 — connexion avec Google / Facebook (PC) : aller-retour complet simulé.
// Kartouch part sur /auth/v1/authorize du serveur, qui renvoie (comme Supabase) vers Kartouch avec
// #access_token=…&refresh_token=… ; Kartouch range la session, nettoie l'adresse et demande le pseudo.
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { startFakeSupabase } = require('./fake-supabase');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain', '.ico': 'image/x-icon' };

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip('connexion Google / Facebook', 'PostgreSQL de test absent (KARTOUCH_PG)');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('connexion Google / Facebook', 'Playwright absent'); }
  const pgArgs = conn.split(/\s+/).filter(Boolean), db = 'kartouch_oauth_' + process.pid;
  const psql = (d, sql, file) => execFileSync('psql', [...pgArgs, '-d', d, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(file ? ['-f', file] : ['-c', sql])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  psql('postgres', `create database ${db}`);
  let browser, sb;
  try {
    psql(db, null, path.join(__dirname, 'supabase-shim.sql'));
    psql(db, null, path.join(ROOT, 'supabase', 'amis.sql'));
    sb = await startFakeSupabase({ pgArgs, db });
    // Kartouch servi en http sur la même machine (comme le Desktop Bridge) : interceptée par Playwright.
    const SITE = sb.url + '/kartouch-app';
    try { browser = await chromium.launch(); } catch (e) { return skip('connexion Google / Facebook', 'Chromium non installé'); }

    // Un compte « Google » : session valide, mais pas encore de pseudo (comme au premier retour de Google).
    const r = await fetch(sb.url + '/auth/v1/signup', { method: 'POST', headers: { apikey: sb.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'lucas@gmail.test', password: 'motdepasse123' }) });
    const tok = await r.json();

    const ctx = await browser.newContext(); const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(([u, k]) => { localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k); localStorage.setItem('jarvisSetupSeenV54', '1'); }, [sb.url, sb.anonKey]);
    // Kartouch servi en http (comme le Desktop Bridge), pas en file://
    await ctx.route(SITE + '/**', route => {
      const p = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/kartouch-app/, '');
      const f = path.join(ROOT, 'www', p === '/' ? 'index.html' : p);
      if (!f.startsWith(path.join(ROOT, 'www')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' });
    });
    // Le serveur de connexion : il renvoie tout de suite vers Kartouch avec la session (Google « accepté »).
    let asked = null;
    await page.route(sb.url + '/auth/v1/authorize**', route => {
      const u = new URL(route.request().url()); asked = u;
      const back = u.searchParams.get('redirect_to') + `#access_token=${tok.access_token}&expires_in=3600&refresh_token=${tok.refresh_token}&token_type=bearer`;
      route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(back)})</script>` });
    });

    await page.goto(SITE + '/index.html');
    await page.waitForSelector('#friendsBtn', { timeout: 15000 });
    await page.click('#friendsBtn');
    await page.waitForSelector('[data-oauth=google]', { timeout: 5000 });
    const btns = await page.$$eval('[data-oauth]', b => b.map(x => x.dataset.oauth + ':' + x.offsetHeight));
    ok(btns.length === 2 && btns.every(x => +x.split(':')[1] > 30), 'connexion : boutons « Continuer avec Google » et « Continuer avec Facebook » visibles (V129)', btns.join(' '));
    const fbUrl = await page.evaluate(() => window.JARVIS_FRIENDS.oauthUrl('facebook'));
    ok(fbUrl === sb.url + '/auth/v1/authorize?provider=facebook&redirect_to=' + encodeURIComponent(SITE + '/index.html'), 'connexion : Facebook passe par le serveur de connexion et revient sur Kartouch', fbUrl);

    await page.click('[data-oauth=google]');
    await page.waitForSelector('#fPseudo2', { timeout: 15000 });
    const st = await page.evaluate(() => ({ hash: location.hash, open: document.getElementById('friendsModal')?.classList.contains('open') }));
    ok(asked && asked.searchParams.get('provider') === 'google' && st.open && st.hash === '',
      'connexion Google : retour dans Kartouch, fenêtre ouverte sur « Choisis ton pseudo », jeton retiré de l’adresse', JSON.stringify({ provider: asked?.searchParams.get('provider'), ...st }));
    await page.fill('#fPseudo2', 'Lucas_G');
    await page.click('#fPseudoForm button[type=submit]');
    await page.waitForSelector('#fMyCode', { timeout: 15000 });
    const code = (await page.textContent('#fMyCode')).trim();
    ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code) && psql(db, `select count(*) from profiles where pseudo = 'Lucas_G'`).trim() === '1', 'connexion Google : pseudo choisi, compte en ligne prêt (code ami)', code);

    // Rechargement : toujours connecté, sans repasser par Google.
    await page.goto(SITE + '/index.html');
    await page.waitForSelector('#friendsBtn', { timeout: 15000 });
    await page.click('#friendsBtn');
    await page.waitForSelector('#fMyCode', { timeout: 15000 });
    ok(true, 'connexion Google : toujours connecté après avoir relancé Kartouch');

    // Connexion refusée / annulée chez Google : message clair, pas de plantage.
    await page.click('#fLogout');
    await page.goto(SITE + '/index.html?retour=1#error=access_denied&error_description=The+user+denied+the+request');
    await page.waitForSelector('#friendsModal.open .friend-note', { timeout: 15000 });
    const note = await page.textContent('#friendsModal .friend-note');
    ok(/annulée ou refusée/.test(note) && await page.evaluate(() => location.hash === ''), 'connexion Google annulée : message clair, adresse nettoyée', note);
    ok(errors.length === 0, 'connexion Google / Facebook : aucune erreur JavaScript', errors.join(' | '));

    // V141 — Facebook pas encore activé sur le serveur : son bouton est caché (plus d'erreur « provider is not enabled »).
    const p2 = await ctx.newPage();
    await p2.route(sb.url + '/auth/v1/settings', route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey' }, body: JSON.stringify({ external: { email: true, google: true, facebook: false } }) }));
    await p2.goto(SITE + '/index.html');
    await p2.waitForSelector('#friendsBtn', { timeout: 15000 });
    await p2.click('#friendsBtn');
    await p2.waitForFunction(() => document.querySelectorAll('[data-oauth]').length === 1, null, { timeout: 5000 }).catch(() => {});
    const only = await p2.$$eval('[data-oauth]', b => b.map(x => x.dataset.oauth).join());
    ok(only === 'google', 'connexion : seul Google est proposé quand Facebook n’est pas activé sur le serveur (V141)', only);
  } finally {
    try { await browser?.close(); } catch (e) {}
    try { await sb?.close(); } catch (e) {}
    try { psql('postgres', `drop database if exists ${db} with (force)`); } catch (e) {}
  }
};
