// Kartouch — fabrique tous les visuels de la marque à partir d'un seul dessin (outil de développement).
// Utilisation : node scripts/make-brand.js   (demande Playwright ; les images produites sont déjà dans le projet)
// Sorties :
//   assets/brand/      icône Play Store 512, bannière Play Store 1024x500, profil + bannière YouTube, logo SVG
//   assets/android/res icônes Android (toutes densités, icône adaptative) et écrans de démarrage,
//                      copiés dans le projet Android par scripts/patch-android.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const BRAND = path.join(ROOT, 'assets', 'brand');
const RES = path.join(ROOT, 'assets', 'android', 'res');

const C = { bg: '#070B14', bg2: '#0B1222', cyan: '#3BE8FF', violet: '#B46BFF', text: '#E6F4FF', muted: '#7D93AD' };
// Le signe Kartouch : anneau ouvert (une orbite) + K, dégradé cyan → violet, et une « nova » (point violet).
const MARK = (id = 'g') => `
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.cyan}"/><stop offset="1" stop-color="${C.violet}"/></linearGradient></defs>
  <circle cx="24" cy="24" r="20" fill="none" stroke="url(#${id})" stroke-width="2.6" stroke-dasharray="96 30" stroke-linecap="round" transform="rotate(-35 24 24)"/>
  <path d="M18 15V33M31.5 15L18.5 26.5M23.2 22.4L32 33" fill="none" stroke="url(#${id})" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="38.5" cy="10" r="2.8" fill="${C.violet}"/>`;
