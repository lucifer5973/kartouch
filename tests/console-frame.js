'use strict';
// V132 — la console autour du jeu : bonne console selon le fichier, intro qui s'efface, écran de jeu
// placé dans l'écran dessiné, bouton « Cadre », retrait du cadre en revenant à l'accueil,
// et pas de cadre quand il rendrait le jeu trop petit.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');

module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('console autour du jeu', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); } catch (e) { return skip('console autour du jeu', 'Chromium non installé'); }
  try {
    const open = async (viewport) => {
      const page = await (await browser.newContext({ viewport })).newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchErrReports', '0'); localStorage.setItem('kartouchLang', 'fr'); });
      await page.goto(PAGE); await page.waitForSelector('#simpleGameBar', { state: 'attached', timeout: 15000 });
      await page.evaluate(() => { document.getElementById('game').classList.remove('home-mode'); });
      return { page, errors };
    };
    const { page, errors } = await open({ width: 1366, height: 768 });
    const fam = await page.evaluate(() => ['a.gb', 'b.gbc', 'c.gba', 'd.gg', 'e.nds', 'f.sfc', 'g.n64', 'h.cue'].map(n => KARTOUCH_FRAME.familyFor(n) + ':' + KARTOUCH_FRAME.systemFor(n)));
    ok(fam.join('|') === 'vert:Game Boy|vert:Game Boy Color|horiz:Game Boy Advance|horiz:Game Gear|dual:Nintendo DS|tv:Super Nintendo|tv:Nintendo 64|tv:PlayStation',
      'console autour du jeu : la bonne console selon le fichier (portable, double écran, télé)', fam.join('|'));

    const r = await page.evaluate(() => {
      KARTOUCH_FRAME.start('Star Pilot.gba');
      const g = document.getElementById('game').getBoundingClientRect(), s = document.getElementById('screen').getBoundingClientRect();
      const boot = document.getElementById('ktBoot');
      return { framed: document.getElementById('game').classList.contains('kt-framed'), inside: s.left > g.left && s.right < g.right && s.top > g.top && s.bottom < g.bottom,
        ratio: +(s.width / s.height).toFixed(2), boot: boot ? boot.textContent : '', svg: !!document.querySelector('#ktFrame svg'), logos: /nintendo|sony|sega/i.test(document.getElementById('ktFrame').innerHTML) };
    });
    ok(r.framed && r.inside && Math.abs(r.ratio - 1.5) < 0.03 && r.svg && !r.logos, 'console autour du jeu : le jeu est placé dans l’écran de la console dessinée (sans logo de marque)', JSON.stringify(r));
    ok(/KARTOUCH/.test(r.boot) && /Game Boy Advance/.test(r.boot), 'console autour du jeu : intro « KARTOUCH + nom de la console » au lancement', r.boot);
    await page.waitForTimeout(2400);
    ok(await page.evaluate(() => !document.getElementById('ktBoot')), 'console autour du jeu : l’intro disparaît toute seule (≈ 2 s)');
    const led = await page.evaluate(() => { const l = document.querySelector('#ktFrame .kt-led'); return l && { on: l.classList.contains('on'), fill: getComputedStyle(l).fill }; });
    ok(led && led.on && /255, 59, 47/.test(led.fill), 'console autour du jeu : la LED est allumée pendant la partie (V133)', JSON.stringify(led));
    const leds = await page.evaluate(() => ['a.gb', 'c.nds', 'd.sfc', 'e.gba'].map(n => { KARTOUCH_FRAME.start(n); return document.querySelectorAll('#ktFrame .kt-led').length; }));
    ok(leds.join() === '1,1,1,1', 'console autour du jeu : une LED sur chaque console', leds.join());

    // V135 — détails : coloris, boutons qui s'enfoncent, vis et étiquette
    await page.evaluate(() => { localStorage.removeItem('kartouchFrameColor'); KARTOUCH_FRAME.start('d.gba'); });
    const col0 = await page.evaluate(() => getComputedStyle(document.querySelector('#ktFrame .kt-body')).fill);
    await page.click('#simpleGameBar [data-k=frame_color]');
    const col1 = await page.evaluate(() => ({ c: KARTOUCH_FRAME.color, fill: getComputedStyle(document.querySelector('#ktFrame .kt-body')).fill, saved: localStorage.getItem('kartouchFrameColor') }));
    ok(/154, 162, 124/.test(col0) && col1.c === 'gris' && /185, 183, 176/.test(col1.fill) && col1.saved === 'gris', 'consoles détaillées : le bouton « Coloris » change la couleur de la console (gardée)', JSON.stringify({ col0, col1 }));
    await page.keyboard.down('ArrowLeft'); await page.keyboard.down('x'); await page.waitForTimeout(120);
    const down = await page.evaluate(() => [...document.querySelectorAll('#ktFrame .kt-k.down')].map(e => e.dataset.k).sort().join(','));
    await page.keyboard.up('ArrowLeft'); await page.keyboard.up('x'); await page.waitForTimeout(120);
    const up = await page.evaluate(() => document.querySelectorAll('#ktFrame .kt-k.down').length);
    ok(down === 'a,left' && up === 0, 'consoles détaillées : les boutons dessinés s’enfoncent quand on appuie (clavier ou manette)', JSON.stringify({ down, up }));
    const det = await page.evaluate(() => ['a.gb', 'b.gba', 'c.nds', 'd.sfc'].map(n => { KARTOUCH_FRAME.start(n); const h = document.getElementById('ktFrame').innerHTML; const f = document.getElementById('ktFrame'); return [!/MODÈLE/.test(f.textContent), /ktShine/.test(h), f.querySelectorAll('.kt-screw').length >= 2, f.querySelectorAll('.kt-k').length >= 2].every(Boolean); }));
    ok(det.every(Boolean), 'consoles détaillées : relief, vis et boutons sur chaque console (sans étiquette « modèle »)', JSON.stringify(det));
    await page.evaluate(() => { localStorage.removeItem('kartouchFrameColor'); KARTOUCH_FRAME.start('d.gba'); });

    const label = await page.textContent('#simpleGameBar [data-k=frame]');
    await page.click('#simpleGameBar [data-k=frame]');
    const off = await page.evaluate(() => ({ framed: document.getElementById('game').classList.contains('kt-framed'), w: document.getElementById('screen').style.width, saved: localStorage.getItem('kartouchFrame') }));
    await page.click('#simpleGameBar [data-k=frame]');
    const on = await page.evaluate(() => document.getElementById('game').classList.contains('kt-framed'));
    ok(/Cadre/.test(label) && !off.framed && off.w === '' && off.saved === '0' && on, 'console autour du jeu : le bouton « Cadre » enlève et remet la console (réglage gardé)', JSON.stringify({ label, off, on }));

    await page.evaluate(() => document.getElementById('game').classList.add('home-mode'));
    await page.waitForTimeout(100);
    const gone = await page.evaluate(() => ({ frame: !!document.getElementById('ktFrame'), framed: document.getElementById('game').classList.contains('kt-framed'), w: document.getElementById('screen').style.width }));
    ok(!gone.frame && !gone.framed && gone.w === '', 'console autour du jeu : retirée en revenant à l’accueil', JSON.stringify(gone));
    ok(errors.length === 0, 'console autour du jeu : aucune erreur JavaScript', errors.join(' | '));

    // V133 — le son sort de la console : un son grave (100 Hz) est fortement réduit par le petit
    // haut-parleur de la portable, et repart en direct quand on enlève le cadre.
    const snd = await page.evaluate(async () => {
      window.__jarvisAudioTag = true; const ctx = new AudioContext(); window.__jarvisAudioTag = false;
      await ctx.resume();
      const osc = ctx.createOscillator(); osc.frequency.value = 100; osc.connect(ctx.destination); osc.start();
      const rms = async (node) => { const a = ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); await new Promise(r => setTimeout(r, 350)); const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); try { node.disconnect(a); } catch (e) {} return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); };
      const out = {};
      KARTOUCH_FRAME.start('a.gb'); out.wiredGb = KARTOUCH_SOUND.describe(ctx);
      const nodes = ctx.__ktNodes; out.gb = await rms(nodes[nodes.length - 1]);
      KARTOUCH_FRAME.start('b.sfc'); out.wiredTv = KARTOUCH_SOUND.describe(ctx); out.tvNodes = ctx.__ktNodes.map(n => n.constructor.name).join(',');
      KARTOUCH_FRAME.toggle(); out.wiredOff = KARTOUCH_SOUND.describe(ctx); out.direct = await rms(ctx.__ktIn);
      KARTOUCH_FRAME.toggle(); KARTOUCH_FRAME.stop(); out.wiredStop = KARTOUCH_SOUND.describe(ctx);
      osc.stop(); await ctx.close(); return out;
    });
    ok(snd.wiredGb === 'vert' && snd.wiredTv === 'tv' && /ConvolverNode/.test(snd.tvNodes) && snd.wiredOff === 'direct' && snd.wiredStop === 'direct',
      'son de la console : haut-parleur de portable, son de télé (avec résonance), direct sans cadre (V133)', JSON.stringify(snd));
    ok(snd.direct > 0.2 && snd.gb < snd.direct * 0.5, 'son de la console : le petit haut-parleur coupe vraiment les graves', JSON.stringify({ gb: snd.gb, direct: snd.direct }));

    // Téléphone en portrait : la télé reste, la portable horizontale serait trop petite → jeu sans cadre.
    const t = await open({ width: 412, height: 915 });
    const tel = await t.page.evaluate(() => { const out = {}; for (const n of ['a.gba', 'b.gb', 'c.nds']) { KARTOUCH_FRAME.start(n); out[n] = document.getElementById('game').classList.contains('kt-framed'); } return out; });
    ok(tel['a.gba'] === false && tel['b.gb'] === true && tel['c.nds'] === true, 'console autour du jeu : sur téléphone, pas de cadre quand il rendrait le jeu trop petit', JSON.stringify(tel));
  } finally { try { await browser?.close(); } catch (e) {} }
};
