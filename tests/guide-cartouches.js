'use strict';
// V144 — guide « Copier mes cartouches » : accessible depuis l'accueil (et la bibliothèque vide),
// explique lecteur USB → fichier → Kartouch, sans aucun lien vers des jeux.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('guide cartouches', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch(); } catch (e) { return skip('guide cartouches', 'Chromium non installé'); }
  try {
    for (const lang of ['fr', 'en', 'de']) {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(l => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', l); }, lang);
      await page.goto(PAGE); await page.waitForSelector('[data-sh-dump]', { timeout: 15000 });
      const n = await page.$$eval('[data-sh-dump]', b => b.length);
      await page.click('[data-sh-dump]');
      const g = await page.evaluate(() => { const m = document.getElementById('dumpModal'); return { open: m?.classList.contains('open'), text: m?.textContent || '', links: [...(m?.querySelectorAll('a') || [])].length }; });
      if (lang === 'fr') {
        ok(n >= 1 && g.open && /lecteur de cartouches USB/.test(g.text) && /Ajouter un jeu/.test(g.text) && /tes propres jeux/.test(g.text), 'guide cartouches : bouton « Copier mes cartouches » → guide lecteur USB, copie, ajout à Kartouch (V144)', g.text.slice(0, 120));
        ok(g.links === 0 && !/télécharge[rz]? (des|un) jeux? sur/.test(g.text.replace('ne télécharge pas de jeux sur Internet', '')), 'guide cartouches : aucun lien, aucune source de jeux');
        ok(n === 1 && await page.$('.sh-empty [data-sh-dump]'), 'guide cartouches : proposé sur la bibliothèque vide (et à côté de « Mes jeux » ensuite)', String(n));
        const p2 = await page.context().newPage(); await p2.goto(PAGE); await p2.evaluate(async () => { await dbPut({ id: 'g1', name: 'Jeu.gba', system: 'GAME BOY ADVANCE', ext: 'gba', size: 4, data: new Uint8Array(4).buffer, addedAt: 1 }); libraryGames = await dbAll(); renderHome(); });
        ok(!!(await p2.$('.sh-gameshead [data-sh-dump]')), 'guide cartouches : bouton à côté de « Mes jeux » quand il y a des jeux'); await p2.close();
        await page.keyboard.press('Escape');
        ok(!(await page.evaluate(() => document.getElementById('dumpModal').classList.contains('open'))), 'guide cartouches : Échap le ferme');
      } else {
        ok(g.open && /USB cartridge reader/.test(g.text), `guide cartouches : texte anglais en ${lang}`, g.text.slice(0, 80));
      }
      ok(!errors.length, `guide cartouches : aucune erreur JavaScript (${lang})`, errors.join(' | '));
    }
  } finally { await browser.close(); }
};
