'use strict';
// V119 — « Commence sur ton PC, continue sur ton téléphone » : deux Kartouch (deux appareils) sur le même compte,
// via le faux Supabase branché sur le vrai SQL (supabase/amis.sql) dans le PostgreSQL de test.
const path = require('path');
const { execFileSync } = require('child_process');
const { startFakeSupabase } = require('./fake-supabase');
const ROOT = path.join(__dirname, '..');

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip('reprise sur tous les appareils', 'PostgreSQL de test absent (KARTOUCH_PG)');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('reprise sur tous les appareils', 'Playwright absent'); }
  const pgArgs = conn.split(/\s+/).filter(Boolean), db = 'kt_reprise_ui_' + process.pid;
  const psql = (d, sql, file) => execFileSync('psql', [...pgArgs, '-d', d, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(file ? ['-f', file] : ['-c', sql])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  psql('postgres', `create database ${db}`);
  let browser, sb;
  try {
    psql(db, null, path.join(__dirname, 'supabase-shim.sql'));
    psql(db, null, path.join(ROOT, 'supabase', 'amis.sql'));
    sb = await startFakeSupabase({ pgArgs, db });
    try { browser = await chromium.launch(); } catch (e) { return skip('reprise sur tous les appareils', 'Chromium non installé'); }
    const open = async () => {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const page = await ctx.newPage();
      await page.addInitScript(([u, k]) => { if (!sessionStorage.getItem('ktInit')) { sessionStorage.setItem('ktInit', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('jarvisSetupSeenV54', '1');
        localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k); } }, [sb.url, sb.anonKey]);
      await page.goto('file://' + path.join(ROOT, 'www', 'index.html'));
      await page.waitForSelector('#friendsBtn', { timeout: 15000 });
      page.on('dialog', d => d.accept());
      return page;
    };
    const PC = await open(), TEL = await open();
    // Compte créé sur le PC, puis connexion au même compte sur le « téléphone ».
    await PC.click('#friendsBtn'); await PC.click('#fSwitch');
    await PC.fill('#fPseudo', 'Aaron'); await PC.fill('#fEmail', 'aaron@test.fr'); await PC.fill('#fPass', 'motdepasse123');
    await PC.click('#friendsForm button[type=submit]'); await PC.waitForSelector('#fMyCode', { timeout: 15000 });
    await PC.evaluate(() => document.getElementById('friendsModal')?.classList.remove('open'));
    await TEL.click('#friendsBtn'); await TEL.fill('#fEmail', 'aaron@test.fr'); await TEL.fill('#fPass', 'motdepasse123');
    await TEL.click('#friendsForm button[type=submit]'); await TEL.waitForSelector('#fMyCode', { timeout: 15000 });
    await TEL.evaluate(() => document.getElementById('friendsModal')?.classList.remove('open'));

    // Même jeu des deux côtés (copies différentes : autre nom de fichier, autre date) → même empreinte.
    const rom = Array.from({ length: 300000 }, (_, i) => (i * 7 + 3) & 255);
    const add = (page, name) => page.evaluate(async ([rom, name]) => {
      const f = new File([new Uint8Array(rom)], name, { lastModified: name.length * 1000 }); await addToLibrary(f);
      const g = (await dbAll()).find(x => x.name === name); return { id: g.id, key: await KARTOUCH_CLOUD.keyForGame(g) };
    }, [rom, name]);
    const a = await add(PC, 'Pokemon Rouge Feu.gba'), b = await add(TEL, 'pokemon-rf (copie).gba');
    const js = await PC.evaluate(async () => { const u = new Uint8Array(300000).map((_, i) => (i * 7 + 3) & 255); const d = KARTOUCH_CLOUD.sha256js(u); const s = new Uint8Array(await crypto.subtle.digest('SHA-256', u)); return d.join() === s.join(); });
    ok(a.key && a.key === b.key && a.id !== b.id && js, 'reprise : le même jeu est reconnu sur les deux appareils (empreinte), jamais envoyé (V119)', JSON.stringify([a, b, js]));

    // Partie sur le PC, puis on quitte : le point de reprise part sur le compte.
    await PC.evaluate(async id => {
      const store = {}; window.EJS_core = 'mgba';
      window.EJS_emulator = { gameManager: { getState: () => new Uint8Array([5, 6, 7, 8]), getSaveFile: () => new Uint8Array([42, 42]), saveSaveFiles() {} }, storage: { states: { put: async (k, v) => { store[k] = v; }, get: async k => store[k] } } };
      currentGameId = id; currentFile = await gameFile(await dbGet(id)); emulatorStarted = true;
      const g = await dbGet(id); g.lastPlayed = Date.now() - 5000; await dbPut(g);
      await storeResumeState(await grabResumeState());
      emulatorStarted = false; currentFile = null;
    }, a.id);
    let sent = '';
    for (let i = 0; i < 30 && !sent; i++) { await PC.waitForTimeout(300); sent = psql(db, `select device || ':' || core || ':' || (state is not null) || ':' || (sram is not null) from resume_points`).trim(); }
    ok(sent === 'pc:mgba:true:true', 'reprise : en quittant sur le PC, la partie part sur le compte (état + sauvegarde, sans le jeu) (V119)', sent);

    // Sur le téléphone : l'accueil propose de continuer la partie du PC.
    await TEL.evaluate(async () => { await KARTOUCH_CLOUD.refreshRemote(); KARTOUCH_SIMPLE.render(); });
    const card = await TEL.evaluate(() => document.querySelector('.sh-continue')?.innerText || '');
    ok(/Pokemon Rouge Feu/.test(card) && /Joué sur ton PC/.test(card), 'reprise : le téléphone affiche « Continuer — joué sur ton PC » (V119)', card.replace(/\s+/g, ' ').slice(0, 200));

    // « Continuer » : même émulateur → la partie reprend à la seconde près.
    const res = await TEL.evaluate(async () => {
      const loaded = []; window.startRom = async () => { window.EJS_core = 'mgba'; window.EJS_emulator = { gameManager: { loadState: s => loaded.push([...s]), getState: () => new Uint8Array([1]) }, storage: { states: { get: async () => null, put: async () => {} } } }; emulatorStarted = true; return {}; };
      document.getElementById('shContinue').click();
      for (let i = 0; i < 40 && !loaded.length; i++) await new Promise(r => setTimeout(r, 150));
      await new Promise(r => setTimeout(r, 200));
      return { loaded: JSON.stringify(loaded), msg: document.getElementById('msg')?.innerText || '' };
    });
    ok(res.loaded === '[[5,6,7,8]]' && /reprise là où tu l’avais laissée sur ton PC/.test(res.msg), 'reprise : « Continuer » sur le téléphone reprend la partie du PC à la seconde près (V119)', JSON.stringify(res));

    // Émulateur différent : on reprend la sauvegarde du jeu (dernier point de sauvegarde).
    const res2 = await TEL.evaluate(async id => {
      emulatorStarted = false; const g = await dbGet(id); g.resumeAt = 0; g.lastPlayed = 0; await dbPut(g); libraryGames = await dbAll();
      const files = {}; window.startRom = async () => { window.EJS_core = 'autre_coeur'; window.EJS_emulator = { gameManager: { loadState() { throw new Error('non'); }, getSaveFilePath: () => '/data/save.srm', FS: { writeFile: (p, d) => { files[p] = [...d]; } }, loadSaveFiles() {}, restart() {} }, storage: { states: { get: async () => null } } }; emulatorStarted = true; return {}; };
      await playLibraryGame(await dbGet(id), true);
      for (let i = 0; i < 40 && !Object.keys(files).length; i++) await new Promise(r => setTimeout(r, 150));
      await new Promise(r => setTimeout(r, 200));
      return { files: JSON.stringify(files), msg: document.getElementById('msg')?.innerText || '' };
    }, b.id);
    ok(res2.files === '{"/data/save.srm":[42,42]}' && /dernier point de sauvegarde/.test(res2.msg), 'reprise : émulateur différent → la sauvegarde du jeu faite sur le PC est reprise (V119)', JSON.stringify(res2));

    // Le téléphone ne se propose pas sa propre partie comme « jouée ailleurs ».
    const own = await TEL.evaluate(async id => {
      emulatorStarted = false; const g = await dbGet(id);
      await KARTOUCH_CLOUD.push({ g, state: new Uint8Array([9]), sram: null, core: 'mgba', playedAt: Date.now() });
      await KARTOUCH_CLOUD.refreshRemote(); return { far: KARTOUCH_CLOUD.latest([]).remote, newer: await KARTOUCH_CLOUD.newerFor({ ...g, resumeAt: 0, lastPlayed: 0 }) };
    }, b.id);
    const pcSees = await PC.evaluate(async () => { await KARTOUCH_CLOUD.refreshRemote(); KARTOUCH_SIMPLE.render(); return document.querySelector('.sh-continue')?.innerText || ''; });
    ok(own.far === null && own.newer === null && /Joué sur ton téléphone/.test(pcSees) === false && /Joué sur/.test(pcSees),
      'reprise : chaque appareil voit la partie de l’autre, jamais la sienne (V119)', JSON.stringify(own) + ' | ' + pcSees.replace(/\s+/g, ' ').slice(0, 160));

    // Téléphone Android (lecteur intégré, plugin simulé) : la partie du PC est préparée avant le lancement,
    // et la partie jouée sur le téléphone repart sur le compte au retour dans Kartouch.
    const ctxA = await browser.newContext(); const AND = await ctxA.newPage();
    await AND.addInitScript(([u, k, rom]) => {
      if (!sessionStorage.getItem('ktInit')) { sessionStorage.setItem('ktInit', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('jarvisSetupSeenV54', '1');
        localStorage.setItem('retrovaSupabaseUrl', u); localStorage.setItem('retrovaSupabaseKey', k); }
      const bytes = new Uint8Array(rom), b64 = a => { let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
      window.__and = { written: [], files: {} };
      const plugin = {
        readBytes: async ({ offset, length }) => ({ data: b64(bytes.subarray(offset, offset + length)), size: bytes.length }),
        writeGameData: async o => { window.__and.written.push(o); return { ok: true }; },
        readGameData: async () => window.__and.files,
        listCores: async () => ({ cores: { mgba: true } }), play: async () => ({ ok: true }),
        addListener: () => ({ remove() {} })
      };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { JarvisLauncher: plugin } };
    }, [sb.url, sb.anonKey, rom]);
    AND.on('dialog', d => d.accept());
    await AND.goto('file://' + path.join(ROOT, 'www', 'index.html')); await AND.waitForSelector('#friendsBtn', { timeout: 15000 });
    await AND.click('#friendsBtn'); await AND.fill('#fEmail', 'aaron@test.fr'); await AND.fill('#fPass', 'motdepasse123');
    await AND.click('#friendsForm button[type=submit]'); await AND.waitForSelector('#fMyCode', { timeout: 15000 });
    const andRes = await AND.evaluate(async ([size]) => {
      await dbPut({ id: 'android:content://jeu', name: 'Pokemon RF.gba', size, system: 'GAME BOY ADVANCE', ext: 'gba', native: { engine: 'core:mgba', android: true, path: 'content://jeu' },
        androidFile: { uri: 'content://jeu', name: 'Pokemon RF.gba', size }, data: null, addedAt: 1, lastPlayed: 0, totalTime: 0 });
      libraryGames = await dbAll(); const g = await dbGet('android:content://jeu');
      const key = await KARTOUCH_CLOUD.keyForGame(g);
      let resumeFlag = null; window.startRom = async () => { resumeFlag = resumeAndroidRequested; return null; };
      await playLibraryGame(await dbGet('android:content://jeu'), true);
      const w = window.__and.written[0] || {};
      // Le joueur joue sur le téléphone, puis revient dans Kartouch.
      window.__and.files = { resume: btoa(String.fromCharCode(7, 7, 7)), resumeAt: Date.now() + 60000 };
      await KARTOUCH_CLOUD.afterAndroidGame();
      return { key, gameId: w.gameId, resume: w.resume ? [...atob(w.resume)].map(c => c.charCodeAt(0)).join() : '', srm: w.srm ? [...atob(w.srm)].map(c => c.charCodeAt(0)).join() : '', resumeFlag };
    }, [rom.length]);
    ok(andRes.key === a.key && andRes.gameId === 'Pokemon_RF_300000' && andRes.resume === '9' && andRes.srm === '42,42' && andRes.resumeFlag === true,
      'reprise Android : la dernière partie (autre appareil) est copiée dans le lecteur intégré avant « Continuer » (V119)', JSON.stringify(andRes));
    const fromPhone = psql(db, `select device || ':' || core || ':' || length(state) from resume_points`).trim();
    ok(/^android:mgba:\d+$/.test(fromPhone), 'reprise Android : au retour du lecteur intégré, la partie du téléphone part sur le compte (V119)', fromPhone);
    await ctxA.close();
  } finally {
    try { await browser?.close(); } catch (e) {}
    try { sb?.close(); } catch (e) {}
    try { psql('postgres', `drop database if exists ${db} with (force)`); } catch (e) {}
  }
};
