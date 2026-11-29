// Vérification de TOUS les boutons de l'interface :  npm run test:buttons   (≈ 3 minutes)
// Pour chaque bouton : page rechargée, fenêtre ouverte comme le ferait l'utilisateur, clic, puis relevé des
// erreurs JavaScript, des requêtes en échec et des boutons sans aucun effet visible. Vérifie aussi la touche Échap.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');
const fixtures = require('./fixtures');

const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html').replace(/\\/g, '/');
// Sans effet visible dans un navigateur de test, mais normaux (téléchargement, plein écran, micro, formulaire vide…).
const EXPECTED_SILENT = new Set(['fs', 'cloudFull', 'authSubmit', 'exportSettings', 'aiMic', 'cancelNewCheat']);
const MODALS = '.feature-modal,.premium-modal,.engine-modal,.cheat-modal,.graphics-modal,.auth-modal';

(async () => {
  const roms = fixtures.make(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-btn-')));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } }); await page.addInitScript(() => { try { if (window.top === window && !sessionStorage.getItem('ktTestInit')) { sessionStorage.setItem('ktTestInit', '1'); if (!localStorage.getItem('kartouchSimple')) localStorage.setItem('kartouchSimple', '0'); if (!localStorage.getItem('kartouchLang')) localStorage.setItem('kartouchLang', 'fr'); } } catch (e) {} }); 
  const log = { errors: [], dialogs: [] };
  page.on('pageerror', e => log.errors.push(e.message));
  page.on('dialog', d => { log.dialogs.push(d.type()); d.dismiss().catch(() => {}); });
  page.on('filechooser', () => log.dialogs.push('filechooser'));
  // Toujours en mode avancé (un bouton « Nouvelle interface » cliqué juste avant ne doit pas changer la suite).
  const prepare = async () => { await page.goto(PAGE); await page.evaluate(() => localStorage.setItem('kartouchSimple', '0')); await page.goto(PAGE); await page.waitForFunction(() => typeof libraryGames !== 'undefined' && libraryGames.length > 0, null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(300); // Chaque clic part du même état : un jeu, pas en favori (un clic précédent sur ☆ ne doit pas fausser la suite).
    await page.evaluate(async () => { try { for (const g of await dbAll()) { g.favorite = false; await dbPut(g); } libraryGames = await dbAll(); setHomeMode(true); renderHome(); } catch (e) {} }); await page.waitForTimeout(150); };

  // Un jeu dans la bibliothèque, pour que l'accueil affiche ses boutons.
  await page.goto(PAGE);
  await page.evaluate(async () => { localStorage.setItem('jarvisSetupSeenV54', '1'); const g = await addToLibrary(new File([new Uint8Array(4096)], 'homebrew.gba')); g.lastPlayed = Date.now(); await dbPut(g); });
  await prepare();
  const inventory = await page.evaluate(() => [...document.querySelectorAll('button')].map((b, i, all) => {
    const text = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim(), scope = b.closest('[id]')?.id || '';
    return { id: b.id, text, scope, n: all.slice(0, i).filter(x => !x.id && (x.closest('[id]')?.id || '') === scope && (x.innerText || x.textContent || '').replace(/\s+/g, ' ').trim() === text).length, disabled: b.disabled };
  }));

  let failed = 0;
  const problems = [];
  for (const b of inventory) {
    if (b.id === 'logoutBtn' || b.disabled) continue;
    log.errors = []; log.dialogs = [];
    await prepare();
    let r;
    try {
      r = await page.evaluate(async b => {
        const btn = b.id ? document.getElementById(b.id) : [...document.querySelectorAll('button')].filter(x => !x.id && (x.closest('[id]')?.id || '') === b.scope && (x.innerText || x.textContent || '').replace(/\s+/g, ' ').trim() === b.text)[b.n];
        if (!btn) return { missing: true };
        btn.closest('.feature-modal,.premium-modal,.engine-modal,.cheat-modal,.graphics-modal,.auth-modal')?.classList.add('open');
        const snap = () => JSON.stringify([[...document.querySelectorAll('.open')].map(e => e.id).sort(), document.getElementById('msg')?.innerText, Object.keys(localStorage).sort()]);
        const before = snap(); let mutations = 0;
        const mo = new MutationObserver(m => { mutations += m.length; }); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
        btn.click(); await new Promise(res => setTimeout(res, 1200)); mo.disconnect();
        return { effect: mutations > 0 || snap() !== before };
      }, b);
    } catch (e) { r = { navigated: true, effect: true }; }
    const label = `«${b.text}»${b.id ? ' #' + b.id : ''}`;
    if (r.missing) problems.push('introuvable : ' + label + ' (zone ' + b.scope + ', n° ' + b.n + ')');
    else if (log.errors.length) problems.push(`erreur JavaScript : ${label} → ${log.errors.join(' | ')}`);
    else if (r.navigated) problems.push('recharge la page sans prévenir : ' + label);
    else if (!r.effect && !log.dialogs.length && !EXPECTED_SILENT.has(b.id)) problems.push('aucun effet : ' + label);
  }

  await prepare();
  const modals = await page.evaluate(sel => [...document.querySelectorAll(sel)].map(m => m.id), MODALS);
  for (const id of modals) {
    await page.evaluate(id => document.getElementById(id).classList.add('open'), id);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    if (await page.evaluate(id => document.getElementById(id).classList.contains('open'), id)) problems.push('Échap ne ferme pas : #' + id);
  }
  // V73 — chaque bouton du panneau ouvre SA fenêtre, et cette fenêtre est bien visible à l'écran (pas cachée,
  // pas hors de l'écran, pas remplacée par une autre).
  const ROUTES = { accountBtn: 'friendsModal', cheatBtn: 'cheatModal', graphicsBtn: 'graphicsModal', enginesBtn: 'enginesModal', premiumBtn: 'premiumModal',
    libraryBtn: 'libraryModal', gameCenterBtn: 'gameCenterModal', controllerBtn: 'controllerModal', settingsBtn: 'settingsModal', diagnosticsBtn: 'diagnosticsModal',
    statsBtn: 'statsModal', aiBtn: 'aiModal', cloudBtn: 'cloudModal', compatBtn: 'compatModal', playableBtn: 'playableModal' };
  for (const [btn, modal] of Object.entries(ROUTES)) {
    await prepare();
    await page.click('#' + btn).catch(() => {}); await page.waitForTimeout(400);
    const r = await page.evaluate(([modal, sel]) => {
      const open = [...document.querySelectorAll(sel)].filter(m => m.classList.contains('open')).map(m => m.id);
      const m = document.getElementById(modal), rc = m?.getBoundingClientRect();
      const el = rc && document.elementFromPoint(rc.left + rc.width / 2, rc.top + Math.min(rc.height / 2, 150));
      return { open, onScreen: !!rc && rc.top >= 0 && rc.top < innerHeight && rc.height > 0, onTop: !!(m && el && m.contains(el)) };
    }, [modal, MODALS]);
    if (!r.open.includes(modal) || !r.onScreen || !r.onTop) problems.push(`#${btn} devrait ouvrir #${modal} : ouvre [${r.open.join(', ') || 'rien'}]${r.onScreen ? '' : ', hors de l’écran'}${r.onTop ? '' : ', cachée'}`);
  }
  // GRAPHICS sans Premium : la fenêtre s'ouvre, seuls les réglages avancés sont verrouillés.
  await prepare();
  await page.click('#graphicsBtn'); await page.waitForTimeout(300);
  const g = await page.evaluate(() => ({ scale: !document.getElementById('graphicsScale').disabled, contrast: document.getElementById('contrast').disabled, tags: document.querySelectorAll('#graphicsModal .g-tag').length }));
  await page.click('[data-gpreset="vivid"]'); await page.waitForTimeout(300);
  const prem = await page.evaluate(() => document.getElementById('premiumModal').classList.contains('open'));
  if (!g.scale || !g.contrast || g.tags !== 5 || !prem) problems.push('GRAPHICS gratuit / Premium mal réparti : ' + JSON.stringify({ ...g, prem }));
  await browser.close();

  console.log(`${inventory.length} boutons, ${Object.keys(ROUTES).length} destinations et ${modals.length} fenêtres vérifiés.`);
  for (const p of problems) { console.log('  ✖ ' + p); failed++; }
  console.log(failed ? `${failed} problème(s).` : '✔ Aucun problème.');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
