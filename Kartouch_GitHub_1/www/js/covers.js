/* =====================================================================
   V84 — Jaquettes et fond « mur de jaquettes »
   - Chaque jeu peut avoir une jaquette (g.cover, image JPEG ~320 px, gardée dans la bibliothèque).
   - Deux façons d'en avoir une :
       1. le joueur choisit une image (photo de sa boîte de jeu, image de son choix) : bouton 🖼 ;
       2. automatique : capture de l'écran du jeu quand le joueur le quitte, après au moins 20 s de partie.
     Une image choisie par le joueur n'est jamais remplacée par une capture automatique.
   - Le fond de l'interface montre les jaquettes des jeux joués récemment (réglable, désactivable).
   Kartouch ne télécharge aucune image sur Internet.
   ===================================================================== */
(function(){
  const WALL_MAX = 12;          // jeux récents affichés au fond
  const COVER_W = 320, COVER_H = 427; // format boîte (3:4)
  const AUTO_DELAY = 20000;     // capture auto après 20 s de jeu
  const KEY = 'jarvisCoverWall';

  const wallEnabled = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };

  // Image (Blob / File / canvas / <img>) → JPEG 320×427 recadré au centre, en data URL.
  async function toCoverDataUrl(src){
    let img = src;
    if (src instanceof Blob) {
      const url = URL.createObjectURL(src);
      try {
        img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Image illisible')); i.src = url; });
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('Image vide');
    const c = document.createElement('canvas'); c.width = COVER_W; c.height = COVER_H;
    const x = c.getContext('2d');
    const r = Math.max(COVER_W / w, COVER_H / h), dw = w * r, dh = h * r;
    x.fillStyle = '#070b14'; x.fillRect(0, 0, COVER_W, COVER_H);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, (COVER_W - dw) / 2, (COVER_H - dh) / 2, dw, dh);
    return c.toDataURL('image/jpeg', 0.82);
  }

  // Écran presque uniforme (noir de chargement, écran blanc) → pas une bonne jaquette.
  function looksBlank(dataUrlCanvas){
    try {
      const x = dataUrlCanvas.getContext('2d'), d = x.getImageData(0, 0, dataUrlCanvas.width, dataUrlCanvas.height).data;
      let min = 255, max = 0;
      for (let i = 0; i < d.length; i += 4 * 97) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < min) min = v; if (v > max) max = v; }
      return max - min < 24;
    } catch (e) { return false; }
  }

  async function saveCover(id, dataUrl, auto){
    const g = await dbGet(id); if (!g) return null;
    if (auto && g.cover && !g.coverAuto) return g;   // jamais d'écrasement d'une image choisie
    g.cover = dataUrl; g.coverAuto = !!auto; g.coverAt = Date.now();
    await dbPut(g); libraryGames = await dbAll();
    try { renderLibrary(); } catch (e) {}
    return g;
  }

  // ---------- choix manuel ----------
  function pickCover(id){
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = async () => {
      const f = input.files && input.files[0]; if (!f) return;
      try { await saveCover(id, await toCoverDataUrl(f), false); setMessage('🖼 Jaquette enregistrée.', 'ok'); }
      catch (e) { setMessage('❌ Cette image ne peut pas être utilisée : ' + escapeHtml(e.message || String(e)), 'err'); }
    };
    input.click();
  }
  async function removeCover(id){
    const g = await dbGet(id); if (!g) return;
    delete g.cover; delete g.coverAuto; delete g.coverAt;
    await dbPut(g); libraryGames = await dbAll(); try { renderLibrary(); } catch (e) {}
  }

  // ---------- capture automatique (jeux lancés dans Kartouch) ----------
  async function grabScreen(){
    const gm = window.EJS_emulator && window.EJS_emulator.gameManager;
    if (gm && typeof gm.screenshot === 'function') {
      try {
        const png = await Promise.resolve(gm.screenshot());
        if (png && png.length > 100) return new Blob([png], { type: 'image/png' });
      } catch (e) { /* version d'EmulatorJS sans capture */ }
    }
    const cv = document.querySelector('#screen canvas, #game canvas');
    if (!cv || !cv.width) return null;
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    try { c.getContext('2d').drawImage(cv, 0, 0); } catch (e) { return null; }
    return c;
  }
  // V97 — la capture ne se fait plus EN PLEINE PARTIE (elle demandait une image au cœur pendant que le joueur
  // jouait, au moment où il traverse souvent sa première porte ou son premier escalier). Elle se fait
  // maintenant quand le joueur quitte le jeu (QUITTER, changement de jeu) ou la fenêtre, après au moins 20 s de jeu.
  let autoFor = null, autoSince = 0, autoDone = false;
  function scheduleAutoCover(){ autoFor = currentGameId || null; autoSince = Date.now(); autoDone = false; }
  async function captureAutoCover(){
    const id = autoFor;
    if (!id || autoDone || id !== currentGameId || Date.now() - autoSince < AUTO_DELAY) return;
    if (typeof emulatorStarted !== 'undefined' && !emulatorStarted) return;
    autoDone = true;
    try {
      const g = await dbGet(id); if (!g || (g.cover && !g.coverAuto)) return;
      const shot = await grabScreen(); if (!shot) return;
      const url = await toCoverDataUrl(shot);
      const probe = await new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 85; c.getContext('2d').drawImage(i, 0, 0, 64, 85); ok(c); }; i.onerror = () => ok(null); i.src = url; });
      if (!probe || looksBlank(probe)) { autoDone = false; return; }
      await saveCover(id, url, true);
      if (typeof logDiag === 'function') logDiag('COVER', 'Jaquette automatique : ' + g.name, 'ok');
    } catch (e) { autoDone = false; /* jamais bloquant */ }
  }
  if (typeof stopOldEmulator === 'function') {
    const stopBefore = stopOldEmulator;
    stopOldEmulator = async function(){ try { await captureAutoCover(); } catch (e) {} return stopBefore.apply(this, arguments); };
  }
  window.addEventListener('blur', () => { captureAutoCover(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') captureAutoCover(); });

  // ---------- mur de jaquettes ----------
  function recentCovers(){
    return [...(libraryGames || [])].filter(g => g.cover && g.lastPlayed)
      .sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, WALL_MAX).map(g => g.cover);
  }
  let lastSig = '';
  function renderCoverWall(){
    const covers = wallEnabled() ? recentCovers() : [];
    const sig = covers.length + ':' + covers.map(c => c.length).join(',');
    if (sig === lastSig) return; lastSig = sig;
    let wall = document.getElementById('coverWall');
    if (!covers.length) { wall && wall.remove(); document.body.classList.remove('has-cover-wall'); return; }
    if (!wall) { wall = document.createElement('div'); wall.id = 'coverWall'; wall.setAttribute('aria-hidden', 'true'); document.body.prepend(wall); }
    // 6 colonnes × 5 rangées : les jaquettes se répètent pour remplir l'écran, en décalé.
    const cols = 6, rows = 5, tiles = [];
    for (let col = 0; col < cols; col++) {
      const cells = [];
      for (let r = 0; r < rows * 2; r++) cells.push(covers[(col * 2 + r * 5) % covers.length]);
      tiles.push(`<div class="cw-col" style="--d:${col % 2 ? -1 : 1};--o:${(col * 37) % 100}">${cells.map(src => `<img src="${src}" alt="" decoding="async">`).join('')}</div>`);
    }
    wall.innerHTML = `<div class="cw-grid">${tiles.join('')}</div><div class="cw-veil"></div>`;
    document.body.classList.add('has-cover-wall');
  }

  // ---------- branchements ----------
  const prevRenderHome = renderHome;
  renderHome = function(){
    prevRenderHome.apply(this, arguments);
    renderCoverWall();
    // Jaquette en fond des cartes + bouton 🖼
    document.querySelectorAll('#homeRecent .home-game, #homeFavorites .home-game').forEach(card => {
      const id = card.querySelector('[data-home-play]')?.dataset.homePlay; if (!id) return;
      const g = libraryGames.find(x => x.id === id);
      if (g && g.cover) { card.classList.add('has-cover'); card.style.setProperty('--cover', `url("${g.cover}")`); }
      const acts = card.querySelector('.home-game-actions');
      if (acts && !acts.querySelector('[data-home-cover]')) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.homeCover = id;
        b.title = g && g.cover ? 'Changer la jaquette' : 'Ajouter une jaquette'; b.textContent = '🖼';
        b.onclick = () => pickCover(id); acts.appendChild(b);
      }
    });
  };
  const prevRenderLibrary = renderLibrary;
  renderLibrary = function(){
    prevRenderLibrary.apply(this, arguments);
    document.querySelectorAll('#libraryList .library-row').forEach(row => {
      const id = row.querySelector('[data-lib-play]')?.dataset.libPlay; if (!id || row.querySelector('[data-lib-cover]')) return;
      const g = libraryGames.find(x => x.id === id);
      const b = document.createElement('button'); b.type = 'button'; b.dataset.libCover = id;
      b.title = g && g.cover ? 'Changer la jaquette (clic droit : retirer)' : 'Ajouter une jaquette'; b.textContent = '🖼';
      b.onclick = () => pickCover(id);
      b.oncontextmenu = e => { e.preventDefault(); if (g && g.cover) removeCover(id); };
      row.querySelector('[data-lib-fav]')?.before(b);
      if (g && g.cover) { const t = document.createElement('img'); t.className = 'lib-cover'; t.src = g.cover; t.alt = ''; row.prepend(t); }
      else { const t = document.createElement('span'); t.className = 'lib-cover empty'; t.style.setProperty('--sys', sysStyle(g && g.system).c); t.textContent = sysStyle(g && g.system).m; row.prepend(t); }
    });
  };

  document.addEventListener('DOMContentLoaded', () => {
    const t = document.getElementById('coverWallToggle');
    if (t) { t.checked = wallEnabled(); t.onchange = () => { try { localStorage.setItem(KEY, t.checked ? '1' : '0'); } catch (e) {} lastSig = ''; renderCoverWall(); }; }
  });

  Object.assign(window, { jarvisAutoCover: scheduleAutoCover, jarvisCaptureAutoCover: captureAutoCover, jarvisPickCover: pickCover, jarvisRemoveCover: removeCover, jarvisSaveCover: saveCover, jarvisCoverDataUrl: toCoverDataUrl, renderCoverWall });
})();
