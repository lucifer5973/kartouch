// V121 — Rapports d'erreur anonymes, seulement avec l'accord du joueur.
// À la première erreur, Kartouch demande une seule fois : « Envoyer un rapport anonyme ? ».
// Envoyé : version de Kartouch, PC / téléphone, console et émulateur en cours, dernier bouton touché,
// message d'erreur NETTOYÉ (noms de jeux, chemins, e-mails, adresses retirés). Jamais de compte, de nom ni de jeu.
// Réglable : ⚙ Réglages → « Envoyer les rapports d'erreur anonymes ».
(function(){
  const LS = 'kartouchErrReports';            // '1' oui, '0' non, absent = pas encore demandé
  const t = (k, v) => window.KT ? window.KT.t(k, v) : k;
  const consent = () => { try { return localStorage.getItem(LS); } catch (e) { return null; } };
  const setConsent = v => { try { localStorage.setItem(LS, v ? '1' : '0'); } catch (e) {} };
  const SESSION = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  const PLATFORM = (typeof IS_ANDROID !== 'undefined' && IS_ANDROID) ? 'android' : (window.JARVIS_BRIDGE_TOKEN || location.port === '17839') ? 'pc' : 'web';
  let lastAction = null, queue = [], sentKeys = new Set(), asked = false, sentCount = 0;

  // Dernier bouton touché (son identifiant technique, jamais un texte saisi).
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button,[data-ss],[data-sh-play],a'); if (!b) return;
    lastAction = (b.id || b.dataset.ss || (b.dataset.shPlay ? 'carte-jeu' : '') || b.className || b.tagName).toString().slice(0, 60);
  }, true);

  // Nom de jeu avec espaces (« Pokemon Rouge Feu.gba ») : les mots en majuscule qui précèdent partent aussi.
  const ROM_EXT = new Set('gba|gbc|gb|nes|fds|sfc|smc|n64|z64|v64|nds|3ds|cia|md|gen|smd|bin|cue|iso|chd|cso|pbp|img|ccd|mds|zip|7z|rar|gcm|rvz|wbfs|wad|elf|sav|srm|state|dsv|psv|ps2|gdi|cdi|a26|lnx|ngp|ws|wsc|pce|sms|gg|32x|j64|vb|col|rom|xci|nsp'.split('|'));
  const ROM = /(?<![\wÀ-ÿ])(?:[A-Z0-9][\wÀ-ÿ'’()\[\]!&,-]* ){0,6}[^\s/\\'"`<>|:]+\.([A-Za-z0-9]{1,4})\b/g;
  const romOut = (all, ext) => ROM_EXT.has(ext.toLowerCase()) ? '[jeu]' : all;
  function scrub(s){
    return String(s || '')
      .replace(/[A-Za-z]:\\[^'"<>|\n]*?\.[A-Za-z0-9]{1,5}\b/g, '[chemin]')
      .replace(/[A-Za-z]:\\[^\s'"<>|]*/g, '[chemin]')
      .replace(/(\/home|\/Users|\/storage|\/sdcard|\/data\/user)\/[^'"<>|\n]*?\.[A-Za-z0-9]{1,5}\b/g, '[chemin]')
      .replace(/(\/home|\/Users|\/storage|\/sdcard|\/data\/user)\/[^\s'"<>|]*/g, '[chemin]')
      .replace(/content:\/\/[^\s'"<>|]*/g, '[fichier]')
      .replace(/file:\/\/[^\s'"<>|]*/g, '[fichier]')
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
      .replace(/https?:\/\/[^\s'"<>|]*/g, u => { try { const x = new URL(u); return x.origin + x.pathname.replace(/[^/]+\.(json|zip|7z)$/i, '[fichier]'); } catch (e) { return '[lien]'; } })
      .replace(ROM, romOut)
      .replace(/[A-Za-z0-9+/=]{60,}/g, '[données]')
      .replace(/\s+/g, ' ').trim();
  }
  // Pile d'appels : seulement « fichier.js:ligne », assez pour retrouver le bug.
  const stackOf = e => e?.stack ? (String(e.stack).match(/[\w.-]+\.js:\d+(:\d+)?/g) || []).slice(0, 8).join(' ← ') : '';
  const gameConsole = () => { try { const g = (libraryGames || []).find(x => x.id === currentGameId); return g?.system || null; } catch (e) { return null; } };
  const coreNow = () => { try { return (typeof emulatorStarted !== 'undefined' && emulatorStarted) ? (window.EJS_core || null) : null; } catch (e) { return null; } };

  function report(area, err){
    const message = scrub(err?.message || err).slice(0, 500);
    if (!message || /ResizeObserver loop|Script error\.?$|NotAllowedError: play\(\)|AbortError/.test(message)) return;
    const key = area + '|' + message.slice(0, 120);
    if (sentKeys.has(key)) return; sentKeys.add(key);
    queue.push({ p_session: SESSION, p_version: String((typeof APP_CONFIG !== 'undefined' ? APP_CONFIG.version : '') || ''), p_platform: PLATFORM, p_area: String(area).slice(0, 40), p_message: message,
      p_stack: stackOf(err) || null, p_console: gameConsole(), p_core: coreNow(), p_last_action: lastAction, p_ui: (document.body.classList.contains('simple-ui') ? 'simple' : 'avancé') + ' ' + (window.KT?.lang || '') });
    if (queue.length > 30) queue.shift();
    const c = consent();
    if (c === '1') flush(); else if (c === null) ask();
  }

  async function flush(){
    if (consent() !== '1' || !queue.length) return;
    const C = typeof APP_CONFIG !== 'undefined' ? APP_CONFIG : {}; let url = C.supabaseUrl || '', key = C.supabaseAnonKey;
    try { url = localStorage.getItem('retrovaSupabaseUrl') || url; key = localStorage.getItem('retrovaSupabaseKey') || key; } catch (e) {}
    url = url.replace(/\/+$/, '');
    if (!url || !key || sentCount >= 20) { queue = []; return; }
    const batch = queue.splice(0, 5);
    for (const r of batch) {
      try {
        await fetch(url + '/rest/v1/rpc/report_error', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(r), keepalive: true });
        sentCount++;
      } catch (e) { /* hors ligne : tant pis, rien n'est gardé */ }
    }
    if (queue.length) setTimeout(flush, 3000);
  }

  // Question posée dans sa propre bulle (jamais à la place d'un message de Kartouch), une seule fois.
  function ask(){
    if (asked || !document.body) return; asked = true;
    const box = document.createElement('div'); box.id = 'errAsk';
    box.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:9350;max-width:min(420px,92vw);padding:14px 16px;border-radius:14px;background:rgba(10,14,40,.96);border:1px solid rgba(255,200,90,.6);color:#e8f0ff;font:600 13px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)';
    const btn = 'margin:10px 8px 0 0;padding:8px 12px;border-radius:10px;border:1px solid rgba(140,160,255,.5);background:rgba(25,32,75,.9);color:#fff;font:700 13px system-ui,sans-serif;cursor:pointer';
    box.innerHTML = `🛠 ${t('err_ask')}<br><button type="button" id="errYes" style="${btn}">${t('err_yes')}</button><button type="button" id="errNo" style="${btn}">${t('err_no')}</button>`;
    document.body.appendChild(box);
    const done = (yes) => { setConsent(yes); if (yes) flush(); else queue = []; box.innerHTML = yes ? t('err_thanks') : t('err_never'); setTimeout(() => box.remove(), 4000); };
    box.querySelector('#errYes').onclick = () => done(true);
    box.querySelector('#errNo').onclick = () => done(false);
  }

  window.addEventListener('error', e => report('erreur', e.error || e.message));
  window.addEventListener('unhandledrejection', e => report('promesse', e.reason));
  // Les erreurs que Kartouch affiche déjà au joueur (journal de diagnostic, niveau « err »).
  // (branché une fois toutes les pages de Kartouch chargées)
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof logDiag !== 'function') return;
    const orig = logDiag;
    window.logDiag = logDiag = function(type, text, level){ const r = orig.apply(this, arguments); if (level === 'err') report(String(type || 'diag'), { message: String(text || '') }); return r; };
  });

  function settingsRow(){
    return `<label style="display:flex;gap:10px;align-items:center;padding:8px 0;cursor:pointer"><input type="checkbox" id="ssErrReports" ${consent() === '1' ? 'checked' : ''} style="width:20px;height:20px"> ${t('err_setting')}</label>`;
  }
  function bindSettings(){ const c = document.getElementById('ssErrReports'); if (c) c.onchange = e => { setConsent(e.target.checked); if (!e.target.checked) queue = []; }; }

  window.KARTOUCH_ERRORS = { report, scrub, flush, settingsRow, bindSettings, consent, setConsent, get queue(){ return queue; }, SESSION };
})();
