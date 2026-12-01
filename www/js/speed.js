// V111 — ⏪ Rembobiner (maintenir) et ⏩ Avance rapide ×3 pour les jeux lancés dans Kartouch (EmulatorJS).
const plain = s => String(s || '').replace(/^[^\p{L}\p{N}×]+/u, '');
// Commandes EmulatorJS : simulateInput(0, 27, 1/0) = avance rapide, simulateInput(0, 28, 1/0) = rembobinage
// (le rembobinage doit être activé au lancement : option « rewindEnabled »).
// Rembobinage réservé aux consoles légères : sur N64 / PS1 / DS / PSP il ralentirait le jeu, et L2/R2 y sont des
// boutons de jeu.
(function(){
  const REWIND_CORES = new Set(['mgba','gambatte','gearboy','sameboy','fceumm','nestopia','snes9x','bsnes','genesis_plus_gx',
    'picodrive','smsplus','mednafen_pce','mednafen_pce_fast','stella2014','stella','prosystem','handy','mednafen_ngp',
    'mednafen_wswan','beetle_vb','gpsp','vba_next']);
  const $ = id => document.getElementById(id);
  const tr = k => (window.KT ? window.KT.t(k) : k);
  let ffOn = false, rwOn = false, padPrev = {};

  function canRewind(core){ return REWIND_CORES.has(String(core || window.EJS_core || '')); }
  // Options ajoutées à EJS_defaultOptions par launch.js juste avant le lancement.
  window.jarvisSpeedOptions = core => canRewind(core) ? { rewindEnabled: 'enabled' } : {};

  function gm(){ return window.EJS_emulator?.gameManager || null; }
  function running(){ return !!gm(); }

  function send(index, value){
    const g = gm(); if (!g) return false;
    try {
      if (typeof g.simulateInput === 'function') { g.simulateInput(0, index, value); return true; }
      const f = g.functions || {};
      if (index === 27 && typeof f.toggleFastForward === 'function') { f.toggleFastForward(value); return true; }
      if (index === 28 && typeof f.toggleRewind === 'function') { f.toggleRewind(value); return true; }
    } catch (e) {}
    return false;
  }

  // V112 — vitesse commandée « en absolu » (marche / arrêt) par la fonction du cœur, et non par le raccourci
  // d'EmulatorJS (27), qui fonctionne « tant qu'on appuie » et inversait la vitesse quand les deux se mélangeaient.
  function ffRaw(on){
    const f = gm()?.functions;
    if (f && typeof f.toggleFastForward === 'function') { try { f.toggleFastForward(on ? 1 : 0); return true; } catch (e) {} }
    return send(27, on ? 1 : 0);
  }
  function setFast(on){
    if (!running()) return;
    if (ffOn === on) { refresh(); return; }
    if (!ffRaw(on)) { hint('Avance rapide indisponible pour ce jeu'); return; }
    ffOn = on; refresh(); hint(tr(on ? 'ff_on' : 'ff_off'));
  }
  function setRewind(on){
    if (!running()) return;
    if (on && !canRewind()) { hint(tr('rw_none')); return; }
    if (rwOn === on) return;
    if (!send(28, on ? 1 : 0)) return;
    rwOn = on; refresh();
  }

  function hint(text){
    let el = $('speedHint');
    if (!el) {
      el = document.createElement('div'); el.id = 'speedHint';
      el.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:99999;background:rgba(10,14,40,.92);'
        + 'color:#e8f0ff;border:1px solid #5a7cff;border-radius:999px;padding:10px 18px;font:600 15px system-ui,sans-serif;'
        + 'pointer-events:none;transition:opacity .3s;opacity:0';
      document.body.appendChild(el);
    }
    el.textContent = text; el.style.opacity = '1';
    clearTimeout(hint._t); hint._t = setTimeout(() => { el.style.opacity = '0'; }, 2600);
  }

  function refresh(){
    const r = $('rewindBtn'), f = $('ffBtn'), on = running(), row = $('speedRow');
    if (row) row.style.display = on ? 'flex' : 'none';
    if (r) { r.disabled = !on || !canRewind(); r.classList.toggle('active', rwOn);
      r.title = on && !canRewind() ? 'Rembobinage disponible sur GB, GBA, NES, SNES, Mega Drive…' : 'Maintenir pour revenir en arrière (manette : L2 · clavier : Retour arrière)'; }
    if (f) { f.disabled = !on; f.classList.toggle('active', ffOn); f.textContent = ffOn ? '» ×1' : '» ×3'; if (r) r.style.display = canRewind() ? '' : 'none';
      f.title = 'Avance rapide (manette : maintenir R2 · clavier : Tab)'; }
  }

  // Pastilles sur l'écran de jeu (en haut à gauche), visibles seulement pendant une partie.
  function addButtons(){
    if ($('rewindBtn')) return;
    const screen = $('screen'); const host = screen?.parentElement; if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const row = document.createElement('div'); row.id = 'speedRow';
    row.style.cssText = 'position:absolute;left:10px;top:10px;z-index:30;display:none;gap:6px';
    const mk = (id, txt) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = txt; b.disabled = true;
      b.style.cssText = 'padding:6px 12px;border-radius:999px;border:1px solid rgba(120,150,255,.7);background:rgba(10,14,40,.78);color:#e8f0ff;font:700 13px system-ui,sans-serif;cursor:pointer;opacity:.85';
      row.appendChild(b); return b; };
    const r = mk('rewindBtn', '« ' + plain(tr('rewind_btn'))), f = mk('ffBtn', '» ×3');
    host.appendChild(row);
    const down = e => { e.preventDefault(); setRewind(true); }, up = () => setRewind(false);
    r.addEventListener('pointerdown', down); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => r.addEventListener(n, up));
    f.addEventListener('click', () => setFast(!ffOn));
  }

  // Clavier : Retour arrière (maintenir) = rembobiner ; Tab = avance rapide.
  window.addEventListener('keydown', e => {
    if (!running() || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
    if (e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) setRewind(true); }
    else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) setFast(!ffOn); }
  }, true);
  window.addEventListener('keyup', e => { if (e.key === 'Backspace' && rwOn) { e.preventDefault(); setRewind(false); } }, true);

  // Manette : L2 maintenu = rembobiner, R2 maintenu = avance rapide (seulement sur les consoles légères, où L2/R2 sont libres).
  function pollPads(){
    if (running() && canRewind() && navigator.getGamepads) {
      let l2 = false, r2 = false;
      for (const p of navigator.getGamepads()) {
        if (!p) continue;
        const b = p.buttons || [];
        if (b[6] && (b[6].pressed || b[6].value > 0.5)) l2 = true;
        if (b[7] && (b[7].pressed || b[7].value > 0.5)) r2 = true;
      }
      if (l2 !== !!padPrev.l2) setRewind(l2);
      if (r2 !== !!padPrev.r2) setFast(r2);   // R2 maintenu = avance rapide (comme L2 pour rembobiner)
      padPrev = { l2, r2 };
    }
    requestAnimationFrame(pollPads);
  }

  // Début / fin de partie : remise à zéro + rappel des commandes.
  let wasRunning = false;
  setInterval(() => {
    const on = running();
    if (on && !wasRunning) {
      ffOn = false; rwOn = false; ffRaw(false);   // chaque partie démarre en vitesse normale
      setTimeout(() => hint(tr(canRewind() ? 'hint_all' : 'hint_ff')), 1500);
    }
    if (!on) { ffOn = false; rwOn = false; }
    wasRunning = on; refresh();
  }, 500);

  addButtons(); refresh(); requestAnimationFrame(pollPads);
  window.addEventListener('kartouch-lang', () => { const r = $('rewindBtn'); if (r) r.textContent = '« ' + plain(tr('rewind_btn')); });
  window.JARVIS_SPEED = { setFast, setRewind, canRewind, state: () => ({ ffOn, rwOn }) };
})();
