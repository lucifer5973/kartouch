'use strict';
// V105 — appel vocal de bout en bout : deux Kartouch (deux navigateurs, micro simulé) s'appellent pour de vrai,
// via le faux Supabase branché sur le vrai SQL. La voix passe en direct (WebRTC) entre les deux navigateurs.
const path = require('path');
const { execFileSync } = require('child_process');
const { startFakeSupabase } = require('./fake-supabase');
const ROOT = path.join(__dirname, '..');

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip('appels vocaux dans l’interface', 'PostgreSQL de test absent (KARTOUCH_PG)');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('appels vocaux dans l’interface', 'Playwright absent'); }
  const pgArgs = conn.split(/\s+/).filter(Boolean), db = 'retrova_voice_' + process.pid;
  const psql = (d, sql, file) => execFileSync('psql', [...pgArgs, '-d', d, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(file ? ['-f', file] : ['-c', sql])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  psql('postgres', `create database ${db}`);
  let browser, sb;
  try {
    psql(db, null, path.join(__dirname, 'supabase-shim.sql'));
    psql(db, null, path.join(ROOT, 'supabase', 'amis.sql'));
    sb = await startFakeSupabase({ pgArgs, db });
    try {
      browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
    } catch (e) { return skip('appels vocaux dans l’interface', 'Chromium non installé'); }
    const open = async () => {
      const ctx = await browser.newContext({ permissions: ['microphone'] }); const page = await ctx.newPage(); await page.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); if (!localStorage.getItem('kartouchSimple')) localStorage.setItem('kartouchSimple', '0'); if (!localStorage.getItem('kartouchLang')) localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} }); 
      await page.addInitScript(([u, k]) => {
        localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k);
        window.JARVIS_VOICE_POLL_MS = 400; window.JARVIS_VOICE_RING_POLL_MS = 500;
      }, [sb.url, sb.anonKey]);
      await page.goto('file://' + path.join(ROOT, 'www', 'index.html'));
      await page.waitForSelector('#friendsBtn', { timeout: 15000 });
      await page.evaluate(() => { APP_CONFIG.iceServers = [{ urls: 'stun:127.0.0.1:9' }]; });
      page.on('dialog', d => d.accept());
      return page;
    };
    const A = await open(), K = await open();
    const register = async (page, pseudo, email) => {
      await page.click('#friendsBtn'); await page.click('#fSwitch');
      await page.fill('#fPseudo', pseudo); await page.fill('#fEmail', email); await page.fill('#fPass', 'motdepasse123');
      await page.click('#friendsForm button[type=submit]'); await page.waitForSelector('#fMyCode', { timeout: 15000 });
      return (await page.textContent('#fMyCode')).trim();
    };
    const codeA = await register(A, 'Aaron', 'a@test.fr'); await register(K, 'Kevin', 'k@test.fr');
    await K.fill('#fCode', codeA); await K.click('#fAdd button');
    await K.waitForFunction(() => /Demande envoyée/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists()); await A.click('[data-accept]');
    await A.waitForFunction(() => /maintenant amis/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });

    const callBtnDisabled = await A.$eval('.friend-call', b => b.disabled);
    for (const p of [A, K]) { await p.check('#fVoice'); await p.waitForTimeout(300); }
    for (const p of [A, K]) await p.evaluate(async () => { await JARVIS_FRIENDS.heartbeat(); await JARVIS_FRIENDS.refreshLists(); });
    await A.waitForFunction(() => document.querySelector('.friend-call') && !document.querySelector('.friend-call').disabled, null, { timeout: 10000 });
    ok(callBtnDisabled, 'appels (interface) : bouton 📞 grisé tant que les appels ne sont pas activés (16 ans et plus) (V105)');

    await A.click('.friend-call');
    await K.waitForSelector('#vAccept', { timeout: 15000 });
    const ringText = await K.textContent('#voiceBar');
    ok(/Aaron.*t’appelle/.test(ringText), 'appels (interface) : ça sonne chez l’ami, qui décroche lui-même', ringText);
    await K.click('#vAccept');
    const connected = p => p.waitForFunction(() => JARVIS_VOICE.state().call?.conn === 'connected', null, { timeout: 30000 }).then(() => true).catch(() => false);
    const [ca, ck] = await Promise.all([connected(A), connected(K)]);
    const audio = await K.evaluate(() => { const a = document.getElementById('voiceRemote'); return !!a && !!a.srcObject && a.srcObject.getAudioTracks().length > 0; });
    const barA = await A.textContent('#voiceBar').catch(() => '');
    ok(ca && ck && audio && /En appel avec/.test(barA), 'appels (interface) : appel établi en direct, la voix de l’autre arrive', JSON.stringify({ ca, ck, audio, barA }));

    await A.click('#vMute');
    const muted = await A.evaluate(() => /MICRO COUPÉ/.test(document.getElementById('voiceBar').textContent));
    ok(muted, 'appels (interface) : couper son micro');
    await K.click('#vHang');
    await A.waitForFunction(() => !JARVIS_VOICE.state().call, null, { timeout: 15000 });
    const endA = await A.textContent('#voiceBar').catch(() => '');
    ok(/Appel terminé/.test(endA) && !(await K.evaluate(() => JARVIS_VOICE.state().call)), 'appels (interface) : raccrocher termine l’appel chez les deux', endA);

    // Appel refusé + bloquer depuis la sonnerie
    await A.click('.friend-call'); await K.waitForSelector('#vBlockIn', { timeout: 15000 }); await K.click('#vBlockIn');
    await A.waitForFunction(() => !JARVIS_VOICE.state().call, null, { timeout: 15000 });
    const blocked = psql(db, `select count(*) from blocks`).trim();
    ok(blocked === '1', 'appels (interface) : refuser et bloquer depuis la sonnerie', blocked);
  } catch (e) {
    ok(false, 'appels (interface) : plantage du test', String(e.message || e).slice(0, 400));
  } finally {
    try { await browser?.close(); } catch (e) {}
    try { sb?.close(); } catch (e) {}
    try { psql('postgres', `drop database if exists ${db} with (force)`); } catch (e) {}
  }
};
if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (n, w) => console.log('  - ' + n + ' ignoré : ' + w)).then(() => process.exit(f ? 1 : 0));
}
