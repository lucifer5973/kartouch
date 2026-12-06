// V118 — Tout faire à la manette, comme sur une console.
// Accueil et fenêtres : croix / stick gauche pour se déplacer, A pour valider, B pour revenir, START pour les réglages.
// En jeu : SELECT + START (ou le bouton central) pendant une demi-seconde ouvre le menu pause
// (Reprendre, Triche, Graphismes, Plein écran, Quitter le jeu).
// Rien n'est capté quand la fenêtre Kartouch n'a pas le focus (émulateur PC au premier plan, par exemple).
(function(){
  const $ = id => document.getElementById(id);
  const t = (k, v) => window.KT ? window.KT.t(k, v) : k;
  const A = 0, B = 1, Y = 3, SELECT = 8, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, HOME = 16;
  const MODALS = '#simpleSettings.open,#padMenu.open,[id$="Modal"].open,.auth-modal.open';
  const CLOSERS = '[data-close-feature],#closeAuth,#closePremium,#closeGraphics,#closeCheats,#ssClose,#padMenuResume';
  const FOCUSABLE = 'button:not([disabled]),select:not([disabled]),input:not([type=hidden]):not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
  let prev = [], repeatAt = {}, current = null, comboSince = 0, comboDone = false, active = false;

  function css(){
    if ($('padNavCss')) return;
    const s = document.createElement('style'); s.id = 'padNavCss';
    s.textContent = `
.kt-pad-focus{outline:3px solid #3be8ff !important;outline-offset:3px !important;box-shadow:0 0 0 6px rgba(59,232,255,.25) !important;transform:translateY(-2px)}
#padMenu{position:fixed;inset:0;z-index:9500;background:rgba(3,6,20,.78);display:none;align-items:center;justify-content:center;font-family:system-ui,'Segoe UI',sans-serif}
#padMenu.open{display:flex}
#padMenu .box{width:min(420px,90vw);background:#0d1230;border:1px solid rgba(140,160,255,.5);border-radius:22px;padding:22px;display:grid;gap:10px;color:#e8f0ff}
#padMenu h3{margin:0 0 6px;font-size:20px}
#padMenu button{padding:14px 16px;border-radius:14px;border:1px solid rgba(140,160,255,.45);background:rgba(25,32,75,.85);color:#fff;font:700 16px system-ui,sans-serif;cursor:pointer;text-align:left}
#padMenu button.quit{border-color:rgba(255,120,140,.6)}
#padMenu small{opacity:.7}
#padHint{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:9400;padding:8px 16px;border-radius:999px;background:rgba(10,14,40,.85);border:1px solid rgba(120,150,255,.6);color:#e8f0ff;font:600 13px system-ui,sans-serif;pointer-events:none;transition:opacity .4s}
`;
    document.head.appendChild(s);
  }

  const inGame = () => { const g = $('game'); return !!g && !g.classList.contains('home-mode') && (typeof emulatorStarted !== 'undefined' ? !!emulatorStarted : true); };
  const visible = el => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  function topModal(){ const list = [...document.querySelectorAll(MODALS)].filter(visible); return list[list.length - 1] || null; }
  function scope(){
    const m = topModal(); if (m) return m;
    if (inGame()) return null;
    if (document.body.classList.contains('simple-ui')) return $('simpleHome');
    return document.querySelector('main') || document.body;
  }
  const items = root => root ? [...root.querySelectorAll(FOCUSABLE)].filter(visible) : [];

  function focus(el){
    if (current && current !== el) current.classList.remove('kt-pad-focus');
    current = el; if (!el) return;
    el.classList.add('kt-pad-focus');
    try { el.focus({ preventScroll: true }); } catch (e) {}
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  function startPoint(list){
    // « Continuer » d'abord : un seul appui sur A relance la dernière partie.
    return list.find(e => e.id === 'shContinue') || list.find(e => e.classList.contains('sh-play')) || list[0];
  }
  function move(dir){
    const root = scope(); const list = items(root); if (!list.length) return;
    if (!current || !list.includes(current)) return focus(startPoint(list));
    const a = current.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === current) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const dx = x - ax, dy = y - ay;
      const main = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const side = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (main <= 4) continue;
      const score = main + side * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) focus(best);
  }
  function activate(){
    const root = scope(); const list = items(root);
    if (!current || !list.includes(current)) return focus(startPoint(list));
    if (current.tagName === 'SELECT') return cycle(1);
    if (current.tagName === 'INPUT' && /checkbox|radio/.test(current.type)) { current.click(); return; }
    if (current.tagName === 'TEXTAREA' || current.tagName === 'INPUT') { try { current.focus(); } catch (e) {} return; }
    current.click();
    setTimeout(() => { if (current && !current.isConnected) { current = null; const l = items(scope()); if (l.length) focus(startPoint(l)); } }, 60);
  }
  function cycle(step){
    const s = current; if (!s || s.tagName !== 'SELECT' || !s.options.length) return false;
    s.selectedIndex = (s.selectedIndex + step + s.options.length) % s.options.length;
    s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function back(){
    const m = topModal();
    if (m) {
      if (m.id === 'padMenu') return closeMenu();
      const c = [...m.querySelectorAll(CLOSERS)].find(visible);
      if (c) c.click(); else m.classList.remove('open');
      current = null; return;
    }
    // Accueil : B remet le filtre « Tous ».
    const all = document.querySelector('#simpleHome [data-sh-filter="all"]:not(.on)'); if (all) all.click();
  }

  // ---------- menu pause en jeu ----------
  function pauseGame(on){ try { window.EJS_emulator?.gameManager?.toggleMainLoop?.(on ? 0 : 1); } catch (e) {} }
  function menu(){
    let m = $('padMenu');
    if (!m) { m = document.createElement('div'); m.id = 'padMenu'; m.addEventListener('click', e => { if (e.target === m) closeMenu(); }); document.body.appendChild(m); }
    const b = (id, key, target, cls) => `<button type="button" id="${id}" ${target ? `data-pm="${target}"` : ''} class="${cls || ''}">${t(key)}</button>`;
    m.innerHTML = `<div class="box"><h3>${t('pause_title')}</h3>${b('padMenuResume', 'resume')}${b('padMenuCheats', 'cheats', 'cheatBtn')}${b('padMenuGfx', 'graphics', 'graphicsBtn')}${b('padMenuFs', 'fullscreen', 'fs')}${b('padMenuQuit', 'quit_game', 'stopGame', 'quit')}<small>${t('pause_hint')}</small></div>`;
    $('padMenuResume').onclick = closeMenu;
    m.querySelectorAll('[data-pm]').forEach(x => x.onclick = () => { const target = x.dataset.pm; closeMenu(target !== 'stopGame' && target !== 'fs'); $(target)?.click(); });
    return m;
  }
  function openMenu(){ const m = menu(); pauseGame(true); m.classList.add('open'); current = null; focus($('padMenuResume')); }
  function closeMenu(keepPaused){ const m = $('padMenu'); if (!m || !m.classList.contains('open')) return; m.classList.remove('open'); current = null; if (!keepPaused) pauseGame(false); }
  function toggleMenu(){ const m = $('padMenu'); if (m?.classList.contains('open')) closeMenu(); else if (inGame()) openMenu(); }

  let hintShown = false;
  function hint(){
    if (hintShown) return; hintShown = true;
    let h = $('padHint'); if (!h) { h = document.createElement('div'); h.id = 'padHint'; document.body.appendChild(h); }
    h.textContent = t('pad_hint'); h.style.opacity = '1'; setTimeout(() => { h.style.opacity = '0'; }, 6000);
  }

  // ---------- lecture des manettes ----------
  function pressed(pads, i){ return pads.some(p => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > .5)); }
  function axisDir(pads){
    for (const p of pads) { const x = p.axes[0] || 0, y = p.axes[1] || 0;
      if (Math.abs(x) > .6 || Math.abs(y) > .6) return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up'); }
    return null;
  }
  function edge(key, isDown, now, repeat){
    if (!isDown) { delete repeatAt[key]; return false; }
    if (repeatAt[key] == null) { repeatAt[key] = now + (repeat ? 380 : 1e9); return true; }
    if (repeat && now >= repeatAt[key]) { repeatAt[key] = now + 110; return true; }
    return false;
  }
  function tick(){
    requestAnimationFrame(tick);
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : [];
    if (!pads.length || !document.hasFocus()) { repeatAt = {}; return; }
    const now = performance.now();
    // Menu pause : SELECT + START ou bouton central, maintenus 0,5 s (pas de faux départ en pleine partie).
    const combo = (pressed(pads, SELECT) && pressed(pads, START)) || pressed(pads, HOME);
    if (combo) { if (!comboSince) comboSince = now; if (!comboDone && now - comboSince > 500) { comboDone = true; toggleMenu(); } }
    else { comboSince = 0; comboDone = false; }
    const root = scope();
    if (!root) { repeatAt = {}; return; } // en jeu, sans menu : la manette est au jeu
    if (!active) { active = true; hint(); }
    const ax = axisDir(pads);
    const dirs = { up: pressed(pads, UP) || ax === 'up', down: pressed(pads, DOWN) || ax === 'down', left: pressed(pads, LEFT) || ax === 'left', right: pressed(pads, RIGHT) || ax === 'right' };
    for (const d of Object.keys(dirs)) if (edge(d, dirs[d], now, true)) {
      if ((d === 'left' || d === 'right') && current?.tagName === 'SELECT') cycle(d === 'left' ? -1 : 1); else move(d);
    }
    if (edge('a', pressed(pads, A), now)) activate();
    if (edge('b', pressed(pads, B), now)) back();
    if (edge('start', pressed(pads, START) && !pressed(pads, SELECT), now) && !topModal() && !inGame()) setTimeout(() => { if (!comboSince) window.KARTOUCH_SIMPLE?.openSettings?.(); }, 120);
    if (edge('y', pressed(pads, Y), now) && current?.dataset?.shPlay) window.KARTOUCH_SIMPLE?.toggleFav?.(current.dataset.shPlay);
  }
  // V146 — clavier et télécommande Android TV : les flèches déplacent le cadre comme la croix de la manette,
  // Entrée (bouton central) valide. En jeu, les touches restent au jeu.
  const typing = el => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/checkbox|radio|button|submit|range/.test(el.type)));
  const KEYDIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const root = scope(); if (!root) return;
    const d = KEYDIR[e.key];
    if (d) {
      if (typing(document.activeElement)) return;
      if (document.activeElement?.tagName === 'SELECT' && (d === 'up' || d === 'down') && !current) return;
      e.preventDefault();
      if ((d === 'left' || d === 'right') && current?.tagName === 'SELECT') cycle(d === 'left' ? -1 : 1); else move(d);
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && !current && !typing(document.activeElement) && !/BUTTON|A|SELECT|INPUT/.test(document.activeElement?.tagName || '')) {
      e.preventDefault(); activate();
    }
  });
  // Touche Retour Android (téléphone, tablette, télécommande) : renvoie true si Kartouch l'a gérée.
  window.KARTOUCH_BACK = () => {
    if (topModal()) { back(); return true; }
    if (inGame()) { toggleMenu(); return true; }
    const all = document.querySelector('#simpleHome [data-sh-filter="all"]:not(.on)'); if (all) { all.click(); return true; }
    return false;
  };
  // Souris : le cadre manette disparaît.
  document.addEventListener('mousedown', () => { if (current) { current.classList.remove('kt-pad-focus'); current = null; } }, true);

  function init(){ css(); requestAnimationFrame(tick); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.KARTOUCH_PADNAV = { move, activate, back, openMenu, closeMenu, toggleMenu, scope, get current(){ return current; } };
})();
