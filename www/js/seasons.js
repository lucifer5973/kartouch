// V145 — Thèmes des fêtes : Kartouch se déguise tout seul selon la date (Noël, Nouvel An, Nouvel An lunaire,
// Saint-Valentin, Pâques, Fête de la musique, Halloween). Guirlande dessinée en haut de l'écran, petits flocons /
// cœurs / confettis en pixels sur l'accueil (jamais pendant une partie), fond de la console aux couleurs de la fête
// et message à l'allumage de la console. Réglages → « Thème des fêtes » : automatique, désactivé ou une fête au choix.
(function () {
  const KEY = 'kartouchSeason';
  const D = (y, m, d) => new Date(y, m - 1, d);
  const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
  // Dimanche de Pâques (calendrier grégorien, méthode de Meeus).
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
      da = ((h + l - 7 * m + 114) % 31) + 1;
    return D(y, mo, da);
  }
  // Nouvel An lunaire (1er jour) : table, car il suit la lune.
  const LUNAR = { 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11] };

  const G = (fr, en, es, de, it, pt) => ({ fr, en, es, de, it, pt });
  const SEASONS = [
    { id: 'noel', name: G('Noël', 'Christmas', 'Navidad', 'Weihnachten', 'Natale', 'Natal'),
      hello: G('Joyeux Noël !', 'Merry Christmas!', '¡Feliz Navidad!', 'Frohe Weihnachten!', 'Buon Natale!', 'Feliz Natal!'),
      range: y => [D(y, 12, 1), D(y, 12, 26)], fx: 'snow', strip: 'bulbs', bg1: '#b3262e', bg2: '#0f3b2a', colors: ['#e23b3b', '#f6c344', '#3fae5a', '#4fa3e0'] },
    { id: 'nouvelan', name: G('Nouvel An', 'New Year', 'Año Nuevo', 'Neujahr', 'Capodanno', 'Ano Novo'),
      hello: G('Bonne année !', 'Happy New Year!', '¡Feliz Año Nuevo!', 'Frohes neues Jahr!', 'Buon anno!', 'Feliz Ano Novo!'),
      range: y => [D(y, 12, 27), D(y + 1, 1, 3)], prev: y => [D(y - 1, 12, 27), D(y, 1, 3)], fx: 'confetti', strip: 'confetti', bg1: '#c9a227', bg2: '#141a3a', colors: ['#f6c344', '#ffffff', '#e86fb2', '#4fa3e0', '#7fe08a'] },
    { id: 'lunaire', name: G('Nouvel An lunaire', 'Lunar New Year', 'Año Nuevo Lunar', 'Mondneujahr', 'Capodanno lunare', 'Ano Novo Lunar'),
      hello: G('Bonne année lunaire !', 'Happy Lunar New Year!', '¡Feliz Año Nuevo Lunar!', 'Frohes Mondneujahr!', 'Buon anno lunare!', 'Feliz Ano Novo Lunar!'),
      range: y => { const l = LUNAR[y]; if (!l) return null; const d = D(y, l[0], l[1]); return [addDays(d, -1), addDays(d, 3)]; },
      fx: 'petals', strip: 'lanterns', bg1: '#c8202f', bg2: '#5a0f14', colors: ['#e23b3b', '#f6c344', '#ff9fb2'] },
    { id: 'valentin', name: G('Saint-Valentin', 'Valentine’s Day', 'San Valentín', 'Valentinstag', 'San Valentino', 'Dia dos Namorados'),
      hello: G('Bonne Saint-Valentin !', 'Happy Valentine’s Day!', '¡Feliz San Valentín!', 'Schönen Valentinstag!', 'Buon San Valentino!', 'Feliz Dia dos Namorados!'),
      range: y => [D(y, 2, 10), D(y, 2, 14)], fx: 'hearts', strip: 'hearts', bg1: '#e0507a', bg2: '#5a1430', colors: ['#ff5c8a', '#ff9fb2', '#ffffff'] },
    { id: 'paques', name: G('Pâques', 'Easter', 'Pascua', 'Ostern', 'Pasqua', 'Páscoa'),
      hello: G('Joyeuses Pâques !', 'Happy Easter!', '¡Felices Pascuas!', 'Frohe Ostern!', 'Buona Pasqua!', 'Feliz Páscoa!'),
      range: y => { const e = easter(y); return [addDays(e, -3), addDays(e, 1)]; }, fx: 'petals', strip: 'eggs', bg1: '#6fb7a8', bg2: '#3c4f8a', colors: ['#ffd1dc', '#c7e9b0', '#fff3a6', '#bcd7ff', '#e2c6ff'] },
    { id: 'musique', name: G('Fête de la musique', 'Music Day', 'Día de la Música', 'Fête de la Musique', 'Festa della Musica', 'Dia da Música'),
      hello: G('Bonne Fête de la musique !', 'Happy Music Day!', '¡Feliz Día de la Música!', 'Schöne Fête de la Musique!', 'Buona Festa della Musica!', 'Feliz Dia da Música!'),
      range: y => [D(y, 6, 21), D(y, 6, 21)], fx: 'notes', strip: 'notes', bg1: '#3a7bd5', bg2: '#1b1a4a', colors: ['#ffffff', '#f6c344', '#7fe08a'] },
    { id: 'halloween', name: G('Halloween', 'Halloween', 'Halloween', 'Halloween', 'Halloween', 'Halloween'),
      hello: G('Joyeux Halloween !', 'Happy Halloween!', '¡Feliz Halloween!', 'Fröhliches Halloween!', 'Buon Halloween!', 'Feliz Halloween!'),
      range: y => [D(y, 10, 24), D(y, 10, 31)], fx: 'leaves', strip: 'bunting', bg1: '#e0782a', bg2: '#2a1540', colors: ['#f08a24', '#8e4fd1', '#f6c344', '#2b2e29'] }
  ];

  const lang = () => (window.KT && KT.lang) || 'fr';
  const pick = o => o[lang()] || o.en || o.fr;
  const choice = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } };
  function byDate(now) {
    const t = D(now.getFullYear(), now.getMonth() + 1, now.getDate()), y = now.getFullYear();
    for (const s of SEASONS) for (const r of [s.range(y), s.prev && s.prev(y)]) if (r && t >= r[0] && t <= r[1]) return s;
    return null;
  }
  function current(now) {
    const c = choice();
    if (c === 'off') return null;
    if (c !== 'auto') return SEASONS.find(s => s.id === c) || null;
    return byDate(now || new Date());
  }

  // ---------- guirlande (SVG dessiné ici, en haut de l'écran) ----------
  function stripSvg(s) {
    const c = s.colors, n = 8, w = 32 * n; let g = '';
    for (let i = 0; i < n; i++) {
      const x = i * 32 + 16, col = c[i % c.length];
      if (s.strip === 'bulbs') g += `<rect x="${x - 2}" y="4" width="4" height="3" fill="#2b2e29"/><rect x="${x - 4}" y="7" width="8" height="10" rx="4" fill="${col}"/><rect x="${x - 2}" y="9" width="2" height="3" fill="#fff" opacity=".6"/>`;
      else if (s.strip === 'confetti') g += `<rect x="${x - 6}" y="${5 + (i % 3) * 3}" width="5" height="5" fill="${col}"/><rect x="${x + 4}" y="${9 - (i % 2) * 4}" width="4" height="4" fill="${c[(i + 2) % c.length]}"/>`;
      else if (s.strip === 'lanterns') g += `<rect x="${x - 1}" y="2" width="2" height="4" fill="#f6c344"/><rect x="${x - 6}" y="6" width="12" height="11" rx="5" fill="${c[0]}"/><rect x="${x - 6}" y="10" width="12" height="2" fill="#f6c344"/>`;
      else if (s.strip === 'hearts') g += `<path d="M${x - 6} ${9}h4v-2h4v2h4v4h-2v2h-2v2h-4v-2h-2v-2h-2z" fill="${col}"/>`;
      else if (s.strip === 'eggs') g += `<ellipse cx="${x}" cy="12" rx="6" ry="8" fill="${col}"/><rect x="${x - 6}" y="11" width="12" height="2" fill="#fff" opacity=".7"/>`;
      else if (s.strip === 'notes') g += `<rect x="${x + 2}" y="3" width="2" height="11" fill="${col}"/><rect x="${x - 3}" y="12" width="7" height="5" rx="2" fill="${col}"/><rect x="${x + 2}" y="3" width="6" height="2" fill="${col}"/>`;
      else if (s.strip === 'bunting') g += `<polygon points="${x - 12},4 ${x + 12},4 ${x},20" fill="${col}"/>`;
    }
    const line = s.strip === 'bunting' || s.strip === 'bulbs' || s.strip === 'lanterns' ? `<path d="M0 4 Q ${w / 4} 8 ${w / 2} 4 T ${w} 4" stroke="#2b2e29" stroke-width="2" fill="none"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="22" viewBox="0 0 ${w} 22" shape-rendering="crispEdges">${line}${g}</svg>`;
  }

  // ---------- petites particules en pixels (accueil seulement) ----------
  let canvas = null, raf = 0, parts = [], last = 0, filled = false;
  const onHome = () => { const g = document.getElementById('game'); return !g || g.classList.contains('home-mode'); };
  const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function spawn(s, w, h, fresh) {
    const c = s.colors;
    return { x: Math.random() * w, y: fresh ? Math.random() * h : -12, vy: 18 + Math.random() * 30, vx: (Math.random() - .5) * 14,
      sw: Math.random() * 6.28, z: 3 + Math.floor(Math.random() * 3), col: s.fx === 'snow' ? '#ffffff' : c[Math.floor(Math.random() * c.length)] };
  }
  function drawP(ctx, p, fx) {
    const z = p.z;
    // petit contour sombre : les pixels restent visibles sur l'écran vert clair comme sur le fond sombre
    ctx.save(); ctx.translate(1, 1); ctx.fillStyle = 'rgba(31,38,22,.55)'; shape(ctx, p, fx, z); ctx.restore();
    ctx.fillStyle = p.col; shape(ctx, p, fx, z);
  }
  function shape(ctx, p, fx, z) {
    if (fx === 'hearts') { ctx.fillRect(p.x, p.y + z, z * 2, z); ctx.fillRect(p.x + z * 3, p.y + z, z * 2, z); ctx.fillRect(p.x, p.y + z * 2, z * 5, z); ctx.fillRect(p.x + z, p.y + z * 3, z * 3, z); ctx.fillRect(p.x + z * 2, p.y + z * 4, z, z); }
    else if (fx === 'notes') { ctx.fillRect(p.x + z * 2, p.y, z, z * 4); ctx.fillRect(p.x, p.y + z * 3, z * 2, z * 2); }
    else if (fx === 'leaves' || fx === 'petals') { ctx.fillRect(p.x, p.y, z * 2, z); ctx.fillRect(p.x + z, p.y + z, z * 2, z); }
    else if (fx === 'confetti') ctx.fillRect(p.x, p.y, z * 1.6, z * (1 + Math.abs(Math.sin(p.sw))));
    else { ctx.fillRect(p.x + z, p.y, z, z * 3); ctx.fillRect(p.x, p.y + z, z * 3, z); }   // flocon en croix
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    const s = current(); if (!s || !canvas) return;
    const show = onHome() && !document.hidden && !reduced();
    canvas.style.display = show ? '' : 'none'; if (!show) { last = ts; return; }
    if (ts - last < 33) return; const dt = Math.min(.1, (ts - (last || ts)) / 1000); last = ts;
    const w = canvas.width = window.innerWidth, h = canvas.height = window.innerHeight, ctx = canvas.getContext('2d');
    const want = Math.min(40, Math.round(w * h / 32000));
    while (parts.length < want) parts.push(spawn(s, w, h, !filled));
    filled = true;
    ctx.globalAlpha = .9;
    parts = parts.filter(p => { p.sw += dt * 2; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.sw) * 10) * dt; drawP(ctx, p, s.fx); return p.y < h + 20; });
  }

  // ---------- appliquer ----------
  function apply() {
    const s = current(), root = document.documentElement;
    let strip = document.getElementById('ktSeasonStrip');
    if (!s) { delete root.dataset.season; strip?.remove(); canvas?.remove(); canvas = null; parts = []; filled = false; window.KARTOUCH_FRAME?.recolor?.(); return; }
    root.dataset.season = s.id;
    if (!strip) { strip = document.createElement('div'); strip.id = 'ktSeasonStrip'; strip.setAttribute('aria-hidden', 'true'); document.body.appendChild(strip); }
    strip.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(stripSvg(s))}")`;
    strip.title = pick(s.hello);
    if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'ktSeasonFx'; canvas.setAttribute('aria-hidden', 'true'); document.body.appendChild(canvas); parts = []; filled = false; }
    else if (canvas.dataset.s !== s.id) { parts = []; filled = false; }
    canvas.dataset.s = s.id;
    if (!raf) raf = requestAnimationFrame(loop);
    window.KARTOUCH_FRAME?.recolor?.();
  }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} apply(); }

  const css = document.createElement('style'); css.id = 'ktSeasonCss';
  css.textContent = `#ktSeasonStrip{position:fixed;left:0;right:0;top:0;height:22px;z-index:40;pointer-events:none;background-repeat:repeat-x;background-position:0 0}
#ktSeasonFx{position:fixed;inset:0;width:100vw;height:100vh;z-index:35;pointer-events:none;image-rendering:pixelated}
#ktBoot .kt-hello{margin-top:12px;font-size:20px;font-weight:700;letter-spacing:.06em;color:#b3262e}
html[data-season] body>header{margin-top:16px}`;
  (document.head || document.documentElement).appendChild(css);

  // Option dans les réglages (mode simple).
  function settingsRow() {
    const c = choice(), opt = (v, label) => `<option value="${v}" ${c === v ? 'selected' : ''}>${label}</option>`;
    const L = { fr: ['Thème des fêtes', 'Automatique (selon la date)', 'Désactivé'], en: ['Holiday theme', 'Automatic (by date)', 'Off'], es: ['Tema de fiestas', 'Automático (según la fecha)', 'Desactivado'],
      de: ['Feiertags-Design', 'Automatisch (nach Datum)', 'Aus'], it: ['Tema delle feste', 'Automatico (in base alla data)', 'Disattivato'], pt: ['Tema das festas', 'Automático (pela data)', 'Desativado'] };
    const l = L[lang()] || L.en;
    return `<div class="row"><label for="ssSeason" style="font-weight:700">🎄 ${l[0]}</label><select id="ssSeason">${opt('auto', l[1])}${opt('off', l[2])}${SEASONS.map(s => opt(s.id, pick(s.name))).join('')}</select></div>`;
  }
  function bindSettings() { const el = document.getElementById('ssSeason'); if (el) el.onchange = e => set(e.target.value); }

  window.KARTOUCH_SEASON = { current, byDate, apply, set, choice, greeting: () => { const s = current(); return s ? pick(s.hello) : ''; }, list: SEASONS.map(s => s.id), easter, settingsRow, bindSettings, stripSvg: id => stripSvg(SEASONS.find(s => s.id === id)) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
  window.addEventListener('kartouch-lang', apply);
  // à minuit, la fête peut changer
  setInterval(apply, 10 * 60 * 1000);
})();
