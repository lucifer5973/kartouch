/* =====================================================================
   V98 — « Recommencer du début » (jeux joués dans Kartouch, navigateur)
   Un jeu qui a une sauvegarde en jeu repart toujours de cette sauvegarde : pour refaire une partie neuve,
   Kartouch met de côté la sauvegarde du jeu (et son point de reprise), puis relance le jeu.
   - Rien n'est effacé pour de bon : l'ancienne partie est gardée dans la fiche du jeu (3 au maximum)
     et peut être récupérée avec ↩.
   - Les états sauvegardés à la main (emplacements 1 à 8) ne sont pas touchés.
   - Émulateurs PC et Android : ils gèrent leurs sauvegardes eux-mêmes → on explique quoi faire.
   ===================================================================== */
(function(){
  const SKIP_DB = /^EmulatorJS-(core|roms|bios)$/i;
  const STATES_DB = /^EmulatorJS-states$/i;
  const MAX_BACKUPS = 3;
  const lower = s => String(s || '').toLowerCase();
  const stripExt = n => String(n || '').replace(/^.*[\/\\]/, '').replace(/\.[^.]+$/, '');
  const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const openDb = name => new Promise((ok, ko) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('base ' + name + ' occupée')); });

  // Noms sous lesquels l'émulateur a pu ranger la sauvegarde de ce jeu (sans extension, en minuscules).
  function baseNames(g){
    const set = new Set();
    for (const n of [g.saveBase, g.launchName, g.name]) if (n) set.add(lower(stripExt(n)));
    set.delete('');
    return set;
  }
  // Sauvegarde en jeu (.srm, .sav, .dsv…) : dernier élément du chemin = nom du jeu + une extension.
  function isGameSave(key, bases){
    if (typeof key !== 'string') return false;
    const last = key.replace(/^.*[\/\\]/, '');
    if (!/\.[a-z0-9]{2,5}$/i.test(last) || /\.state$/i.test(last)) return false;
    return bases.has(lower(stripExt(last)));
  }
  // Point de reprise automatique (emplacement 9) : « <jeu>[.<ext>].slot9.state ».
  function isResumePoint(key, bases){
    if (typeof key !== 'string') return false;
    const m = /^(.*)\.slot9\.state$/i.exec(key); if (!m) return false;
    const b = lower(m[1]);
    return bases.has(b) || bases.has(lower(stripExt(b)));
  }

  async function forEachEntry(match, onEntry){
    const list = indexedDB.databases ? await indexedDB.databases() : [];
    for (const info of list){
      if (!info.name || SKIP_DB.test(info.name) || (typeof JDB_NAME !== 'undefined' && info.name === JDB_NAME)) continue;
      const db = await openDb(info.name);
      try {
        const names = [...db.objectStoreNames]; if (!names.length) continue;
        const tx = db.transaction(names, 'readwrite');
        const found = [];
        await Promise.all(names.map(n => new Promise((ok, ko) => {
          const st = tx.objectStore(n), c = st.openCursor();
          c.onsuccess = () => { const cur = c.result; if (!cur) return ok(); if (match(info.name, cur.primaryKey)) found.push({ db: info.name, store: n, key: cur.primaryKey, value: cur.value, inline: st.keyPath != null, cur }); cur.continue(); };
          c.onerror = () => ko(c.error);
        })));
        for (const e of found) await onEntry(e, tx.objectStore(e.store));
        await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
      } finally { db.close(); }
    }
  }

  // Met de côté puis retire la sauvegarde du jeu et son point de reprise. Renvoie le nombre d'éléments.
  async function backupAndClear(g){
    const bases = baseNames(g), entries = [];
    await forEachEntry(
      (dbName, key) => STATES_DB.test(dbName) ? isResumePoint(key, bases) : isGameSave(key, bases),
      async (e, st) => { entries.push({ db: e.db, store: e.store, key: e.key, value: e.value, inline: e.inline }); await req(st.delete(e.key)); }
    );
    try { localStorage.removeItem('jarvisStateCore:' + [...entries].find(e => STATES_DB.test(e.db))?.key); } catch (e) {}
    const cur = await dbGet(g.id) || g;
    if (entries.length){
      cur.saveBackups = [{ at: Date.now(), entries }, ...(cur.saveBackups || [])].slice(0, MAX_BACKUPS);
    }
    delete cur.resumeAt;
    cur.freshStartAt = Date.now();
    await dbPut(cur); libraryGames = await dbAll();
    return entries.length;
  }

  // Remet l'ancienne partie la plus récente (remplace la partie en cours de ce jeu).
  async function restoreBackup(g){
    const cur = await dbGet(g.id) || g;
    const b = (cur.saveBackups || [])[0]; if (!b) return 0;
    const bases = baseNames(cur);
    // La nouvelle partie est retirée (sans copie : le joueur a choisi de revenir à l'ancienne).
    await forEachEntry((dbName, key) => STATES_DB.test(dbName) ? isResumePoint(key, bases) : isGameSave(key, bases), async (e, st) => { await req(st.delete(e.key)); });
    const byDb = new Map(); for (const e of b.entries) { if (!byDb.has(e.db)) byDb.set(e.db, []); byDb.get(e.db).push(e); }
    for (const [name, list] of byDb){
      const db = await openDb(name);
      try {
        const stores = [...new Set(list.map(e => e.store))].filter(s => db.objectStoreNames.contains(s)); if (!stores.length) continue;
        const tx = db.transaction(stores, 'readwrite');
        for (const e of list) if (stores.includes(e.store)) { const st = tx.objectStore(e.store); if (st.keyPath != null) st.put(e.value); else st.put(e.value, e.key); }
        await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
      } finally { db.close(); }
    }
    cur.saveBackups = cur.saveBackups.slice(1);
    if (b.entries.some(e => STATES_DB.test(e.db))) cur.resumeAt = b.at;
    await dbPut(cur); libraryGames = await dbAll();
    return b.entries.length;
  }

  const isBrowserGame = g => g && !g.native && !g.androidFile;
  async function stopIfRunning(id){
    if (currentGameId === id && (emulatorStarted || window.EJS_emulator)){
      await stopOldEmulator();
      await new Promise(r => setTimeout(r, 700)); // laisse l'émulateur finir d'écrire la sauvegarde
      try { setHomeMode(true); } catch (e) {}
    }
  }

  window.jarvisFreshStart = async function(id){
    const g = await dbGet(id); if (!g) return;
    if (!isBrowserGame(g)){
      const where = g.native && !g.native.android ? 'l’émulateur PC' : 'l’application Android';
      setMessage(`ℹ <b>${escapeHtml(g.name)}</b> se joue dans ${where}, qui garde ses sauvegardes lui-même : pour recommencer, choisis <b>Nouvelle partie</b> dans le menu du jeu (ou un autre emplacement de sauvegarde / carte mémoire).`, 'warn');
      return;
    }
    if (!confirm(`Recommencer « ${g.name} » du début ?\n\nTa partie actuelle n’est pas effacée : Kartouch la met de côté, et tu pourras la récupérer avec le bouton ↩.`)) return;
    try {
      await stopIfRunning(id);
      const n = await backupAndClear(g);
      logDiag('NOUVELLE PARTIE', `${g.name} : ${n} élément(s) de sauvegarde mis de côté`, 'ok');
      await playLibraryGame(await dbGet(id), false);
      const deadline = Date.now() + 30000;
      const note = () => {
        if (currentGameId !== id) return;
        if (!emulatorStarted && Date.now() < deadline) return setTimeout(note, 500);
        setMessage(`🆕 <b>${escapeHtml(g.name)}</b> repart du début.` + (n ? ` Ton ancienne partie est gardée : <button type="button" onclick="jarvisRestoreSave('${id.replace(/'/g, "\\'")}')">↩ RÉCUPÉRER MON ANCIENNE PARTIE</button>` : ' (aucune sauvegarde à mettre de côté)'), 'ok');
      };
      setTimeout(note, 500);
    } catch (e) {
      setMessage('❌ Impossible de recommencer ce jeu : ' + escapeHtml(e.message || String(e)) + '. Ta partie n’a pas été touchée.', 'err');
      logDiag('NOUVELLE PARTIE', e.message || String(e), 'err');
    }
  };

  window.jarvisRestoreSave = async function(id){
    const g = await dbGet(id); if (!g || !(g.saveBackups || []).length) { setMessage('Aucune ancienne partie à récupérer pour ce jeu.', 'warn'); return; }
    const when = new Date(g.saveBackups[0].at).toLocaleString('fr-FR');
    if (!confirm(`Récupérer l’ancienne partie de « ${g.name} » (mise de côté le ${when}) ?\n\nLa partie recommencée depuis sera remplacée.`)) return;
    try {
      await stopIfRunning(id);
      await restoreBackup(g);
      logDiag('NOUVELLE PARTIE', `${g.name} : ancienne partie récupérée`, 'ok');
      setMessage(`↩ Ancienne partie de <b>${escapeHtml(g.name)}</b> récupérée : relance le jeu pour la retrouver.`, 'ok');
      try { renderLibrary(); } catch (e) {}
    } catch (e) { setMessage('❌ Récupération impossible : ' + escapeHtml(e.message || String(e)), 'err'); }
  };

  // Nom du fichier tel que l'émulateur le voit (sert à retrouver sa sauvegarde plus tard).
  window.jarvisRememberSaveBase = async function(){
    try {
      if (!currentGameId || !window.EJS_gameName) return;
      const g = await dbGet(currentGameId); if (!g || g.saveBase === window.EJS_gameName) return;
      g.saveBase = window.EJS_gameName; await dbPut(g);
    } catch (e) {}
  };

  // ---------- boutons ⟲ (et ↩ quand une ancienne partie est gardée) ----------
  function addButtons(container, id, before){
    const g = libraryGames.find(x => x.id === id); if (!g || container.querySelector('[data-fresh]')) return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.fresh = id; b.textContent = '⟲';
    b.title = 'Recommencer du début (l’ancienne partie est gardée)'; b.onclick = () => window.jarvisFreshStart(id);
    before ? before.before(b) : container.appendChild(b);
    if ((g.saveBackups || []).length){
      const r = document.createElement('button'); r.type = 'button'; r.dataset.restore = id; r.textContent = '↩';
      r.title = 'Récupérer l’ancienne partie'; r.onclick = () => window.jarvisRestoreSave(id);
      b.after(r);
    }
  }
  const prevRenderHome = renderHome;
  renderHome = function(){
    const out = prevRenderHome.apply(this, arguments);
    document.querySelectorAll('#homeRecent .home-game, #homeFavorites .home-game').forEach(card => {
      const id = card.querySelector('[data-home-play]')?.dataset.homePlay; const acts = card.querySelector('.home-game-actions');
      if (id && acts) addButtons(acts, id, acts.querySelector('[data-home-fav]'));
    });
    return out;
  };
  const prevRenderLibrary = renderLibrary;
  renderLibrary = function(){
    const out = prevRenderLibrary.apply(this, arguments);
    document.querySelectorAll('#libraryList .library-row').forEach(row => {
      const id = row.querySelector('[data-lib-play]')?.dataset.libPlay; if (id) addButtons(row, id, row.querySelector('[data-lib-fav]'));
    });
    return out;
  };
  Object.assign(window, { jarvisBackupAndClearSaves: backupAndClear, jarvisRestoreSaveBackup: restoreBackup });
  try { renderLibrary(); } catch (e) {}
})();
