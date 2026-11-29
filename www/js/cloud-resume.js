// V119 — « Commence sur ton PC, continue sur ton téléphone » (et l'inverse).
// Avec un compte Kartouch, chaque fois que tu quittes une partie (ou que Kartouch passe en arrière-plan), le point
// de reprise du jeu part sur ton compte : l'état de la partie + la sauvegarde du jeu, compressés. Sur l'autre
// appareil, « Continuer » reprend là où tu t'étais arrêté.
//   - Le jeu lui-même n'est JAMAIS envoyé : chaque appareil a sa propre copie du jeu. On les reconnaît grâce à une
//     empreinte du fichier (début + fin + taille), la même partout.
//   - Même émulateur des deux côtés (GBA, Game Boy, SNES…) → reprise à la seconde près.
//     Sinon (ou si l'état est refusé) → la sauvegarde faite dans le jeu est reprise (dernier point de sauvegarde).
//   - Réglable : ⚙ Réglages → « Reprendre mes parties sur tous mes appareils ».
(function(){
  const LS_ON = 'kartouchCloudResume';
  const $ = id => document.getElementById(id);
  const t = (k, v) => window.KT ? window.KT.t(k, v) : k;
  const ANDROID = typeof IS_ANDROID !== 'undefined' && IS_ANDROID;
  const DEVICE = ANDROID ? 'android' : 'pc';
  const enabled = () => { try { return localStorage.getItem(LS_ON) !== '0'; } catch (e) { return true; } };
  const signedIn = () => !!window.JARVIS_FRIENDS?.signedIn?.();
  const rpc = (fn, args) => window.JARVIS_FRIENDS.rpc(fn, args);
  const log = (m, lvl) => { try { logDiag('REPRISE EN LIGNE', m, lvl || 'info'); } catch (e) {} };

  // ---------- empreinte du jeu (identique sur PC, téléphone et navigateur) ----------
  const HEAD = 1 << 20, TAIL = 65536;
  async function sha256(bytes){
    if (window.crypto?.subtle) { try { return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); } catch (e) {} }
    return sha256js(bytes);
  }
  // Repli (pages ouvertes en file://, où crypto.subtle manque) : SHA-256 en JavaScript.
  function sha256js(msg){
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const len = msg.length, total = ((len + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
    m.set(msg); m[len] = 0x80; const dv = new DataView(m.buffer);
    dv.setUint32(total - 4, (len * 8) >>> 0); dv.setUint32(total - 8, Math.floor(len / 0x20000000));
    const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    const out = new Uint8Array(32); const ov = new DataView(out.buffer); H.forEach((x, i) => ov.setUint32(i * 4, x)); return out;
  }
  async function keyOf(head, tail, size){
    const buf = new Uint8Array(head.length + tail.length + 8); buf.set(head, 0); buf.set(tail, head.length);
    new DataView(buf.buffer).setFloat64(head.length + tail.length, size, true);
    const d = await sha256(buf); return 'k' + [...d.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function keyOfFile(f){
    if (!f || !f.size) return null;
    const head = new Uint8Array(await f.slice(0, Math.min(f.size, HEAD)).arrayBuffer());
    const tail = new Uint8Array(await f.slice(Math.max(0, f.size - TAIL)).arrayBuffer());
    return keyOf(head, tail, f.size);
  }
  async function keyOfAndroid(uri, size){
    if (!uri || !size || typeof AndroidLauncher !== 'function') return null;
    const read = async (off, len) => { const r = await AndroidLauncher().readBytes({ uri, offset: off, length: len }); return Uint8Array.from(atob(r.data || ''), c => c.charCodeAt(0)); };
    return keyOf(await read(0, Math.min(size, HEAD)), await read(Math.max(0, size - TAIL), Math.min(size, TAIL)), size);
  }
  // Clé gardée dans la fiche du jeu : calculée une seule fois.
  async function keyForGame(g, file){
    if (!g) return null; if (g.ckey) return g.ckey;
    let k = null;
    try { k = file ? await keyOfFile(file) : g.androidFile ? await keyOfAndroid(g.androidFile.uri, g.androidFile.size || g.size) : (!g.native ? await keyOfFile(await gameFile(g)) : null); } catch (e) { log('empreinte : ' + (e.message || e), 'warn'); }
    if (k) { try { const cur = await dbGet(g.id); if (cur) { cur.ckey = k; await dbPut(cur); } g.ckey = k; const lg = (typeof libraryGames !== 'undefined' ? libraryGames : []).find(x => x.id === g.id); if (lg) lg.ckey = k; } catch (e) {} }
    return k;
  }

  // ---------- compression + base64 ----------
  const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function pack(bytes){
    if (!bytes || !bytes.length) return null;
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (typeof CompressionStream === 'function') {
      try { const z = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); return 'gz:' + toB64(z); } catch (e) {}
    }
    return 'raw:' + toB64(u8);
  }
  async function unpack(s){
    if (!s) return null;
    if (s.startsWith('raw:')) return fromB64(s.slice(4));
    if (s.startsWith('gz:')) return new Uint8Array(await new Response(new Blob([fromB64(s.slice(3))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return null;
  }

  // ---------- envoi ----------
  const devName = () => ANDROID ? t('device_phone') : t('device_pc');
  let lastPush = {};
  // Ce que CET appareil a envoyé lui-même (pour ne pas se proposer sa propre partie comme « jouée ailleurs »).
  const MINE = 'kartouchCloudMine';
  const mine = () => { try { return JSON.parse(localStorage.getItem(MINE) || '{}'); } catch (e) { return {}; } };
  const isMine = r => { const at = mine()[r.game_key]; return !!at && Math.abs(Date.parse(at) - Date.parse(r.played_at)) < 1000; };
  function remember(key, at){ const m = mine(); m[key] = at; const keys = Object.keys(m); if (keys.length > 400) delete m[keys[0]]; try { localStorage.setItem(MINE, JSON.stringify(m)); } catch (e) {} }
  async function push({ g, file, state, sram, core, playedAt }){
    if (!enabled() || !signedIn() || !g || (!state && !sram)) return false;
    try {
      const key = await keyForGame(g, file); if (!key) return false;
      // Même partie envoyée il y a moins de 5 s (quitter déclenche deux enregistrements) : une seule fois.
      const sig = (state?.length || 0) + ':' + (sram?.length || 0);
      if (lastPush[key] && lastPush[key].sig === sig && Date.now() - lastPush[key].at < 5000) return true;
      const [ps, pr] = [await pack(state), await pack(sram)];
      if (ps && ps.length > 6000000) return false; // trop gros (PS1, N64 lourds) : on n'envoie que la sauvegarde du jeu
      const at = await rpc('put_resume_point', { p_game_key: key, p_title: String(g.name || 'Jeu').replace(/\.[^.]+$/, '').slice(0, 120), p_system: g.system || null,
        p_core: core || null, p_device: DEVICE, p_device_name: devName(), p_state: ps, p_sram: pr, p_played_at: new Date(playedAt || Date.now()).toISOString() });
      remember(key, typeof at === 'string' ? at : new Date(playedAt || Date.now()).toISOString());
      lastPush[key] = { sig, at: Date.now() }; log(`envoyé : ${g.name} (${Math.round(((ps || '').length + (pr || '').length) / 1024)} Ko)`, 'ok');
      return true;
    } catch (e) { log('envoi impossible : ' + (e.message || e), 'warn'); return false; }
  }

  // ---------- réception ----------
  // Renvoie le point de reprise en ligne s'il est PLUS RÉCENT que la dernière partie sur cet appareil.
  async function newerFor(g, file){
    if (!enabled() || !signedIn() || !g) return null;
    try {
      const key = await keyForGame(g, file); if (!key) return null;
      const rows = await rpc('get_resume_point', { p_game_key: key }); const r = Array.isArray(rows) ? rows[0] : rows;
      if (!r || isMine(r)) return null;
      const at = Date.parse(r.played_at) || 0, local = Math.max(g.resumeAt || 0, g.lastPlayed || 0);
      if (at <= local + 2000) return null;
      return { ...r, at, state: await unpack(r.state), sram: await unpack(r.sram) };
    } catch (e) { log('lecture impossible : ' + (e.message || e), 'warn'); return null; }
  }
  async function listRemote(){
    if (!enabled() || !signedIn()) return [];
    try { const rows = await rpc('my_resume_points', {}); return Array.isArray(rows) ? rows : []; } catch (e) { return []; }
  }

  // ---------- navigateur (PC, ou jeu du navigateur sur téléphone) ----------
  let pending = null; // { gameId, cloud }
  const origGrab = window.grabResumeState;
  if (typeof origGrab === 'function') {
    window.grabResumeState = grabResumeState = async function(){
      const snap = await origGrab.apply(this, arguments);
      if (snap) { snap.file = typeof currentFile !== 'undefined' ? currentFile : null; snap.sram = readSram(); }
      return snap;
    };
  }
  const origStore = window.storeResumeState;
  if (typeof origStore === 'function') {
    window.storeResumeState = storeResumeState = async function(snap){
      const r = await origStore.apply(this, arguments);
      if (snap) { const g = await dbGet(snap.gameId); push({ g, file: snap.file, state: snap.state, sram: snap.sram, core: snap.core, playedAt: Date.now() }); }
      return r;
    };
  }
  const origSave = window.saveResumePoint;
  if (typeof origSave === 'function') {
    window.saveResumePoint = saveResumePoint = async function(reason){
      const ok = await origSave.apply(this, arguments);
      if (ok && reason !== 'auto') pushStored();
      return ok;
    };
  }
  function readSram(){
    const gm = window.EJS_emulator?.gameManager; if (!gm) return null;
    try { const s = gm.getSaveFile?.(false); if (s && s.length) return new Uint8Array(s); } catch (e) {}
    try { const p = gm.getSaveFilePath?.(); if (p && gm.FS?.analyzePath?.(p).exists) return new Uint8Array(gm.FS.readFile(p)); } catch (e) {}
    return null;
  }
  async function pushStored(){
    const emu = window.EJS_emulator; if (!enabled() || !signedIn() || !emu?.storage?.states?.get || !currentGameId) return false;
    try {
      try { emu.gameManager?.saveSaveFiles?.(); } catch (e) {}
      const state = await emu.storage.states.get(resumeKey());
      return push({ g: await dbGet(currentGameId), file: currentFile, state, sram: readSram(), core: window.EJS_core, playedAt: Date.now() });
    } catch (e) { return false; }
  }
  async function pushCurrent(){
    const gm = window.EJS_emulator?.gameManager;
    if (!enabled() || !signedIn() || !gm || typeof emulatorStarted === 'undefined' || !emulatorStarted || !currentGameId) return false;
    try { gm.saveSaveFiles?.(); } catch (e) {}
    let state = null; try { state = await Promise.resolve(gm.getState()); } catch (e) {}
    return push({ g: await dbGet(currentGameId), file: currentFile, state, sram: readSram(), core: window.EJS_core, playedAt: Date.now() });
  }
  // « Continuer » dans le navigateur : on regarde d'abord si la partie a avancé sur un autre appareil.
  const origPlay = window.playLibraryGame;
  if (typeof origPlay === 'function') {
    window.playLibraryGame = playLibraryGame = async function(g, resume){
      if (resume && g && !g.native && !g.androidFile) {
        const c = await newerFor(g); pending = c ? { gameId: g.id, cloud: c } : null;
      } else if (resume && g?.androidFile) {
        if (await prepareAndroid(g) === 'fresh') return origPlay.call(this, g, false);
      }
      return origPlay.apply(this, arguments);
    };
  }
  // Appelé par resume.js juste avant de recharger le point de reprise local.
  async function takePending(gameId){
    if (!pending || pending.gameId !== gameId) return null;
    const c = pending.cloud; pending = null;
    const gm = window.EJS_emulator?.gameManager; if (!gm) return null;
    const where = c.device_name || (c.device === 'android' ? t('device_phone') : t('device_pc'));
    if (c.state && c.core && c.core === window.EJS_core) {
      try { await Promise.resolve(gm.loadState(c.state)); return { ok: true, msg: t('cloud_resumed', { where }) }; } catch (e) { log('état refusé : ' + (e.message || e), 'warn'); }
    }
    if (c.sram) {
      try {
        const p = gm.getSaveFilePath?.();
        if (p && gm.FS) { gm.FS.writeFile(p, c.sram); await Promise.resolve(gm.loadSaveFiles?.()); try { gm.restart?.(); } catch (e) {} return { ok: true, msg: t('cloud_sram', { where }) }; }
      } catch (e) { log('sauvegarde refusée : ' + (e.message || e), 'warn'); }
    }
    return null;
  }

  // ---------- lecteur intégré Android ----------
  // Même nom de fichier que le lecteur intégré (routing.js → runEmbeddedPlan).
  const gameIdFor = (name, size) => (typeof safeSeg === 'function' && typeof stemOf === 'function' ? safeSeg(stemOf(name || 'game')) : String(name || 'game').replace(/\.[^.]+$/, '')).replace(/[^A-Za-z0-9_-]/g, '_') + '_' + size;
  let lastAndroid = null;
  async function prepareAndroid(g){
    if (!ANDROID || !g?.androidFile || typeof AndroidLauncher !== 'function') return;
    lastAndroid = { gameId: g.id, at: Date.now() };
    const c = await newerFor(g); if (!c) return;
    const gid = gameIdFor(g.androidFile.name || g.name, g.androidFile.size || g.size);
    const core = String(g.native?.engine || '').replace(/^core:/, '');
    try {
      const same = c.state && c.core && core && c.core === core;
      await AndroidLauncher().writeGameData({ gameId: gid, ...(same ? { resume: toB64(c.state) } : {}), ...(c.sram ? { srm: toB64(c.sram) } : {}) });
      const where = c.device_name || t('device_pc');
      setTimeout(() => { try { setMessage(same ? t('cloud_resumed', { where }) : t('cloud_sram', { where }), 'ok'); } catch (e) {} }, 600);
      return same ? 'state' : 'fresh'; // sans état compatible : le jeu démarre et lit la sauvegarde reçue
    } catch (e) { log('préparation impossible : ' + (e.message || e), 'warn'); }
  }
  // Retour du lecteur intégré : on envoie la partie qui vient d'être jouée.
  async function afterAndroidGame(){
    if (!ANDROID || !lastAndroid || typeof AndroidLauncher !== 'function') return;
    const { gameId, at } = lastAndroid; const g = await dbGet(gameId); if (!g?.androidFile) return;
    try {
      const gid = gameIdFor(g.androidFile.name || g.name, g.androidFile.size || g.size);
      const d = await AndroidLauncher().readGameData({ gameId: gid });
      const fresh = Math.max(d.resumeAt || 0, d.srmAt || 0);
      if (!fresh || fresh < at) return;
      lastAndroid = null;
      await push({ g, state: d.resume ? fromB64(d.resume) : null, sram: d.srm ? fromB64(d.srm) : null, core: String(g.native?.engine || '').replace(/^core:/, ''), playedAt: fresh });
    } catch (e) { log('lecture du lecteur impossible : ' + (e.message || e), 'warn'); }
  }
  // Toute partie lancée dans le lecteur intégré est suivie (pas seulement « Continuer »).
  if (ANDROID && typeof runEmbeddedPlan === 'function') {
    const origRun = runEmbeddedPlan;
    runEmbeddedPlan = async function(plan){ const r = await origRun.apply(this, arguments); if (r) setTimeout(async () => { const g = (libraryGames || []).find(x => x.androidFile?.uri === plan.main.uri); if (g) lastAndroid = { gameId: g.id, at: Date.now() - 1000 }; }, 1500); return r; };
  }
  const back = () => { afterAndroidGame(); refreshRemote(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') back(); });
  document.addEventListener('resume', back); window.addEventListener('focus', back);

  // ---------- accueil : « Continuer » tient compte de tes autres appareils ----------
  let remote = [];
  async function refreshRemote(){
    if (!enabled() || !signedIn()) { if (remote.length) { remote = []; rerender(); } return; }
    const list = await listRemote(); const sig = JSON.stringify(list.map(r => r.game_key + r.played_at));
    if (sig !== JSON.stringify(remote.map(r => r.game_key + r.played_at))) { remote = list; rerender(); }
  }
  function rerender(){ try { window.KARTOUCH_SIMPLE?.render?.(); } catch (e) {} }
  // La partie la plus récente, tous appareils confondus : { game (fiche locale ou null), remote (ligne en ligne ou null) }.
  function latest(localGames){
    const local = [...(localGames || [])].filter(g => g.lastPlayed).sort((a, b) => Math.max(b.resumeAt || 0, b.lastPlayed) - Math.max(a.resumeAt || 0, a.lastPlayed))[0] || null;
    const localAt = local ? Math.max(local.resumeAt || 0, local.lastPlayed || 0) : 0;
    const r = remote.find(x => !isMine(x));
    const rAt = r ? Date.parse(r.played_at) || 0 : 0;
    if (!r || rAt <= localAt + 2000) return { game: local, remote: null };
    const game = (localGames || []).find(g => g.ckey === r.game_key) || null;
    return { game, remote: r };
  }

  function settingsRow(){
    if (!signedIn()) return '';
    return `<label style="display:flex;gap:10px;align-items:center;padding:8px 0;cursor:pointer"><input type="checkbox" id="ssCloudResume" ${enabled() ? 'checked' : ''} style="width:20px;height:20px"> ${t('cloud_setting')}</label>`;
  }
  function bindSettings(){ const c = $('ssCloudResume'); if (c) c.onchange = e => { try { localStorage.setItem(LS_ON, e.target.checked ? '1' : '0'); } catch (x) {} refreshRemote(); }; }

  // Empreintes calculées en arrière-plan pour les jeux déjà dans la bibliothèque (la carte « Continuer » les retrouve).
  async function fillKeys(){
    if (!enabled() || !signedIn()) return;
    for (const g of (libraryGames || []).filter(x => !x.ckey && !x.native).slice(0, 50)) { await keyForGame(g); await new Promise(r => setTimeout(r, 50)); }
    for (const g of (libraryGames || []).filter(x => !x.ckey && x.androidFile).slice(0, 50)) { await keyForGame(g); await new Promise(r => setTimeout(r, 50)); }
    try { libraryGames = await dbAll(); } catch (e) {}
    rerender();
  }
  setTimeout(() => { refreshRemote(); fillKeys(); }, 4000);
  setInterval(refreshRemote, 60000);

  window.KARTOUCH_CLOUD = { keyOfFile, keyOfAndroid, keyForGame, push, pushCurrent, newerFor, takePending, listRemote, refreshRemote, latest, settingsRow, bindSettings,
    pack, unpack, sha256js, enabled, afterAndroidGame, prepareAndroid, gameIdFor, get remote(){ return remote; }, set remote(v){ remote = v; } };
})();
