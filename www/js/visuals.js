// V113 — Vrais filtres rétro et jeux 3D en HD.
//  * Filtre rétro (jeux qui tournent dans Kartouch) : vrais shaders d'EmulatorJS (TV cathodique, lissage HQ),
//    appliqués au démarrage du jeu (EmulatorJS ignore les valeurs par défaut quand un jeu a déjà des réglages).
//  * Jeux 3D en HD : Kartouch lit la liste des réglages annoncés par le cœur et ne change que ceux qui existent
//    (N64, PSP, PS1, DS…). Pour les émulateurs PC (Dolphin, PCSX2, DuckStation, PPSSPP), le niveau est envoyé au
//    Desktop Bridge, qui l'écrit dans leurs réglages avant le lancement.
(function(){
  const KEY = 'kartouchVisuals';
  const SHADERS = { crt: ['crt-easymode.glslp', 'crt-zfast.glslp', 'crt-geom.glslp'], hq: ['2xScaleHQ.glslp', '4xScaleHQ.glslp', 'sabr'] };
  // Réglage de résolution par cœur : niveau HD (1 = d'origine … 4) → valeur attendue par le cœur.
  const HD_OPTIONS = {
    'mupen64plus-43screensize': ['640x480', '960x720', '1280x960', '1600x1200'],
    'ppsspp_internal_resolution': ['480x272', '960x544', '1440x816', '1920x1088'],
    'swanstation_GPU_ResolutionScale': ['1', '2', '3', '4'],
    'beetle_psx_hw_internal_resolution': ['1x(native)', '2x', '4x', '4x'],
    'desmume_internal_resolution': ['256x192', '512x384', '768x576', '1024x768'],
  };
  const CORE_KEYS = { mupen64plus_next: 'mupen64plus-43screensize', ppsspp: 'ppsspp_internal_resolution', swanstation: 'swanstation_GPU_ResolutionScale',
    mednafen_psx_hw: 'beetle_psx_hw_internal_resolution', desmume2015: 'desmume_internal_resolution', desmume: 'desmume_internal_resolution' };

  function load(){ try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { filter: ['none', 'crt', 'hq'].includes(v.filter) ? v.filter : 'none', hd: [1, 2, 3, 4].includes(v.hd) ? v.hd : 1 }; } catch (e) { return { filter: 'none', hd: 1 }; } }
  let state = load();
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function shaderName(filter){
    if (filter === 'none') return 'disabled';
    const list = SHADERS[filter] || [], known = window.EJS_SHADERS;
    return (known && list.find(n => n in known)) || list[0];
  }

  // Lit « clé; Description|val1|val2 » (format des cœurs libretro) → { clé: [valeurs] }.
  function coreOptions(){
    const g = window.EJS_emulator?.gameManager; let txt = '';
    try { txt = typeof g?.getCoreOptions === 'function' ? String(g.getCoreOptions() || '') : ''; } catch (e) {}
    const out = {};
    for (const line of txt.split('\n')) {
      const i = line.indexOf(';'); if (i < 0) continue;
      const k = line.slice(0, i).trim(), rest = line.slice(i + 1); const vals = rest.slice(rest.indexOf('|') + 1).split('|').map(s => s.trim());
      if (k) out[k] = rest.includes('|') ? vals : [];
    }
    return out;
  }

  // Valeurs passées à EJS_defaultOptions au lancement (premier lancement d'un jeu).
  window.jarvisVisualsOptions = core => {
    const o = { shader: shaderName(state.filter) }, k = CORE_KEYS[core];
    if (k && state.hd > 1) o[k] = HD_OPTIONS[k][state.hd - 1];
    return o;
  };

  // Appliqué au démarrage du jeu (gagne sur les réglages déjà enregistrés pour ce jeu).
  window.jarvisVisualsOnStart = () => {
    const emu = window.EJS_emulator; if (!emu) return { applied: [] };
    const applied = [], set = (k, v) => { try { if (typeof emu.changeSettingOption === 'function') { emu.changeSettingOption(k, v); applied.push(k + '=' + v); return true; } } catch (e) {} return false; };
    const sh = shaderName(state.filter);
    set('shader', sh);
    try { if (typeof emu.enableShader === 'function') emu.enableShader(sh); } catch (e) {}
    const opts = coreOptions();
    for (const [k, vals] of Object.entries(HD_OPTIONS)) {
      if (!(k in opts)) continue;
      const want = vals[state.hd - 1];
      if (!opts[k].length || opts[k].includes(want)) set(k, want);
    }
    return { applied };
  };

  // Niveau HD envoyé au Desktop Bridge pour les émulateurs PC.
  window.jarvisNativeHd = () => state.hd;

  function addControls(){
    const grid = document.querySelector('#graphicsModal .graphics-grid'); if (!grid || document.getElementById('retroFilter')) return;
    const box = document.createElement('div'); box.className = 'graphics-visuals';
    box.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 14px';
    box.innerHTML = `
      <div class="graphics-control"><label>FILTRE RÉTRO</label>
        <select id="retroFilter"><option value="none">Aucun (image d'origine)</option><option value="crt">TV rétro (lignes de balayage)</option><option value="hq">Lisse HQ (pixels adoucis)</option></select></div>
      <div class="graphics-control"><label>JEUX 3D EN HD</label>
        <select id="hdLevel"><option value="1">Résolution d'origine</option><option value="2">HD ×2 (recommandé)</option><option value="3">HD ×3 (PC puissant)</option><option value="4">HD ×4 (très puissant)</option></select></div>
      <div class="graphics-note" style="grid-column:1/-1;font-size:12px;opacity:.8">Le filtre rétro embellit les jeux en pixels (GBA, SNES, Mega Drive…). La HD rend les jeux 3D (N64, PS1, PSP, PS2, GameCube, Wii) nets, sans « escaliers ». Appliqué au prochain lancement d'un jeu.</div>`;
    grid.parentNode.insertBefore(box, grid);
    const f = document.getElementById('retroFilter'), h = document.getElementById('hdLevel');
    f.value = state.filter; h.value = String(state.hd);
    f.addEventListener('change', () => { state.filter = f.value; save(); if (window.EJS_emulator) window.jarvisVisualsOnStart(); });
    h.addEventListener('change', () => { state.hd = Number(h.value); save(); });
  }
  addControls();
  window.JARVIS_VISUALS = { get: () => ({ ...state }), set: v => { state = { ...state, ...v }; save(); }, shaderName, coreOptions };
})();
