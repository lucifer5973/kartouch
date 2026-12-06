'use strict';
// V147 — jeux sur clé USB : sur les télés sans sélecteur de dossier (Fire TV…), Kartouch lit la clé directement.
const path = require('path');
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
module.exports = async (ok, skip) => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { return skip('clé USB', 'Playwright absent'); }
  let browser; try { browser = await chromium.launch(); } catch (e) { return skip('clé USB', 'Chromium non installé'); }
  try {
    const open = async (mode) => {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
      page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
      await page.addInitScript(mode => {
        localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); localStorage.setItem('kartouchLang', 'fr'); localStorage.setItem('kartouchSeason', 'off');
        const F = (p, size) => ({ uri: 'file:///storage/1A2B-3C4D/' + p, name: p.split('/').pop(), size, path: p });
        window.__calls = [];
        const plugin = {
          pickFolder: async () => { __calls.push('pickFolder'); return mode === 'saf' ? { treeUri: 'content://tree/x' } : { unsupported: true }; },
          scanFolder: async () => ({ files: [F('Jeux/Course.gba', 4000)] }),
          usbVolumes: async () => { __calls.push('usbVolumes'); return { volumes: mode === 'nokey' ? [] : [{ path: '/storage/1A2B-3C4D', name: 'Clé USB' }] }; },
          scanPath: async () => { __calls.push('scanPath'); if (mode === 'denied') { const e = new Error('Autorisation « Fichiers » refusée'); e.code = 'PERMISSION'; throw e; }
            return { files: [F('GBA/Aventure.gba', 8000), F('GBA/Aventure.sav', 100), F('PS1/Disque/Jeu.cue', 200), F('PS1/Disque/Jeu.bin', 9000000), F('Photos/vacances.jpg', 3000)] }; },
          addListener: () => ({ remove() {} }), getLaunchAuthUrl: async () => ({})
        };
        window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { JarvisLauncher: plugin } };
      }, mode);
      await page.goto(PAGE); await page.waitForSelector('#simpleHome', { timeout: 15000 });
      return page;
    };
    const p = await open('usb');
    ok(!!(await p.$('#shUsb')), 'clé USB : bouton « 💾 Clé USB ou dossier » sur l’accueil Android (V147)');
    await p.click('#shUsb');
    await p.waitForFunction(() => libraryGames.length >= 2, null, { timeout: 8000 }).catch(() => {});
    const r = await p.evaluate(() => ({ names: libraryGames.map(g => g.name).sort().join(','), uri: libraryGames.find(g => g.name === 'Aventure.gba')?.androidFile?.uri, sib: (libraryGames.find(g => g.name === 'Jeu.cue')?.siblings || []).map(s => s.name).join(','), calls: __calls.join(',') }));
    ok(r.names === 'Aventure.gba,Jeu.cue' && r.uri === 'file:///storage/1A2B-3C4D/GBA/Aventure.gba' && r.sib === 'Jeu.bin',
      'clé USB : sans sélecteur de dossier (Fire TV), la clé est lue directement : jeux ajoutés, .cue avec son .bin, photos ignorées', JSON.stringify(r));
    ok(/pickFolder,usbVolumes,scanPath/.test(r.calls), 'clé USB : on essaie d’abord le sélecteur Android, puis la clé', r.calls);
    ok(!p.errors.length, 'clé USB : aucune erreur JavaScript', p.errors.join(' | '));
    const s = await open('saf');
    await s.click('#shUsb'); await s.waitForFunction(() => libraryGames.length >= 1, null, { timeout: 8000 }).catch(() => {});
    ok(await s.evaluate(() => libraryGames.map(g => g.name).join() === 'Course.gba' && !__calls.includes('usbVolumes')), 'clé USB : avec un sélecteur de dossier (téléphone), il reste utilisé');
    const d = await open('denied');
    await d.click('#shUsb'); await d.waitForTimeout(400);
    ok(/autorisation « Fichiers »/.test(await d.evaluate(() => document.body.innerText)), 'clé USB : autorisation refusée → message qui explique où l’accorder');
    const n = await open('nokey');
    await n.click('#shUsb'); await n.waitForTimeout(400);
    ok(/Aucune clé USB trouvée/.test(await n.evaluate(() => document.body.innerText)), 'clé USB : pas de clé branchée → message clair');
    const pc = await (await browser.newContext()).newPage();
    await pc.addInitScript(() => { localStorage.setItem('jarvisSetupSeenV54', '1'); localStorage.setItem('kartouchSimple', '1'); });
    await pc.goto(PAGE); await pc.waitForSelector('#simpleHome', { timeout: 15000 });
    ok(!(await pc.$('#shUsb')), 'clé USB : bouton absent sur PC (on y glisse directement les fichiers)');
  } finally { await browser.close(); }
};
