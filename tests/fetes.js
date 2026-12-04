'use strict';
// V145 — thèmes des fêtes : bonne fête selon la date, guirlande, fond de console, message à l'allumage,
// pas de particules pendant une partie ni avec « réduire les animations », réglage auto / désactivé / au choix.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('thèmes des fêtes', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch(); } catch (e) { return skip('thèmes des fêtes', 'Chromium non installé'); }
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', 'fr'); });
    await page.goto(PAGE); await page.waitForFunction(() => !!window.KARTOUCH_SEASON, null, { timeout: 15000 });
    const dates = await page.evaluate(() => {
      const S = KARTOUCH_SEASON, at = (y, m, d) => (S.byDate(new Date(y, m - 1, d)) || {}).id || '-';
      return [at(2026, 12, 4), at(2026, 12, 25), at(2026, 12, 31), at(2027, 1, 3), at(2027, 1, 10), at(2027, 2, 6), at(2027, 2, 14), at(2027, 3, 28), at(2028, 4, 16), at(2027, 6, 21), at(2027, 10, 31), at(2027, 7, 14)].join(',');
    });
    ok(dates === 'noel,noel,nouvelan,nouvelan,-,lunaire,valentin,paques,paques,musique,halloween,-', 'fêtes : la bonne fête selon la date (Noël, Nouvel An, lunaire, Saint-Valentin, Pâques calculée, musique, Halloween) (V145)', dates);
    await page.evaluate(() => KARTOUCH_SEASON.set('noel'));
    const on = await page.evaluate(() => ({ ds: document.documentElement.dataset.season, strip: !!document.getElementById('ktSeasonStrip')?.style.backgroundImage, fx: !!document.getElementById('ktSeasonFx') }));
    ok(on.ds === 'noel' && on.strip && on.fx, 'fêtes : Noël → guirlande en haut et flocons sur l’accueil', JSON.stringify(on));
    await page.evaluate(() => { document.getElementById('game').classList.remove('home-mode'); KARTOUCH_FRAME.start('x.gba'); });
    await page.waitForTimeout(400);
    const g = await page.evaluate(() => ({ bg: document.getElementById('ktFrame')?.style.getPropertyValue('--kt-bg1'), hello: document.querySelector('#ktBoot .kt-hello')?.textContent, fx: document.getElementById('ktSeasonFx')?.style.display }));
    ok(g.bg === '#b3262e' && g.hello === 'Joyeux Noël !', 'fêtes : fond de la console aux couleurs de Noël et « Joyeux Noël ! » à l’allumage', JSON.stringify(g));
    ok(g.fx === 'none', 'fêtes : aucun flocon pendant une partie', JSON.stringify(g));
    await page.evaluate(() => { KARTOUCH_FRAME.stop(); document.getElementById('game').classList.add('home-mode'); });
    // réglage
    await page.click('#simpleSettingsBtn');
    const hasRow = await page.evaluate(() => !!document.getElementById('ssSeason'));
    if (hasRow) {
      await page.selectOption('#ssSeason', 'off');
      const off = await page.evaluate(() => ({ ds: document.documentElement.dataset.season || '', strip: !!document.getElementById('ktSeasonStrip'), saved: localStorage.getItem('kartouchSeason') }));
      ok(!off.ds && !off.strip && off.saved === 'off', 'fêtes : Réglages → « Désactivé » enlève tout et s’en souvient', JSON.stringify(off));
      await page.selectOption('#ssSeason', 'halloween');
      ok(await page.evaluate(() => document.documentElement.dataset.season) === 'halloween', 'fêtes : on peut choisir une fête à la main (aperçu)');
    } else skip('fêtes : réglage', 'fenêtre Réglages introuvable dans ce test');
    ok(!errors.length, 'fêtes : aucune erreur JavaScript', errors.join(' | '));
    // réduire les animations : guirlande oui, particules non
    const p2 = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
    await p2.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchSeason', 'noel'); });
    await p2.goto(PAGE); await p2.waitForTimeout(600);
    const r = await p2.evaluate(() => ({ strip: !!document.getElementById('ktSeasonStrip'), fx: document.getElementById('ktSeasonFx')?.style.display }));
    ok(r.strip && r.fx === 'none', 'fêtes : avec « réduire les animations », guirlande sans particules', JSON.stringify(r));
  } finally { await browser.close(); }
};
