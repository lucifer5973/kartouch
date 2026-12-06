'use strict';
// V146 — télécommande Android TV et clavier : flèches = croix de la manette, Entrée = A, touche Retour gérée.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('clavier / télécommande', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch(); } catch (e) { return skip('clavier / télécommande', 'Chromium non installé'); }
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchSeason', 'off'); });
    await page.goto(PAGE); await page.waitForSelector('#simpleHome', { timeout: 15000 });
    await page.evaluate(async () => { for (let i = 0; i < 4; i++) await dbPut({ id: 'g' + i, name: 'Jeu' + i + '.gba', system: 'GAME BOY ADVANCE', ext: 'gba', size: 4, data: new Uint8Array(4).buffer, addedAt: i }); libraryGames = await dbAll(); renderHome(); document.activeElement?.blur(); });
    const cur = () => page.evaluate(() => { const c = KARTOUCH_PADNAV.current; return c ? (c.id || c.dataset.shPlay || c.textContent.trim().slice(0, 20)) : null; });
    await page.keyboard.press('ArrowDown');
    const first = await cur();
    await page.keyboard.press('ArrowRight');
    const second = await cur();
    ok(!!first && !!second && first !== second, 'télécommande / clavier : les flèches déplacent le cadre entre les jeux (V146)', `${first} → ${second}`);
    // Entrée sur le bouton Réglages ouvre la fenêtre ; Retour la ferme.
    await page.evaluate(() => { const b = document.getElementById('simpleSettingsBtn'); KARTOUCH_PADNAV.move('up'); b.classList.add('kt-pad-focus'); b.focus(); });
    await page.keyboard.press('Enter');
    const opened = await page.evaluate(() => document.getElementById('simpleSettings')?.classList.contains('open'));
    const handled = await page.evaluate(() => window.KARTOUCH_BACK());
    const closed = await page.evaluate(() => !document.getElementById('simpleSettings')?.classList.contains('open'));
    ok(opened && handled === true && closed, 'touche Retour : ferme la fenêtre ouverte (V146)', JSON.stringify({ opened, handled, closed }));
    ok(await page.evaluate(() => window.KARTOUCH_BACK()) === false, 'touche Retour : sur l’accueil sans fenêtre, l’appli peut passer en arrière-plan');
    // Taper dans un champ : les flèches restent au texte.
    const inField = await page.evaluate(() => { const i = document.createElement('input'); i.type = 'text'; document.getElementById('simpleHome').prepend(i); i.focus(); i.value = 'abc'; i.setSelectionRange(3, 3); return 'ok'; });
    if (inField === 'ok') {
      await page.keyboard.press('ArrowLeft');
      ok(await page.evaluate(() => document.activeElement.selectionStart) === 2, 'clavier : dans un champ de texte, les flèches déplacent le curseur du texte');
    } else skip('clavier : champ de texte', inField);
    ok(!errors.length, 'clavier / télécommande : aucune erreur JavaScript', errors.join(' | '));
  } finally { await browser.close(); }
};
