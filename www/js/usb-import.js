// V147 — Ajouter les jeux d'un dossier ou d'une clé USB sur Android (téléphone, tablette, Android TV, Fire TV).
// 1. Sélecteur de dossier Android quand il existe ; 2. sinon (Fire TV, Mi Box…) lecture directe des clés USB branchées.
// Rien n'est copié : la bibliothèque garde un lien vers chaque jeu.
(function () {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = () => (typeof AndroidLauncher === 'function' ? AndroidLauncher() : null);

  // Garde un fichier principal par jeu (le .cue plutôt que ses .bin, etc.).
  function pickGames(files) {
    const byDir = {};
    for (const f of files) { const d = f.path.split('/').slice(0, -1).join('/'); (byDir[d] = byDir[d] || []).push(f); }
    const games = [];
    for (const list of Object.values(byDir)) {
      const hasDesc = list.some(f => ['cue', 'gdi', 'm3u', 'ccd'].includes(extOf(f.name)));
      for (const f of list) {
        const e = extOf(f.name);
        if (!(MAIN_PRIORITY[e] || (typeof cores !== 'undefined' && cores[e]))) continue;
        if (hasDesc && ['bin', 'img', 'sub', 'raw'].includes(e)) continue;
        if (['zip', '7z'].includes(e) && f.size >= NATIVE_MIN_BYTES) continue;
        games.push(f);
      }
    }
    return { games, byDir };
  }

  async function addFiles(files, say) {
    const { games, byDir } = pickGames(files);
    let added = 0;
    for (const f of games) {
      const id = 'android:' + f.uri; if (await dbGet(id)) continue;
      const e = extOf(f.name), dir = f.path.split('/').slice(0, -1).join('/');
      const siblings = ['cue', 'gdi', 'm3u', 'ccd'].includes(e) ? (byDir[dir] || []).filter(x => x !== f && ['bin', 'img', 'sub', 'raw', 'cue', 'chd', 'iso', 'pbp'].includes(extOf(x.name))).slice(0, 40).map(x => ({ uri: x.uri, name: x.name, size: x.size })) : [];
      await dbPut({ id, name: f.name, size: f.size, type: 'application/octet-stream', system: (EXT_ENGINE[e]?.system) || (systemNames[e]) || e.toUpperCase(), ext: e,
        androidFile: { uri: f.uri, name: f.name, size: f.size }, siblings, data: null, lastPlayed: 0, totalTime: 0, favorite: false, addedAt: Date.now() });
      added++;
    }
    libraryGames = await dbAll();
    try { renderLibrary(); } catch (e) { try { renderHome(); } catch (e2) {} }
    try { renderStats(); } catch (e) {}
    say(added ? `✅ <b>${added}</b> jeu(x) ajouté(s) (${games.length} trouvé(s)). Rien n’a été copié : les jeux restent sur ta clé ou dans ton dossier.`
      : games.length ? `ℹ Ces ${games.length} jeu(x) étaient déjà dans ta bibliothèque.` : '❌ Aucun jeu trouvé. Vérifie que tes fichiers de jeux (.gba, .sfc, .cue…) sont bien sur la clé.', added ? 'ok' : '');
    return added;
  }

  async function fromUsb(say) {
    const { volumes = [] } = await L().usbVolumes();
    if (!volumes.length) { say('🔌 Aucune clé USB trouvée. Branche-la sur la télé (ou l’appareil), attends quelques secondes, puis réessaie.'); return 0; }
    let files = [], denied = false, unreadable = 0;
    for (const v of volumes) {
      say(`💾 Lecture de <b>${esc(v.name || v.path)}</b>…`);
      try {
        const r = await L().scanPath({ path: v.path });
        files = files.concat((r.files || []).map(f => ({ ...f, path: (v.name || 'USB') + '/' + f.path })));
      } catch (e) {
        if (/PERMISSION|refus/i.test(String(e.code || e.message))) denied = true; else unreadable++;
      }
    }
    if (!files.length) {
      say(denied ? '🔒 Kartouch a besoin de l’autorisation « Fichiers » pour lire ta clé. Réessaie et choisis « Autoriser ». Si tu as refusé : Paramètres de l’appareil → Applications → Kartouch → Autorisations → Stockage / Fichiers.'
        : unreadable ? '❌ Kartouch ne peut pas lire cette clé. Formate-la en FAT32 ou exFAT depuis ton PC, puis remets tes jeux dessus.' : '❌ Aucun fichier sur la clé.');
      return 0;
    }
    return addFiles(files, say);
  }

  // say(html, cls) : affiche l'avancement là où l'interface le souhaite.
  async function addFolder(say) {
    say = say || ((h, c) => (typeof setMessage === 'function' ? setMessage(h, c) : null));
    const l = L(); if (!l) { say('ℹ Disponible dans l’appli Android.'); return 0; }
    try {
      const pick = await l.pickFolder();
      if (pick?.unsupported) return await fromUsb(say);
      if (!pick?.treeUri) return 0;
      say('Analyse du dossier…');
      const { files = [] } = await l.scanFolder({ treeUri: pick.treeUri });
      return await addFiles(files, say);
    } catch (err) { say('❌ ' + esc(err.message || err)); return 0; }
  }
  window.KARTOUCH_IMPORT = { addFolder, fromUsb, pickGames };
})();
