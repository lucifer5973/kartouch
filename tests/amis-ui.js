'use strict';
// V102 — liste d'amis de bout en bout : deux Kartouch (deux navigateurs séparés) deviennent amis,
// via un faux Supabase branché sur le vrai SQL (supabase/amis.sql) dans le PostgreSQL de test.
const path = require('path');
const { execFileSync } = require('child_process');
const { startFakeSupabase } = require('./fake-supabase');
const ROOT = path.join(__dirname, '..');

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip('liste d’amis dans l’interface', 'PostgreSQL de test absent (KARTOUCH_PG)');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('liste d’amis dans l’interface', 'Playwright absent'); }
  const pgArgs = conn.split(/\s+/).filter(Boolean), db = 'retrova_amis_ui_' + process.pid;
  const psql = (d, sql, file) => execFileSync('psql', [...pgArgs, '-d', d, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(file ? ['-f', file] : ['-c', sql])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  psql('postgres', `create database ${db}`);
  let browser, sb;
  try {
    psql(db, null, path.join(__dirname, 'supabase-shim.sql'));
    psql(db, null, path.join(ROOT, 'supabase', 'amis.sql'));
    sb = await startFakeSupabase({ pgArgs, db });
    try { browser = await chromium.launch(); } catch (e) { return skip('liste d’amis dans l’interface', 'Chromium non installé'); }
    const open = async () => {
      const ctx = await browser.newContext(); const page = await ctx.newPage(); await page.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); if (!localStorage.getItem('kartouchSimple')) localStorage.setItem('kartouchSimple', '0'); if (!localStorage.getItem('kartouchLang')) localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} }); 
      await page.addInitScript(([u, k]) => { localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k); }, [sb.url, sb.anonKey]);
      await page.goto('file://' + path.join(ROOT, 'www', 'index.html'));
      await page.waitForSelector('#friendsBtn', { timeout: 15000 });
      page.on('dialog', d => d.accept());
      return page;
    };
    const A = await open(), K = await open();
    const register = async (page, pseudo, email) => {
      await page.click('#friendsBtn'); await page.click('#fSwitch');
      await page.fill('#fPseudo', pseudo); await page.fill('#fEmail', email); await page.fill('#fPass', 'motdepasse123');
      await page.click('#friendsForm button[type=submit]');
      await page.waitForSelector('#fMyCode', { timeout: 15000 });
      return (await page.textContent('#fMyCode')).trim();
    };
    const codeA = await register(A, 'Aaron', 'aaron@test.fr');
    const codeK = await register(K, 'Kevin', 'kevin@test.fr');
    ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(codeA) && codeA !== codeK, 'amis (interface) : compte en ligne créé, code ami affiché (V102)', codeA + ' / ' + codeK);

    // V142 — la liste se rafraîchit pendant qu'on tape le code : le début du code ne doit pas s'effacer.
    await K.click('#fCode'); await K.keyboard.type(codeA.slice(0, 5));
    await K.evaluate(() => JARVIS_FRIENDS.refreshLists().then(() => JARVIS_FRIENDS.render()));
    await K.keyboard.type(codeA.slice(5));
    const typed = await K.evaluate(() => ({ v: document.getElementById('fCode').value, focus: document.activeElement?.id }));
    ok(typed.v === codeA && typed.focus === 'fCode', 'amis (interface) : le code ami tapé reste en place quand la liste se rafraîchit (V142)', JSON.stringify(typed));
    await K.click('#fAdd button');
    await K.waitForFunction(() => /Demande envoyée/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(await K.evaluate(() => document.getElementById('fCode').value === ''), 'amis (interface) : le champ se vide une fois la demande envoyée');
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists());
    const badge = await A.textContent('#friendsBtn');
    await A.click('[data-accept]');
    await A.waitForFunction(() => /maintenant amis/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(/1 (demande|request)/.test(badge), 'amis (interface) : la demande apparaît chez l’autre (bouton AMIS)', badge);

    // Kevin joue à un jeu → Aaron le voit en ligne avec le nom du jeu.
    await K.evaluate(async () => {
      await dbPut({ id: 'amis:pk', name: 'Pokemon Rouge Feu.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: Date.now(), addedAt: 1, totalTime: 0 });
      libraryGames = await dbAll(); currentGameId = 'amis:pk'; emulatorStarted = true; await JARVIS_FRIENDS.heartbeat();
    });
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists());
    const row = await A.textContent('#friendsBody');
    ok(/Kevin/.test(row) && /joue à Pokemon Rouge Feu/.test(row) && /Game Boy Advance/.test(row) && !!(await A.$('.friend-dot.on')), 'amis (interface) : ami en ligne, avec le jeu en cours', row.slice(0, 300));

    await A.click('[data-emoji="🔥"]');
    await K.evaluate(() => JARVIS_FRIENDS.pollReactions());
    const toast = await K.textContent('#friendToasts');
    ok(/🔥/.test(toast) && /Aaron/.test(toast), 'amis (interface) : réaction 🔥 reçue par l’ami', toast);

    // V104 — discussion entre amis et recommandation de jeu
    await K.evaluate(() => JARVIS_FRIENDS.refreshLists());
    await K.click('[data-chat]'); await K.waitForSelector('#fMsg');
    await K.fill('#fMsg', 'Salut Aaron, tu joues ce soir ?'); await K.click('#cForm button[type=submit]');
    await K.waitForFunction(() => /Salut Aaron/.test(document.getElementById('cList')?.textContent || ''), null, { timeout: 10000 });
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists());
    const badgeMsg = await A.textContent('#friendsBtn');
    await A.click('[data-chat]'); await A.waitForFunction(() => /Salut Aaron/.test(document.getElementById('cList')?.textContent || ''), null, { timeout: 10000 });
    ok(/💬 1/.test(badgeMsg), 'messages (interface) : message reçu, pastille 💬 sur le bouton AMIS (V104)', badgeMsg);
    await A.evaluate(async () => { await dbPut({ id: 'amis:mf', name: 'Metroid Fusion.gba', system: 'Game Boy Advance', ext: 'gba', size: 1, lastPlayed: Date.now(), addedAt: 1, totalTime: 0 }); libraryGames = await dbAll(); });
    await A.click('#cPick'); await A.selectOption('#cGame', { label: 'Metroid Fusion · Game Boy Advance' }); await A.click('#cGameForm button[type=submit]');
    await K.evaluate(() => JARVIS_FRIENDS.loadChat());
    const card = await K.textContent('#cList');
    ok(/Je te recommande : Metroid Fusion/.test(card) && /marche sur Kartouch/.test(card), 'messages (interface) : jeu recommandé depuis la bibliothèque (nom + console seulement)', card.slice(-200));
    await K.fill('#fMsg', 'regarde www.arnaque-roms.com'); await K.click('#cForm button[type=submit]');
    await K.waitForFunction(() => /liens sont interdits/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(true, 'messages (interface) : un lien est refusé avec une explication');
    await K.click('#cBack'); await A.click('#cBack');
    await K.uncheck('#fShow'); await K.waitForTimeout(300);
    await A.evaluate(() => JARVIS_FRIENDS.refreshLists());
    ok(!/joue à/.test(await A.textContent('#friendsBody')), 'amis (interface) : « montrer à quoi je joue » décoché → jeu caché');

    // V104 — signaler un message puis bloquer
    await A.click('[data-chat]'); await A.waitForSelector('[data-report]');
    await A.click('[data-report]'); await A.click('[data-reason="0"]');
    await A.waitForFunction(() => /est bloqué et le message est signalé/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    await A.waitForFunction(() => /JOUEURS BLOQUÉS/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 }).catch(() => {});
    const rep = psql(db, `select reported_pseudo || '|' || message_body || '|' || reason from reports`).trim();
    ok(rep === 'Kevin|Salut Aaron, tu joues ce soir ?|Insultes ou harcèlement' && /JOUEURS BLOQUÉS/.test(await A.textContent('#friendsBody')),
      'messages (interface) : signaler (copie gardée pour la modération) puis bloquer', rep);
    // Session gardée après un rechargement, déconnexion, mauvais mot de passe en français.
    await A.reload(); await A.waitForSelector('#friendsBtn');
    await A.waitForFunction(() => JARVIS_FRIENDS.state().me?.pseudo === 'Aaron', null, { timeout: 10000 });
    await A.click('#friendsBtn'); await A.click('#fLogout');
    await A.fill('#fEmail', 'aaron@test.fr'); await A.fill('#fPass', 'mauvais-mdp'); await A.click('#friendsForm button[type=submit]');
    await A.waitForFunction(() => /incorrect/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(true, 'amis (interface) : session gardée au redémarrage, déconnexion, erreurs en français');

    await K.click('#fDelete');
    await K.waitForFunction(() => /Compte en ligne supprimé/.test(document.getElementById('friendsBody').textContent), null, { timeout: 10000 });
    ok(psql(db, `select count(*) from profiles where pseudo = 'Kevin'`).trim() === '0', 'amis (interface) : « supprimer mon compte en ligne » efface tout');
  } catch (e) {
    ok(false, 'amis (interface) : plantage du test', String(e.message || e).slice(0, 400));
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
