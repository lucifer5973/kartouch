/* V132 — La console autour du jeu.
   Au lancement d'un jeu (lecteur web), une console dessinée s'allume deux secondes (nom du système),
   puis le jeu reste affiché dans son écran. Quatre consoles ORIGINALES, reconnaissables par leur type
   seulement : portable verticale, portable horizontale, double écran, télé rétro.
   Aucune forme exacte ni aucun logo de console réelle (designs protégés).
   Le son passe par le « haut-parleur » de la console (filtres Web Audio).
   Une LED s'allume avec l'écran et clignote quand le jeu est en pause (V133).
   Réglage : localStorage kartouchFrame ('0' = sans cadre). Bouton « Cadre » dans la barre de jeu.
   Le cadre s'enlève tout seul quand il rendrait le jeu trop petit (ex. télé sur un téléphone en portrait). */
(function () {
  'use strict';
  const KEY = 'kartouchFrame';
  const $ = id => document.getElementById(id);

  // --- quelle console pour quel fichier
  const NAMES = {
    gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', nds: 'Nintendo DS',
    nes: 'NES', fds: 'Famicom Disk System', sfc: 'Super Nintendo', smc: 'Super Nintendo', n64: 'Nintendo 64', z64: 'Nintendo 64', v64: 'Nintendo 64',
    md: 'Mega Drive', gen: 'Mega Drive', smd: 'Mega Drive', sms: 'Master System', gg: 'Game Gear', '32x': '32X',
    pce: 'PC Engine', ngp: 'Neo Geo Pocket', ngc: 'Neo Geo Pocket Color', ws: 'WonderSwan', wsc: 'WonderSwan Color',
    lnx: 'Lynx', a26: 'Atari 2600', a78: 'Atari 7800', vb: 'Virtual Boy', cue: 'PlayStation', chd: 'PlayStation', pbp: 'PlayStation', iso: 'PlayStation'
  };
  const FAMILY = { gb: 'vert', gbc: 'vert', gba: 'horiz', gg: 'horiz', ngp: 'horiz', ngc: 'horiz', ws: 'horiz', wsc: 'horiz', lnx: 'horiz', nds: 'dual' };
  const extOf = name => (String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [, ''])[1];
  function familyFor(name) { return FAMILY[extOf(name)] || 'tv'; }
  function systemFor(name) { return NAMES[extOf(name)] || 'Rétro'; }

  // --- les consoles : viewBox, zone de l'écran de jeu (même repère), dessin SVG original.
  // V135 : relief (reflets, ombres), boutons qui s'enfoncent (classe kt-k + data-k), vis, rainures,
  // étiquette de modèle, et coloris (classes kt-body / kt-body2, couleurs dans des variables CSS).
  const INK = '#1f2616', LCD = '#c6cf9c', DARK = '#141612';
  const COLORS = {
    olive:  { name: 'Olive',  body: '#9aa27c', body2: '#7f8766', ink: '#1f2616', bg1: '#1e6b66', bg2: '#0d2f3a' },
    gris:   { name: 'Gris',   body: '#b9b7b0', body2: '#9c9a93', ink: '#22221f', bg1: '#4a3f9a', bg2: '#1b1a4a' },
    creme:  { name: 'Crème',  body: '#e6dcc4', body2: '#cbbfa4', ink: '#2a261c', bg1: '#2f6e9e', bg2: '#13314f' },
    fume:   { name: 'Fumé',   body: 'rgba(58,66,60,.62)', body2: 'rgba(30,36,32,.7)', ink: '#141612', bg1: '#8a4fb0', bg2: '#2a1540' },
    rouge:  { name: 'Rouge',  body: '#b8473a', body2: '#963528', ink: '#22120e', bg1: '#e0a73a', bg2: '#6b3a12' }
  };
  const COLOR_ORDER = ['olive', 'gris', 'creme', 'fume', 'rouge'];
  const DEFS = `<defs>
    <linearGradient id="ktShine" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <radialGradient id="ktBtn" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="ktGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>`;
  // briques de dessin
  const body = d => `<path class="kt-body" d="${d}" stroke="var(--kt-ink)" stroke-width="6"/><path d="${d}" fill="url(#ktShine)" pointer-events="none"/>`;
  const bodyRect = (x, y, w, h, r) => body(`M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`);
  const bezel = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="var(--kt-ink)"/><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="${r - 1}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="2"/>`;
  const dpad = (cx, cy, a) => { // a = demi-largeur d'un bras
    const L = a * 3, k = (dx, dy, w, h, key) => `<rect class="kt-k" data-k="${key}" x="${cx + dx}" y="${cy + dy}" width="${w}" height="${h}" rx="3" fill="var(--kt-ink)"/>`;
    return `<rect x="${cx - L / 2 + 3}" y="${cy - a / 2 + 4}" width="${L}" height="${a}" rx="4" fill="#000" opacity=".2"/><rect x="${cx - a / 2 + 3}" y="${cy - L / 2 + 4}" width="${a}" height="${L}" rx="4" fill="#000" opacity=".2"/>
      <rect x="${cx - a / 2}" y="${cy - a / 2}" width="${a}" height="${a}" fill="var(--kt-ink)"/>
      ${k(-a / 2, -L / 2, a, a + 1, 'up')}${k(-a / 2, a / 2 - 1, a, a + 1, 'down')}${k(-L / 2, -a / 2, a + 1, a, 'left')}${k(a / 2 - 1, -a / 2, a + 1, a, 'right')}
      <circle cx="${cx}" cy="${cy}" r="${a * .22}" fill="#fff" opacity=".12"/>`;
  };
  const btn = (cx, cy, r, key, label) => `<circle cx="${cx + 1}" cy="${cy + 2.5}" r="${r}" fill="#000" opacity=".18"/><g class="kt-k" data-k="${key}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--kt-ink)"/><path d="M${cx - r * .62} ${cy - r * .2} a${r * .66} ${r * .66} 0 0 1 ${r * .82} ${-r * .44}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="${Math.max(1.5, r * .14)}" stroke-linecap="round"/></g>` +
    (label ? `<text x="${cx + r + 5}" y="${cy + r * .9}" font-family="Pixelify Sans,monospace" font-size="${Math.max(9, Math.round(r * .62))}" fill="var(--kt-ink)" opacity=".55">${label}</text>` : '');
  const pill = (x, y, w, h, key, rot) => `<g ${rot ? `transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"` : ''}><rect x="${x + 1}" y="${y + 3}" width="${w}" height="${h}" rx="${h / 2}" fill="#000" opacity=".2"/><rect class="kt-k kt-body2" data-k="${key}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" stroke="var(--kt-ink)" stroke-width="3"/></g>`;
  const screw = (cx, cy) => `<g class="kt-screw" opacity=".85"><circle cx="${cx}" cy="${cy}" r="6" class="kt-body2" stroke="var(--kt-ink)" stroke-width="1.5"/><line x1="${cx - 3.5}" y1="${cy + 1.5}" x2="${cx + 3.5}" y2="${cy - 1.5}" stroke="var(--kt-ink)" stroke-width="1.6" stroke-linecap="round"/></g>`;
  const ridges = (x, y, n, len, gap, vertical) => { let o = '<g stroke="var(--kt-ink)" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round">'; for (let i = 0; i < n; i++) o += vertical ? `<line x1="${x + i * gap}" y1="${y}" x2="${x + i * gap}" y2="${y + len}"/>` : `<line x1="${x}" y1="${y + i * gap}" x2="${x + len}" y2="${y + i * gap}"/>`; return o + '</g>'; };
  const holes = (cx, cy, cols, rows, gap, r) => { let o = '<g class="kt-spk">'; for (let j = 0; j < rows; j++) { const n = cols - (j % 2); const x0 = cx - (cols - 1) * gap / 2 + (j % 2 ? gap / 2 : 0); for (let i = 0; i < n; i++) o += `<circle cx="${x0 + i * gap}" cy="${cy + (j - (rows - 1) / 2) * gap}" r="${r}"/>`; } return o + '</g>'; };
  const text = (x, y, size, s, sp = 3, op = 1) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Pixelify Sans,monospace" font-size="${size}" fill="var(--kt-ink)" letter-spacing="${sp}" opacity="${op}">${s}</text>`;
  const led = (cx, cy, r = 6) => `<circle class="kt-led" cx="${cx}" cy="${cy}" r="${r}"/>`;
  const label = (x, y, w, h, s) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#e8e2cf" stroke="var(--kt-ink)" stroke-opacity=".5"/><text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="Atkinson Hyperlegible,sans-serif" font-size="11" fill="#2a261c" letter-spacing="1">${s}</text>`;

  const DEV = {
    vert: { w: 360, h: 600, scr: [60, 64, 240, 216], svg: DEFS + bodyRect(6, 6, 348, 588, 26) +
      bezel(36, 36, 288, 272, 12) + led(48, 150) + text(180, 334, 18, 'KARTOUCH POCKET') +
      dpad(120, 396, 28) + btn(286, 380, 17, 'a', 'A') + btn(244, 404, 17, 'b', 'B') +
      pill(126, 486, 46, 14, 'select') + pill(188, 486, 46, 14, 'start') +
      text(149, 518, 10, 'SELECT', 1, .6) + text(211, 518, 10, 'START', 1, .6) +
      holes(180, 556, 6, 3, 18, 5) + ridges(22, 470, 5, 60, 8, true) + screw(330, 570) + screw(30, 30)  },
    horiz: { w: 760, h: 380, scr: [220, 80, 320, 214], svg: DEFS +
      `<path class="kt-k kt-body2" data-k="l" d="M92 22 q8 -14 34 -16 h58 q10 0 12 10 v14 h-104 z" stroke="var(--kt-ink)" stroke-opacity=".5" stroke-width="2"/><path class="kt-k kt-body2" data-k="r" d="M668 22 q-8 -14 -34 -16 h-58 q-10 0 -12 10 v14 h104 z" stroke="var(--kt-ink)" stroke-opacity=".5" stroke-width="2"/>` +
      body('M120 10 h520 a110 110 0 0 1 110 110 v150 a100 100 0 0 1 -100 100 h-540 a100 100 0 0 1 -100 -100 v-150 a110 110 0 0 1 110 -110 z') +
      bezel(196, 56, 368, 262, 14) + led(160, 90) + text(380, 346, 18, 'KARTOUCH POCKET') +
      dpad(117, 189, 26) + btn(652, 170, 16, 'a', 'A') + btn(618, 198, 16, 'b', 'B') +
      pill(96, 290, 40, 12, 'select') + pill(624, 290, 40, 12, 'start') +
      holes(640, 262, 5, 3, 15, 4.5) + ridges(40, 130, 4, 90, 9, true) + ridges(712, 130, 4, 90, -9, true) +
      screw(60, 320) + screw(700, 320) },
    dual: { w: 420, h: 660, scr: [70, 44, 280, 420], svg: DEFS + bodyRect(6, 6, 408, 648, 30) +
      bezel(46, 20, 328, 468, 14) +
      `<rect x="6" y="244" width="20" height="22" class="kt-body2"/><rect x="394" y="244" width="20" height="22" class="kt-body2"/>` +
      `<line x1="12" y1="255" x2="408" y2="255" stroke="var(--kt-ink)" stroke-opacity=".0"/>` +
      text(210, 516, 17, 'KARTOUCH DUO') + led(76, 511) +
      dpad(98, 584, 24) + btn(350, 560, 12, 'x') + btn(324, 584, 12, 'y') + btn(376, 584, 12, 'a') + btn(350, 608, 12, 'b') +
      pill(166, 600, 36, 11, 'select') + pill(218, 600, 36, 11, 'start') +
      holes(210, 634, 6, 2, 15, 4) + screw(26, 630) + screw(394, 630) },
    tv: { w: 820, h: 640, scr: [70, 66, 560, 420], svg: DEFS + bodyRect(8, 8, 804, 560, 34) +
      bezel(44, 40, 612, 472, 40) + `<rect x="70" y="66" width="560" height="420" rx="20" fill="url(#ktGlass)" pointer-events="none" class="kt-glass"/>` +
      `<rect x="680" y="40" width="104" height="472" rx="12" class="kt-body2" stroke="var(--kt-ink)" stroke-width="4"/>` +
      `<g class="kt-k" data-k="start"><circle cx="732" cy="110" r="30" class="kt-body" stroke="var(--kt-ink)" stroke-width="5"/><circle cx="732" cy="110" r="30" fill="url(#ktBtn)"/><line x1="732" y1="110" x2="732" y2="84" stroke="var(--kt-ink)" stroke-width="6" stroke-linecap="round"/></g>` +
      `<g class="kt-k" data-k="select"><circle cx="732" cy="200" r="22" class="kt-body" stroke="var(--kt-ink)" stroke-width="5"/><circle cx="732" cy="200" r="22" fill="url(#ktBtn)"/></g>` +
      ridges(704, 290, 4, 56, 22, false) + holes(732, 382, 4, 3, 13, 3.5) + led(732, 420, 7) + text(732, 470, 16, 'KARTOUCH', 2) +
      `<rect x="120" y="566" width="80" height="60" class="kt-body2" stroke="var(--kt-ink)" stroke-width="5"/><rect x="620" y="566" width="80" height="60" class="kt-body2" stroke="var(--kt-ink)" stroke-width="5"/>` +
      screw(30, 30) + screw(790, 30) + screw(30, 546) + screw(790, 546) }
  };

  let state = null; // { name, family, frameEl, ro, bootEl }

  const css = `
#ktFrame{position:absolute;inset:0;z-index:0;pointer-events:none;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(ellipse 60% 55% at 50% 45%,rgba(255,255,255,.22),transparent 70%),
    radial-gradient(circle,rgba(255,255,255,.10) 1.2px,transparent 1.4px) 0 0/18px 18px,
    linear-gradient(160deg,var(--kt-bg1,#1e6b66),var(--kt-bg2,#0d2f3a));
  transition:background .4s}
#ktFrame svg{position:absolute;display:block;filter:drop-shadow(0 10px 24px rgba(0,0,0,.45))}
#game.kt-framed:before,#game.kt-framed:after{display:none!important}
#game.kt-framed{box-shadow:none!important}
#game.kt-framed #screen{position:absolute!important;z-index:1;background:${DARK};border-radius:6px;overflow:hidden}
#ktFrame{--kt-body:#9aa27c;--kt-body2:#7f8766;--kt-ink:#1f2616}
#ktFrame .kt-body{fill:var(--kt-body)}#ktFrame .kt-body2{fill:var(--kt-body2)}
#ktFrame .kt-spk circle{fill:#141612}
#ktFrame .kt-k{transition:transform .06s,filter .06s;transform-box:fill-box;transform-origin:center}
#ktFrame .kt-k.down{transform:translateY(3px) scale(.9);filter:brightness(1.9)}
#ktFrame .kt-led{fill:#4a2018;stroke:#1f2616;stroke-width:2;transition:fill .15s}
#ktFrame .kt-led.on{fill:#ff3b2f;filter:drop-shadow(0 0 3px #ff3b2f) drop-shadow(0 0 8px rgba(255,59,47,.7))}
body:has(#padMenu.open) #ktFrame .kt-led.on{animation:ktLedPause 1.4s ease-in-out infinite}
@keyframes ktLedPause{50%{fill:#6e231a;filter:none}}
#ktBoot{position:absolute;z-index:25;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:${LCD};color:${INK};font-family:"Pixelify Sans",monospace;text-align:center;border-radius:6px;overflow:hidden;animation:ktBootOut .45s ease-in 1.55s forwards}
#ktBoot .k{font-weight:700;font-size:clamp(18px,7%,44px);letter-spacing:.12em;animation:ktDrop .7s cubic-bezier(.2,.8,.3,1) both}
#ktBoot .s{font-family:"Atkinson Hyperlegible",system-ui,sans-serif;font-size:clamp(12px,3.4%,22px);color:#3a4425;opacity:0;animation:ktIn .3s ease-out .6s forwards}
#ktBoot:before{content:"";position:absolute;inset:0;background:${DARK};animation:ktPower .35s ease-out forwards}
@keyframes ktPower{from{opacity:1}to{opacity:0}}
@keyframes ktDrop{from{transform:translateY(-120%)}to{transform:none}}
@keyframes ktIn{to{opacity:1}}
@keyframes ktBootOut{to{opacity:0}}
@media (prefers-reduced-motion:reduce){#ktBoot,#ktBoot *,#ktBoot:before{animation-duration:.01s!important;animation-delay:0s!important}#ktBoot{animation:ktBootOut .2s linear .8s forwards!important}}`;
  function addCss() { if ($('ktFrameCss')) return; const s = document.createElement('style'); s.id = 'ktFrameCss'; s.textContent = css; document.head.appendChild(s); }

  const wanted = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };

  // Où se trouve l'écran de la console dans #game (px), ou null si le cadre rendrait le jeu trop petit.
  function layout(family, gw, gh) {
    const d = DEV[family]; if (!d || gw < 50 || gh < 50) return null;
    const k = Math.min(gw / d.w, gh / d.h) * 0.97;
    const ox = (gw - d.w * k) / 2, oy = (gh - d.h * k) / 2;
    const [sx, sy, sw, sh] = d.scr;
    const scr = { left: ox + sx * k, top: oy + sy * k, width: sw * k, height: sh * k };
    // comparaison avec le jeu sans cadre (même proportions d'écran)
    const ar = sw / sh, plainW = Math.min(gw, gh * ar), framedW = scr.width;
    return { k, ox, oy, scr, tooSmall: framedW < plainW * 0.3 || scr.height < 140 };
  }

  function place() {
    if (!state) return;
    const game = $('game'), screen = $('screen'); if (!game || !screen) return;
    // la barre de jeu (Cadre, Plein écran…) est en haut : la console se place dessous
    const bar = $('simpleGameBar'), inset = bar && bar.offsetParent ? bar.offsetTop + bar.offsetHeight + 6 : 0;
    const L = layout(state.family, game.clientWidth, game.clientHeight - inset);
    if (L) { L.oy += inset; L.scr.top += inset; }
    const show = wanted() && L && !L.tooSmall;
    game.classList.toggle('kt-framed', !!show);
    setSound(show ? state.family : null);
    if (state.frameEl) state.frameEl.style.display = show ? '' : 'none';
    if (show) {
      const d = DEV[state.family], svg = state.frameEl.querySelector('svg');
      Object.assign(svg.style, { left: L.ox + 'px', top: L.oy + 'px', width: d.w * L.k + 'px', height: d.h * L.k + 'px' });
      Object.assign(screen.style, { left: L.scr.left + 'px', top: L.scr.top + 'px', width: L.scr.width + 'px', height: L.scr.height + 'px' });
    } else {
      ['left', 'top', 'width', 'height'].forEach(p => screen.style.removeProperty(p));
    }
    if (state.bootEl) {
      const r = show ? L.scr : { left: 0, top: 0, width: game.clientWidth, height: game.clientHeight };
      Object.assign(state.bootEl.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    }
  }

  function boot() {
    const game = $('game'); if (!game || !state) return;
    state.bootEl?.remove();
    const b = document.createElement('div'); b.id = 'ktBoot'; b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<div class="k">KARTOUCH</div><div class="s"></div>';
    b.querySelector('.s').textContent = state.system;
    const hello = window.KARTOUCH_SEASON?.greeting(); if (hello) { const h = document.createElement('div'); h.className = 'kt-hello'; h.textContent = hello; b.appendChild(h); }
    game.appendChild(b); state.bootEl = b;
    // la LED s'allume en même temps que l'écran
    const led = state.frameEl?.querySelector('.kt-led'); led?.classList.remove('on');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => led?.classList.add('on'), reduce ? 0 : 300);
    place();
    const el = b; setTimeout(() => { el.remove(); if (state && state.bootEl === el) state.bootEl = null; }, 2100);
  }

  // ---------- V135 : coloris ----------
  const COLOR_KEY = 'kartouchFrameColor';
  const colorId = () => { try { const c = localStorage.getItem(COLOR_KEY); return COLORS[c] ? c : 'olive'; } catch (e) { return 'olive'; } };
  function applyColor() {
    const f = state?.frameEl; if (!f) return;
    const c = COLORS[colorId()], fete = window.KARTOUCH_SEASON?.current();   // V145 : fond aux couleurs de la fête
    f.style.setProperty('--kt-body', c.body); f.style.setProperty('--kt-body2', c.body2); f.style.setProperty('--kt-ink', c.ink); f.style.setProperty('--kt-bg1', fete ? fete.bg1 : c.bg1); f.style.setProperty('--kt-bg2', fete ? fete.bg2 : c.bg2);
    f.dataset.color = colorId();
  }
  function cycleColor() {
    const next = COLOR_ORDER[(COLOR_ORDER.indexOf(colorId()) + 1) % COLOR_ORDER.length];
    try { localStorage.setItem(COLOR_KEY, next); } catch (e) {}
    applyColor(); return COLORS[next].name;
  }

  // ---------- V135 : les boutons dessinés s'enfoncent ----------
  // Manette (disposition standard) et touches clavier par défaut du lecteur. On ne fait que regarder :
  // rien n'est intercepté, le jeu reçoit les touches comme avant.
  const PAD = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 1: 'a', 0: 'b', 3: 'x', 2: 'y', 4: 'l', 5: 'r', 8: 'select', 9: 'start' };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', x: 'a', z: 'b', s: 'x', a: 'y', q: 'l', e: 'r', v: 'select', Shift: 'select', Enter: 'start' };
  const kbDown = new Set();
  let raf = 0;
  function pressed() {
    const on = new Set(kbDown);
    try { for (const g of navigator.getGamepads?.() || []) { if (!g) continue; g.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > .5)) on.add(PAD[i]); });
      const [x, y] = g.axes || []; if (x < -.5) on.add('left'); if (x > .5) on.add('right'); if (y < -.5) on.add('up'); if (y > .5) on.add('down'); } } catch (e) {}
    return on;
  }
  function showPressed(on) { state?.frameEl?.querySelectorAll('.kt-k').forEach(el => el.classList.toggle('down', on.has(el.dataset.k))); }
  function loop() { if (!state) { raf = 0; return; } showPressed(pressed()); raf = requestAnimationFrame(loop); }
  const keyName = e => (e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keydown', e => { const k = KEYS[keyName(e)]; if (k) kbDown.add(k); }, { passive: true });
  window.addEventListener('keyup', e => { const k = KEYS[keyName(e)]; if (k) kbDown.delete(k); }, { passive: true });
  window.addEventListener('blur', () => kbDown.clear());

  function start(name) {
    stop();
    const game = $('game'); if (!game) return;
    addCss();
    const family = familyFor(name);
    const f = document.createElement('div'); f.id = 'ktFrame'; f.setAttribute('aria-hidden', 'true');
    f.innerHTML = `<svg viewBox="0 0 ${DEV[family].w} ${DEV[family].h}" xmlns="http://www.w3.org/2000/svg">${DEV[family].svg}</svg>`;
    game.insertBefore(f, game.firstChild);
    state = { name, family, system: systemFor(name), frameEl: f, bootEl: null, ro: null };
    try { state.ro = new ResizeObserver(place); state.ro.observe(game); } catch (e) { window.addEventListener('resize', place); }
    applyColor(); place(); boot();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function stop() {
    const game = $('game'), screen = $('screen');
    if (state) { try { state.ro?.disconnect(); } catch (e) {} state.frameEl?.remove(); state.bootEl?.remove(); }
    window.removeEventListener('resize', place);
    state = null;
    game?.classList.remove('kt-framed');
    setSound(null);
    if (screen) ['left', 'top', 'width', 'height'].forEach(p => screen.style.removeProperty(p));
  }

  function toggle() {
    try { localStorage.setItem(KEY, wanted() ? '0' : '1'); } catch (e) {}
    place();
    return wanted();
  }

  // Retour à l'accueil = plus de cadre.
  document.addEventListener('DOMContentLoaded', () => {
    const game = $('game'); if (!game) return;
    new MutationObserver(() => { if (state && game.classList.contains('home-mode')) stop(); }).observe(game, { attributes: true, attributeFilter: ['class'] });
  });

  // ---------- V133 : le son sort de la console ----------
  // Chaque console a son « haut-parleur » : filtres Web Audio entre le jeu et la vraie sortie.
  // Portables : petit haut-parleur mono (graves coupés, aigus adoucis). Double écran : un peu plus ample.
  // Télé : son mono plus rond, un peu étouffé, avec une légère résonance de pièce.
  // Sans cadre (bouton « Cadre » ou écran trop petit), le son repart en direct.
  const SOUND = {
    vert:  { hp: 420, lp: 5200, peak: [2200, 3], mono: true },
    horiz: { hp: 300, lp: 6800, peak: [2600, 2], mono: true },
    dual:  { hp: 240, lp: 8500, peak: [2800, 1.5], mono: false },
    tv:    { hp: 90,  lp: 7200, peak: [200, 2.5], mono: true, room: 0.14 }
  };
  let soundProfile = null;
  function roomImpulse(ctx) {
    const len = Math.floor(ctx.sampleRate * 0.35), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    return buf;
  }
  function rewire(ctx) {
    const inp = ctx.__ktIn, real = ctx.__ktReal; if (!inp || !real) return;
    try { inp.disconnect(); } catch (e) {}
    (ctx.__ktNodes || []).forEach(n => { try { n.disconnect(); } catch (e) {} });
    ctx.__ktNodes = [];
    const P = SOUND[soundProfile];
    if (!P) { inp.connect(real); ctx.__ktWired = 'direct'; return; }
    const N = [], add = n => (N.push(n), n);
    const hp = add(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = P.hp; hp.Q.value = 0.7;
    const lp = add(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = P.lp; lp.Q.value = 0.6;
    const pk = add(ctx.createBiquadFilter()); pk.type = 'peaking'; pk.frequency.value = P.peak[0]; pk.gain.value = P.peak[1]; pk.Q.value = 1;
    let last = pk;
    inp.connect(hp); hp.connect(lp); lp.connect(pk);
    if (P.mono) { const m = add(ctx.createGain()); m.channelCount = 1; m.channelCountMode = 'explicit'; m.channelInterpretation = 'speakers'; last.connect(m); last = m; }
    const out = add(ctx.createGain()); out.gain.value = 1.0; last.connect(out); out.connect(real);
    if (P.room) {
      const cv = add(ctx.createConvolver()); cv.buffer = roomImpulse(ctx);
      const wet = add(ctx.createGain()); wet.gain.value = P.room; last.connect(cv); cv.connect(wet); wet.connect(real);
    }
    ctx.__ktNodes = N; ctx.__ktWired = soundProfile;
  }
  function setSound(profile) {
    const p = SOUND[profile] ? profile : null;
    if (p === soundProfile) return;
    soundProfile = p;
    for (const c of window.__jarvisGameAudio || []) { try { rewire(c); } catch (e) {} }
  }
  window.KARTOUCH_SOUND = { rewire, set: setSound, get profile() { return soundProfile; }, describe: ctx => ctx && ctx.__ktWired };

  window.KARTOUCH_FRAME = { recolor: applyColor, cycleColor, colors: COLOR_ORDER, get color() { return colorId(); }, pressed: () => [...pressed()], start, stop, toggle, place, familyFor, systemFor, layout, enabled: wanted, get current() { return state && { family: state.family, system: state.system }; } };
})();
