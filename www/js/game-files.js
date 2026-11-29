/* =====================================================================
   V99 — Retrouver le fichier d'un jeu
   - Jeu rangé sur le PC (dossier games\ de Kartouch) : 📂 ouvre l'Explorateur sur son dossier, fichier sélectionné.
   - Jeu gardé dans le navigateur (ajouté avec LOAD ROM) : 💾 redonne une copie du fichier (Téléchargements).
   - Jeu Android : rien à ajouter (le fichier est là où tu l'as choisi sur l'appareil).
   ===================================================================== */
(function(){
  async function reveal(id){
    const g = await dbGet(id); if (!g?.native?.path) return;
    try {
      await bridgePost('/open-folder', { what: 'game', path: g.native.path });
      setMessage(`📂 <b>${escapeHtml(g.name)}</b> est dans <b>${escapeHtml([window.JARVIS_GAMES_DIR || 'games', ...g.native.path.split('/').slice(0, -1)].join('\\'))}</b> : l’Explorateur vient de s’ouvrir dessus.`, 'ok');
    } catch (e) {
      setMessage('❌ ' + escapeHtml(e.message || String(e)) + (IS_ANDROID ? '' : ' Lance Kartouch avec start-jarvis-pc.bat pour ouvrir le dossier.'), 'err');
    }
  }
  async function download(id){
    const g = await dbGet(id); if (!g) return;
    const f = await gameFile(g);
    if (!f) { setMessage('❌ Le fichier de <b>' + escapeHtml(g.name) + '</b> n’est plus dans Kartouch : recharge-le avec LOAD ROM.', 'err'); return; }
    const url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = g.name || f.name || 'jeu'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setMessage(`💾 Copie de <b>${escapeHtml(g.name)}</b> enregistrée dans tes Téléchargements.`, 'ok');
  }
  function button(g){
    if (!g) return null;
    const b = document.createElement('button'); b.type = 'button';
    if (g.native && !g.native.android && g.native.path) { b.dataset.gameFile = g.id; b.textContent = '📂'; b.title = 'Ouvrir le dossier du jeu sur le PC'; b.onclick = () => reveal(g.id); return b; }
    if (!g.native && !g.androidFile && (g.data || g.blob || g.hasData)) { b.dataset.gameFile = g.id; b.textContent = '💾'; b.title = 'Récupérer une copie du fichier du jeu'; b.onclick = () => download(g.id); return b; }
    return null;
  }
  function add(container, id, before){
    if (container.querySelector('[data-game-file]')) return;
    const b = button(libraryGames.find(x => x.id === id)); if (!b) return;
    before ? before.before(b) : container.appendChild(b);
  }
  const prevRenderHome = renderHome;
  renderHome = function(){
    const out = prevRenderHome.apply(this, arguments);
    document.querySelectorAll('#homeRecent .home-game, #homeFavorites .home-game').forEach(card => {
      const id = card.querySelector('[data-home-play]')?.dataset.homePlay, acts = card.querySelector('.home-game-actions');
      if (id && acts) add(acts, id, acts.querySelector('[data-home-fav]'));
    });
    return out;
  };
  const prevRenderLibrary = renderLibrary;
  renderLibrary = function(){
    const out = prevRenderLibrary.apply(this, arguments);
    document.querySelectorAll('#libraryList .library-row').forEach(row => {
      const id = row.querySelector('[data-lib-play]')?.dataset.libPlay; if (id) add(row, id, row.querySelector('[data-lib-fav]'));
    });
    return out;
  };
  Object.assign(window, { jarvisRevealGame: reveal, jarvisDownloadGame: download });
  try { renderLibrary(); } catch (e) {}
})();
