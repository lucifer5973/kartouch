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

  // --- les consoles : viewBox, zone de l'écran de jeu (même repère), dessin SVG original
  const INK = '#1f2616', LCD = '#c6cf9c', BODY = '#9aa27c', BODY2 = '#7f8766', DARK = '#141612';
  const DEV = {
    vert: { w: 360, h: 600, scr: [60, 64, 240, 216], svg: `
      <rect x="6" y="6" width="348" height="588" rx="26" fill="${BODY}" stroke="${INK}" stroke-width="6"/>
      <rect x="36" y="36" width="288" height="272" rx="12" fill="${INK}"/>
      <circle class="kt-led" cx="48" cy="150" r="6"/>
      <text x="180" y="334" text-anchor="middle" font-family="Pixelify Sans,monospace" font-size="18" fill="${INK}" letter-spacing="3">KARTOUCH POCKET</text>
      <path d="M78 382 h28 v-28 h28 v28 h28 v28 h-28 v28 h-28 v-28 h-28 z" fill="${INK}"/>
      <circle cx="292" cy="376" r="24" fill="${INK}"/><circle cx="238" cy="410" r="24" fill="${INK}"/>
      <rect x="126" y="486" width="46" height="14" rx="7" fill="${BODY2}" stroke="${INK}" stroke-width="3"/>
      <rect x="188" y="486" width="46" height="14" rx="7" fill="${BODY2}" stroke="${INK}" stroke-width="3"/>
      <g class="kt-spk" fill="${INK}"><circle cx="135" cy="534" r="5"/><circle cx="153" cy="534" r="5"/><circle cx="171" cy="534" r="5"/><circle cx="189" cy="534" r="5"/><circle cx="207" cy="534" r="5"/><circle cx="225" cy="534" r="5"/><circle cx="144" cy="552" r="5"/><circle cx="162" cy="552" r="5"/><circle cx="180" cy="552" r="5"/><circle cx="198" cy="552" r="5"/><circle cx="216" cy="552" r="5"/><circle cx="135" cy="570" r="5"/><circle cx="153" cy="570" r="5"/><circle cx="171" cy="570" r="5"/><circle cx="189" cy="570" r="5"/><circle cx="207" cy="570" r="5"/><circle cx="225" cy="570" r="5"/></g>` },
    horiz: { w: 760, h: 380, scr: [220, 80, 320, 214], svg: `
      <path d="M120 10 h520 a110 110 0 0 1 110 110 v150 a100 100 0 0 1 -100 100 h-540 a100 100 0 0 1 -100 -100 v-150 a110 110 0 0 1 110 -110 z" fill="${BODY}" stroke="${INK}" stroke-width="6"/>
      <rect x="196" y="56" width="368" height="262" rx="14" fill="${INK}"/>
      <text x="380" y="346" text-anchor="middle" font-family="Pixelify Sans,monospace" font-size="18" fill="${INK}" letter-spacing="3">KARTOUCH POCKET</text>
      <path d="M78 176 h26 v-26 h26 v26 h26 v26 h-26 v26 h-26 v-26 h-26 z" fill="${INK}"/>
      <circle cx="660" cy="166" r="22" fill="${INK}"/><circle cx="614" cy="204" r="22" fill="${INK}"/>
      <rect x="96" y="290" width="40" height="12" rx="6" fill="${BODY2}" stroke="${INK}" stroke-width="3"/><rect x="624" y="290" width="40" height="12" rx="6" fill="${BODY2}" stroke="${INK}" stroke-width="3"/>
      <circle class="kt-led" cx="160" cy="90" r="6"/>
      <g class="kt-spk" fill="${INK}"><circle cx="610" cy="247" r="4.5"/><circle cx="625" cy="247" r="4.5"/><circle cx="640" cy="247" r="4.5"/><circle cx="655" cy="247" r="4.5"/><circle cx="670" cy="247" r="4.5"/><circle cx="618" cy="262" r="4.5"/><circle cx="632" cy="262" r="4.5"/><circle cx="648" cy="262" r="4.5"/><circle cx="662" cy="262" r="4.5"/><circle cx="610" cy="277" r="4.5"/><circle cx="625" cy="277" r="4.5"/><circle cx="640" cy="277" r="4.5"/><circle cx="655" cy="277" r="4.5"/><circle cx="670" cy="277" r="4.5"/></g>` },
    dual: { w: 420, h: 660, scr: [70, 44, 280, 420], svg: `
      <rect x="6" y="6" width="408" height="648" rx="30" fill="${BODY}" stroke="${INK}" stroke-width="6"/>
      <rect x="46" y="20" width="328" height="468" rx="14" fill="${INK}"/>
      <rect x="6" y="244" width="20" height="22" fill="${BODY2}"/><rect x="394" y="244" width="20" height="22" fill="${BODY2}"/>
      <text x="210" y="516" text-anchor="middle" font-family="Pixelify Sans,monospace" font-size="17" fill="${INK}" letter-spacing="3">KARTOUCH DUO</text>
      <circle class="kt-led" cx="76" cy="511" r="6"/>
      <g class="kt-spk" fill="${INK}"><circle cx="172" cy="624" r="4"/><circle cx="188" cy="624" r="4"/><circle cx="202" cy="624" r="4"/><circle cx="218" cy="624" r="4"/><circle cx="232" cy="624" r="4"/><circle cx="248" cy="624" r="4"/><circle cx="180" cy="640" r="4"/><circle cx="195" cy="640" r="4"/><circle cx="210" cy="640" r="4"/><circle cx="225" cy="640" r="4"/><circle cx="240" cy="640" r="4"/></g>
      <path d="M62 572 h24 v-24 h24 v24 h24 v24 h-24 v24 h-24 v-24 h-24 z" fill="${INK}"/>
      <circle cx="350" cy="560" r="17" fill="${INK}"/><circle cx="318" cy="590" r="17" fill="${INK}"/><circle cx="382" cy="590" r="17" fill="${INK}"/><circle cx="350" cy="620" r="17" fill="${INK}"/>` },
    tv: { w: 820, h: 640, scr: [70, 66, 560, 420], svg: `
      <rect x="8" y="8" width="804" height="560" rx="34" fill="${BODY}" stroke="${INK}" stroke-width="6"/>
      <rect x="44" y="40" width="612" height="472" rx="40" fill="${INK}"/>
      <rect x="680" y="40" width="104" height="472" rx="12" fill="${BODY2}" stroke="${INK}" stroke-width="4"/>
      <circle cx="732" cy="110" r="30" fill="${BODY}" stroke="${INK}" stroke-width="5"/><line x1="732" y1="110" x2="732" y2="84" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="732" cy="200" r="22" fill="${BODY}" stroke="${INK}" stroke-width="5"/>
      <g stroke="${INK}" stroke-width="5" stroke-linecap="round"><line x1="704" y1="290" x2="760" y2="290"/><line x1="704" y1="312" x2="760" y2="312"/><line x1="704" y1="334" x2="760" y2="334"/><line x1="704" y1="356" x2="760" y2="356"/></g>
      <text x="732" y="470" text-anchor="middle" font-family="Pixelify Sans,monospace" font-size="16" fill="${INK}" letter-spacing="2">KARTOUCH</text>
      <circle class="kt-led" cx="732" cy="420" r="7"/>
      <g class="kt-spk" fill="${INK}"><circle cx="712" cy="369" r="3.5"/><circle cx="726" cy="369" r="3.5"/><circle cx="738" cy="369" r="3.5"/><circle cx="752" cy="369" r="3.5"/><circle cx="719" cy="382" r="3.5"/><circle cx="732" cy="382" r="3.5"/><circle cx="745" cy="382" r="3.5"/><circle cx="712" cy="395" r="3.5"/><circle cx="726" cy="395" r="3.5"/><circle cx="738" cy="395" r="3.5"/><circle cx="752" cy="395" r="3.5"/></g>
      <rect x="120" y="566" width="80" height="60" fill="${BODY2}" stroke="${INK}" stroke-width="5"/><rect x="620" y="566" width="80" height="60" fill="${BODY2}" stroke="${INK}" stroke-width="5"/>` }
  };

  let state = null; // { name, family, frameEl, ro, bootEl }

  const css = `
#ktFrame{position:absolute;inset:0;z-index:0;pointer-events:none;display:flex;align-items:center;justify-content:center;background:#2b2e29}
#ktFrame svg{position:absolute;display:block;filter:drop-shadow(0 10px 24px rgba(0,0,0,.45))}
#game.kt-framed:before,#game.kt-framed:after{display:none!important}
#game.kt-framed{box-shadow:none!important}
#game.kt-framed #screen{position:absolute!important;z-index:1;background:${DARK};border-radius:6px;overflow:hidden}
#ktFrame .kt-spk circle{fill:#141612}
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
    game.appendChild(b); state.bootEl = b;
    // la LED s'allume en même temps que l'écran
    const led = state.frameEl?.querySelector('.kt-led'); led?.classList.remove('on');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => led?.classList.add('on'), reduce ? 0 : 300);
    place();
    const el = b; setTimeout(() => { el.remove(); if (state && state.bootEl === el) state.bootEl = null; }, 2100);
  }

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
    place(); boot();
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

  window.KARTOUCH_FRAME = { start, stop, toggle, place, familyFor, systemFor, layout, enabled: wanted, get current() { return state && { family: state.family, system: state.system }; } };
})();
