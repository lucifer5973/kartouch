'use strict';
// V140 — en plein écran, les fenêtres (triche, graphismes, menu manette) doivent rester visibles,
// puis revenir à leur place en sortant du plein écran.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');

module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('fenêtres en plein écran', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch(); } catch (e) { return skip('fenêtres en plein écran', 'Chromium non installé'); }
  try {
    const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchErrReports', '0'); localStorage.setItem('kartouchLang', 'fr'); });
    await page.goto(PAGE); await page.waitForSelector('#simpleGameBar', { state: 'attached', timeout: 15000 });
    await page.evaluate(() => { document.getElementById('game').classList.remove('home-mode'); });
    await page.click('#simpleGameBar [data-k="fullscreen"]');
    await page.waitForFunction(() => document.fullscreenElement && document.fullscreenElement.id === 'game', null, { timeout: 5000 });
    await page.waitForTimeout(150);
    const seen = async id => page.evaluate(id => {
      const el = document.getElementById(id), fs = document.fullscreenElement; if (!el) return 'absent';
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { inFs: !!fs && fs.contains(el), visible: r.width > 0 && r.height > 0 && !!hit && el.contains(hit) };
    }, id);
    await page.click('#simpleGameBar [data-k="cheats"]');
    const c = await seen('cheatModal');
    ok(c.inFs && c.visible, 'plein écran : la fenêtre des codes de triche s’affiche (V140)', JSON.stringify(c));
    await page.evaluate(() => document.getElementById('cheatModal').classList.remove('open'));
    await page.click('#simpleGameBar [data-k="graphics"]');
    const g = await seen('graphicsModal');
    ok(g.inFs && g.visible, 'plein écran : la fenêtre des graphismes s’affiche aussi', JSON.stringify(g));
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 });
    await page.waitForFunction(() => document.getElementById('cheatModal').parentElement === document.body, null, { timeout: 3000 }).catch(() => {});
    const back = await page.evaluate(() => ['cheatModal', 'graphicsModal'].every(id => document.getElementById(id).parentElement === document.body) && !document.querySelector('#game #cheatModal')); console.log(await page.evaluate(() => ['cheatModal', 'graphicsModal'].map(id => document.getElementById(id).parentElement.id || document.getElementById(id).parentElement.tagName)));
    ok(back && !errors.length, 'plein écran : en sortant, les fenêtres reviennent à leur place', errors.join(' | '));
  } finally { await browser.close(); }
};