const markSvg = (size, glow = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" style="${glow ? `filter:drop-shadow(0 0 ${size / 22}px rgba(59,232,255,.55)) drop-shadow(0 0 ${size / 10}px rgba(180,107,255,.30))` : ''}">${MARK()}</svg>`;
const bgCss = `background:radial-gradient(70% 70% at 85% 0%,rgba(180,107,255,.30),transparent 60%),radial-gradient(70% 70% at 0% 100%,rgba(59,232,255,.22),transparent 60%),${C.bg};`;
const font = `font-family:Montserrat,'Bahnschrift',sans-serif;`;
const word = (px) => `<div style="${font}font-weight:700;font-size:${px}px;letter-spacing:.30em;margin-right:-.30em;background:linear-gradient(120deg,${C.cyan},${C.violet});-webkit-background-clip:text;color:transparent;line-height:1">KARTOUCH</div>`;
// Cartes « consoles » comme dans l'interface (aucune image de jeu réelle).
const cards = (h, n = 5) => {
  const list = [['GBA', '#7b6cff'], ['PSP', '#4f8bff'], ['DS', '#5ec8ff'], ['PS2', '#4a6cff'], ['N64', '#ff9f43']].slice(0, n);
  return `<div style="display:flex;gap:${h * .1}px;align-items:flex-end">` + list.map(([m, c], i) => `
    <div style="position:relative;width:${h * .62}px;height:${h * (i % 2 ? .82 : 1)}px;border-radius:${h * .07}px;overflow:hidden;border:1px solid rgba(255,255,255,.10);
      background:linear-gradient(160deg,${c}44,rgba(14,22,38,.92) 60%);box-shadow:0 ${h * .06}px ${h * .2}px rgba(0,0,0,.45)">
      <div style="position:absolute;left:0;top:0;bottom:0;width:${h * .04}px;background:${c};box-shadow:0 0 ${h * .08}px ${c}"></div>
      <div style="position:absolute;right:${h * .05}px;top:${h * .03}px;${font}font-weight:700;font-size:${h * .2}px;color:${c};opacity:.85">${m}</div>
      <div style="position:absolute;left:${h * .1}px;right:${h * .08}px;bottom:${h * .09}px;height:${h * .09}px;border-radius:${h * .03}px;background:linear-gradient(120deg,${C.cyan},${C.violet})"></div>
    </div>`).join('') + '</div>';
};

async function shot(page, html, w, h, file, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;${transparent ? 'background:transparent' : ''}">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // Logo vectoriel (site, documents)
  fs.mkdirSync(BRAND, { recursive: true });
  fs.writeFileSync(path.join(BRAND, 'kartouch-logo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${MARK()}</svg>\n`);
  // Icône complète (Play Store 512 et anciens Android) : fond nuit + signe lumineux
  const icon = s => `<div style="width:${s}px;height:${s}px;${bgCss}display:grid;place-items:center">${markSvg(s * .70)}</div>`;
  await shot(page, icon(512), 512, 512, path.join(BRAND, 'playstore-icon-512.png'));
  // Profil YouTube 800 (affiché en rond : le signe reste bien au centre)
  await shot(page, icon(800), 800, 800, path.join(BRAND, 'youtube-profil-800.png'));
  // Bannière Play Store 1024x500
  await shot(page, `<div style="width:1024px;height:500px;${bgCss}display:flex;align-items:center;justify-content:space-between;padding:0 70px;box-sizing:border-box">
      <div style="display:flex;flex-direction:column;gap:20px">${markSvg(100)}${word(52)}
        <div style="${font}font-size:26px;font-weight:500;color:${C.text}">Tous tes jeux. Aucun réglage.</div></div>
      ${cards(150, 4)}</div>`, 1024, 500, path.join(BRAND, 'playstore-banniere-1024x500.png'));
  // Bannière YouTube 2560x1440 (zone visible partout : 1546x423 au centre)
  await shot(page, `<div style="width:2560px;height:1440px;${bgCss}display:grid;place-items:center">
      <div style="width:1546px;height:423px;display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;align-items:center;gap:40px">${markSvg(190)}<div>${word(80)}
          <div style="${font}font-size:44px;font-weight:500;color:${C.text};margin-top:26px">Tous tes jeux. Aucun réglage.</div></div></div>
        ${cards(190, 3)}</div></div>`, 2560, 1440, path.join(BRAND, 'youtube-banniere-2560x1440.png'));

  // Android : icône adaptative (avant-plan transparent 108 dp, signe dans la zone sûre de 66 dp) + icônes classiques
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const fg = Math.round(108 * k), leg = Math.round(48 * k);
    await shot(page, `<div style="width:${fg}px;height:${fg}px;display:grid;place-items:center">${markSvg(fg * .56)}</div>`, fg, fg, path.join(RES, `mipmap-${d}`, 'ic_launcher_foreground.png'), true);
    await shot(page, `<div style="width:${leg}px;height:${leg}px;border-radius:${leg * .22}px;overflow:hidden">${icon(leg)}</div>`, leg, leg, path.join(RES, `mipmap-${d}`, 'ic_launcher.png'), true);
    await shot(page, `<div style="width:${leg}px;height:${leg}px;border-radius:50%;overflow:hidden">${icon(leg)}</div>`, leg, leg, path.join(RES, `mipmap-${d}`, 'ic_launcher_round.png'), true);
  }
  fs.mkdirSync(path.join(RES, 'values'), { recursive: true });
  fs.writeFileSync(path.join(RES, 'values', 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${C.bg2}</color>\n</resources>\n`);
  // Écrans de démarrage (mêmes dossiers et tailles que le projet Capacitor)
  const splash = { 'drawable': [480, 320], 'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720], 'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280],
    'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280], 'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920] };
  for (const [dir, [w, h]] of Object.entries(splash)) {
    const m = Math.min(w, h);
    await shot(page, `<div style="width:${w}px;height:${h}px;${bgCss}display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${m * .06}px">${markSvg(m * .32)}${word(m * .075)}</div>`, w, h, path.join(RES, dir, 'splash.png'));
  }
  await browser.close();
  console.log('✔ Visuels Kartouch créés dans assets/brand et assets/android/res');
})();
