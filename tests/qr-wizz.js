'use strict';
// V143 — QR code du code ami (lisible, mène à la page ami.html → Kartouch avec le code rempli)
// et Wizz entre amis (l'écran de l'ami tremble, anti-inondation, blocage respecté, option pour couper).
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { startFakeSupabase } = require('./fake-supabase');
const ROOT = path.join(__dirname, '..');

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip('QR code et Wizz', 'PostgreSQL de test absent (KARTOUCH_PG)');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('QR code et Wizz', 'Playwright absent'); }
  const pgArgs = conn.split(/\s+/).filter(Boolean), db = 'kartouch_wizz_' + process.pid;
  const psql = (d, sql, file) => execFileSync('psql', [...pgArgs, '-d', d, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(file ? ['-f', file] : ['-c', sql])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  psql('postgres', `create database ${db}`);
  let browser, sb;
  try {
    psql(db, null, path.join(__dirname, 'supabase-shim.sql'));
    psql(db, null, path.join(ROOT, 'supabase', 'amis.sql'));
    sb = await startFakeSupabase({ pgArgs, db });
    try { browser = await chromium.launch(); } catch (e) { return skip('QR code et Wizz', 'Chromium non installé'); }
    const open = async () => {
      const page = await (await browser.newContext()).newPage();
      page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
      await page.addInitScript(([u, k]) => { localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k); localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '0'); localStorage.setItem('kartouchLang', 'fr'); }, [sb.url, sb.anonKey]);
      await page.goto('file://' + path.join(ROOT, 'www', 'index.html'));
      await page.waitForSelector('#friendsBtn', { timeout: 15000 });
      page.on('dialog', d => d.accept());
      return page;
    };
    const register = async (page, pseudo, email) => {
      await page.click('#friendsBtn'); await page.click('#fSwitch');
      await page.fill('#fPseudo', pseudo); await page.fill('#fEmail', email); await page.fill('#fPass', 'motdepasse123');
      await page.click('#friendsForm button[type=submit]');
      await page.waitForSelector('#fMyCode', { timeout: 15000 });
      return (await page.textContent('#fMyCode')).trim();
    };
    const A = await open(), K = await open();
    const codeA = await register(A, 'Aaron', 'aaron@wizz.fr');
    await register(K, 'Kevin', 'kevin@wizz.fr');

    // --- QR code ---
    await A.click('#fQr');
    const svg = await A.$eval('#fQrBox svg', s => s.outerHTML).catch(() => '');
    if (process.env.KT_SHOT) await A.screenshot({ path: process.env.KT_SHOT + '_qr.png' });
    let decoded = '';
    try {
      const sharp = require('sharp');
      const png = path.join(require('os').tmpdir(), 'kt-qr-' + process.pid + '.png');
      await sharp(Buffer.from(svg), { density: 300 }).resize(480).png().toFile(png);
      decoded = execFileSync('python3', ['-c', 'import cv2,sys;print(cv2.QRCodeDetector().detectAndDecode(cv2.imread(sys.argv[1]))[0])', png], { encoding: 'utf8' }).trim();
      fs.rmSync(png, { force: true });
    } catch (e) { decoded = 'lecteur indisponible: ' + e.message.split('\n')[0]; }
    const want = 'https://lucifer5973.github.io/kartouch/www/ami.html#' + codeA;
    if (/lecteur indisponible/.test(decoded)) skip('QR code lisible', decoded);
    else ok(decoded === want, 'QR code : un vrai QR lisible qui contient le lien vers le code ami (V143)', decoded);

    // La page ami.html : code affiché et bouton « Ouvrir dans Kartouch » vers le lien de l'appli.
    const P = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
    await P.goto('file://' + path.join(ROOT, 'www', 'ami.html') + '#' + codeA);
    const page = await P.evaluate(() => ({ code: document.querySelector('.code')?.textContent, href: document.querySelector('a.btn')?.getAttribute('href') }));
    ok(page.code === codeA && page.href === 'com.kartouch.arcade://ami?code=' + codeA, 'QR code : la page du lien montre le code et ouvre Kartouch avec', JSON.stringify(page));
    await P.goto('file://' + path.join(ROOT, 'www', 'ami.html') + '?retour=1#<script>x');
    ok(await P.evaluate(() => !document.querySelector('a.btn') && /pas de code ami/.test(document.body.textContent)), 'QR code : un lien sans code valable n’affiche rien de dangereux');

    // Kartouch ouvert par le lien (Android) : fenêtre Amis ouverte, code rempli, prêt à envoyer.
    await K.evaluate(() => document.getElementById('friendsModal').classList.remove('open'));
    await K.evaluate(c => JARVIS_FRIENDS.handleAppLink('com.kartouch.arcade://ami?code=' + c), codeA);
    const filled = await K.evaluate(() => ({ open: document.getElementById('friendsModal').classList.contains('open'), v: document.getElementById('fCode')?.value }));
    ok(filled.open && filled.v === codeA, 'QR code : Kartouch ouvert par le lien → fenêtre Amis avec le code déjà rempli', JSON.stringify(filled));
    await K.click('#fAdd button');
    await K.waitForFunction(() => /Demande envoyée/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists().then(() => JARVIS_FRIENDS.render()));
    await A.click('[data-accept]');
    await A.waitForFunction(() => /maintenant amis/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });

    // --- Wizz ---
    await K.evaluate(() => JARVIS_FRIENDS.refreshLists().then(() => JARVIS_FRIENDS.render()));
    const idA = await K.evaluate(() => JARVIS_FRIENDS.state().friends[0]?.id);
    await K.click(`[data-wizz="${idA}"]`);
    await K.waitForFunction(() => /Wizz envoyé/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    await A.evaluate(() => { window.__shook = 0; new MutationObserver(() => { if (document.body.classList.contains('kt-wizz')) window.__shook++; }).observe(document.body, { attributes: true }); });
    await A.evaluate(() => JARVIS_FRIENDS.pollWizz());
    const got = await A.evaluate(() => ({ shook: window.__shook, toast: document.getElementById('friendToasts')?.textContent || '' }));
    ok(got.shook > 0 && /Kevin.*Wizz/.test(got.toast), 'Wizz : l’écran de l’ami tremble avec un message « Kevin t’a envoyé un Wizz » (V143)', JSON.stringify(got));
    ok(await A.evaluate(() => JARVIS_FRIENDS.pollWizz().then(() => window.__shook)) === got.shook, 'Wizz : un même Wizz ne fait trembler qu’une fois');

    await K.click(`[data-wizz="${idA}"]`);
    await K.waitForFunction(() => /Un Wizz à la fois/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(true, 'Wizz : pas d’inondation (un Wizz toutes les 15 secondes au plus vers le même ami)');

    // « Répondre » dans la bulle ouvre la discussion avec l'ami.
    if (process.env.KT_SHOT) await A.screenshot({ path: process.env.KT_SHOT + '_wizz.png' });
    await A.click('[data-wizz-reply]');
    if (process.env.KT_SHOT) { await A.waitForTimeout(300); await A.screenshot({ path: process.env.KT_SHOT + '_chat.png' }); }
    await A.waitForSelector('#cWizz', { timeout: 5000 });
    ok(/Kevin/.test(await A.textContent('.chat-head')), 'Wizz : « Répondre » ouvre la discussion, avec un bouton ⚡ Wizz');

    // Vieux Wizz (envoyé pendant l'absence) : pas de tremblement au retour.
    psql(db, `insert into public.wizz (sender, receiver, created_at) select (select id from public.profiles where pseudo='Kevin'), (select id from public.profiles where pseudo='Aaron'), now() - interval '10 minutes'`);
    const before = await A.evaluate(() => window.__shook);
    ok(await A.evaluate(() => JARVIS_FRIENDS.pollWizz().then(() => window.__shook)) === before, 'Wizz : un Wizz de plus de 2 minutes ne fait pas trembler au retour');

    // Option « Recevoir les Wizz » décochée : rien ne tremble.
    await A.evaluate(() => localStorage.setItem('kartouchWizzOff', '1'));
    psql(db, `insert into public.wizz (sender, receiver) select (select id from public.profiles where pseudo='Kevin'), (select id from public.profiles where pseudo='Aaron')`);
    ok(await A.evaluate(() => JARVIS_FRIENDS.pollWizz().then(() => window.__shook)) === before, 'Wizz : option « Recevoir les Wizz » décochée → pas de tremblement');

    // Bloqué : plus de Wizz possible.
    await A.evaluate(() => JARVIS_FRIENDS.blockUser(JARVIS_FRIENDS.state().friends[0].id));
    const r = await K.evaluate(id => JARVIS_FRIENDS.rpc('send_wizz', { p_to: id }), idA);
    ok(r === 'blocked' || r === 'not_friend', 'Wizz : impossible d’envoyer un Wizz à quelqu’un qui t’a bloqué', r);
    ok(!A.errors.length && !K.errors.length, 'QR code et Wizz : aucune erreur JavaScript', A.errors.concat(K.errors).join(' | '));
  } finally {
    try { await browser?.close(); } catch (e) {}
    try { sb?.close(); } catch (e) {}
    try { psql('postgres', `drop database if exists ${db} with (force)`); } catch (e) {}
  }
};
