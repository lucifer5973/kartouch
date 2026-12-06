// V114 — Accueil simple, façon console : « Continuer », tes jeux en grandes cartes par console, « + Ajouter un jeu »,
// un menu ⚙ Réglages, et pendant la partie une petite barre (Quitter, Plein écran, Triche, Graphismes).
// L'ancienne interface reste disponible : ⚙ Réglages → Mode avancé.
(function(){
  const KEY = 'kartouchSimple';
  const t = (k, v) => window.KT ? window.KT.t(k, v) : k;
  const $ = id => document.getElementById(id);
  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  let filter = 'all';

  function isSimple(){ try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }
  function setSimple(on){ try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} apply(); }

  function css(){
    if ($('simpleCss')) return;
    const st = document.createElement('style'); st.id = 'simpleCss';
    st.textContent = `
body.simple-ui main{display:block !important;padding:14px 18px !important}
body.simple-ui main>#game{width:100% !important;height:100% !important;min-height:calc(100vh - 100px);min-height:calc(100dvh - 100px);position:relative}

body.simple-ui main>:not(#game){display:none !important}
body.simple-ui #game.home-mode>:not(#simpleHome):not(#screen){display:none !important}
body.simple-ui #status,body.simple-ui #accountBadge{display:none}
body:not(.simple-ui) #simpleHome,body:not(.simple-ui) #simpleGameBar{display:none !important}
body:not(.simple-ui) #simpleSettingsBtn{background:linear-gradient(90deg,#3be8ff,#b46bff) !important;color:#0b0f24 !important;border:0 !important;font-weight:800 !important;box-shadow:0 0 18px rgba(59,232,255,.45)}
body:not(.simple-ui) #simpleBackPanel{display:block}
#accountBadge{display:none !important}
body:not(.simple-ui) #simpleBackPanel+div{display:none}
#simpleBackPanel{display:none;width:100%;margin:0 0 6px;padding:6px 10px;line-height:1.2;min-height:0 !important;border-radius:12px !important;border:0 !important;background:linear-gradient(90deg,#3be8ff,#b46bff) !important;color:#0b0f24 !important;font:800 13px system-ui,sans-serif;letter-spacing:.5px;cursor:pointer;box-shadow:0 0 16px rgba(59,232,255,.35)}
.friends-auth label{display:grid !important;justify-content:stretch !important;justify-items:stretch !important;align-items:start !important;border:0 !important;background:none !important;padding:0 !important;min-height:0 !important;text-align:left}
.friends-auth label input{width:100% !important;box-sizing:border-box}
body.simple-ui #game:not(.home-mode) #simpleHome{display:none}
body.simple-ui #game.home-mode #simpleGameBar{display:none}
#simpleHome{position:absolute;inset:0;z-index:20;padding:26px 30px 40px;overflow:auto;box-sizing:border-box;color:#e8f0ff;font-family:system-ui,'Segoe UI',sans-serif;background:radial-gradient(circle at 15% 0,rgba(59,232,255,.10),transparent 45%),radial-gradient(circle at 90% 100%,rgba(180,107,255,.12),transparent 50%),#080c1f}
#simpleHome h2{font-size:22px;margin:26px 0 12px;letter-spacing:.5px;color:#fff}
.sh-top{display:flex;gap:14px;align-items:stretch;flex-wrap:wrap}
.sh-add{flex:0 0 220px;min-height:150px;border-radius:22px;border:2px dashed rgba(120,150,255,.7);background:rgba(30,40,90,.35);color:#fff;font:800 20px system-ui,sans-serif;cursor:pointer}
.sh-add:hover,.sh-add:focus{background:rgba(60,80,170,.45);outline:none}
.sh-continue{flex:1 1 420px;display:flex;gap:18px;align-items:center;border-radius:22px;padding:16px;background:linear-gradient(120deg,rgba(59,232,255,.16),rgba(180,107,255,.18));border:1px solid rgba(140,160,255,.45)}
.sh-continue .sh-cover{width:200px;height:134px;flex:0 0 auto}
.sh-continue h3{margin:0 0 4px;font-size:22px;color:#fff}
.sh-continue p{margin:0 0 10px;opacity:.85}
.sh-far{display:inline-block;margin:0 0 8px;padding:4px 10px;border-radius:999px;background:rgba(59,232,255,.14);border:1px solid rgba(59,232,255,.45);font:700 13px system-ui,sans-serif;color:#bff6ff}
.sh-continue textarea{width:100%;min-height:42px;border-radius:10px;border:1px solid rgba(140,160,255,.4);background:rgba(5,10,30,.6);color:#e8f0ff;padding:8px;font:14px system-ui,sans-serif;resize:vertical;box-sizing:border-box}
.sh-play{margin-top:10px;padding:12px 26px;border-radius:999px;border:0;background:linear-gradient(90deg,#3be8ff,#b46bff);color:#0b0f24;font:800 17px system-ui,sans-serif;cursor:pointer}
.sh-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.sh-chips button{padding:8px 14px;border-radius:999px;border:1px solid rgba(140,160,255,.45);background:rgba(15,20,50,.6);color:#dfe7ff;font:700 13px system-ui,sans-serif;cursor:pointer}
.sh-chips button.on{background:#e8f0ff;color:#0b0f24}
.sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px}
.sh-card{display:flex !important;flex-direction:column !important;align-items:stretch !important;justify-content:flex-start !important;min-height:0 !important;height:auto !important;border-radius:18px;overflow:hidden;background:rgba(12,18,45,.85);border:1px solid rgba(120,140,230,.35);cursor:pointer;text-align:left;padding:0;color:inherit;font:inherit;transition:transform .12s}
.sh-card:hover,.sh-card:focus{transform:translateY(-3px);border-color:#8fa4ff;outline:none}
.sh-card .sh-cover{width:100%;aspect-ratio:4/3}
.sh-card b{display:block;padding:10px 12px 2px;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
.sh-card small{display:block;padding:0 12px 12px;opacity:.7}
.sh-cover{border-radius:14px;background:#141a3a center/cover no-repeat;display:flex;align-items:center;justify-content:center;font:900 30px system-ui,sans-serif;color:var(--sys,#3be8ff)}
.sh-card .sh-cover{border-radius:0}
.sh-empty{padding:30px;border-radius:22px;background:rgba(15,20,50,.6);border:1px solid rgba(140,160,255,.35);max-width:560px}
#simpleGameBar{position:absolute;right:10px;top:10px;z-index:30;display:flex;gap:6px}
#simpleGameBar button{padding:6px 12px;border-radius:999px;border:1px solid rgba(120,150,255,.7);background:rgba(10,14,40,.78);color:#e8f0ff;font:700 13px system-ui,sans-serif;cursor:pointer;opacity:.85}
#simpleSettings{position:fixed;inset:0;z-index:9000;background:rgba(3,6,20,.72);display:none;align-items:center;justify-content:center}
#simpleSettings.open{display:flex}
#simpleSettings .box{width:min(560px,92vw);max-height:90vh;overflow:auto;background:#0d1230;border:1px solid rgba(140,160,255,.5);border-radius:22px;padding:22px;color:#e8f0ff;font-family:system-ui,sans-serif}
#simpleSettings .box h3{margin:0 0 14px;font-size:20px}
#simpleSettings .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#simpleSettings .grid button,#simpleSettings select{padding:14px;border-radius:14px;border:1px solid rgba(140,160,255,.45);background:rgba(25,32,75,.8);color:#fff;font:700 15px system-ui,sans-serif;cursor:pointer;text-align:left}
#simpleSettings .row{display:flex;align-items:center;gap:10px;margin:0 0 14px}
#simpleSettings small{display:block;opacity:.7;margin-top:12px}
#simpleMsgDock{position:fixed;left:50%;bottom:18px;transform:translate(-50%,20px);z-index:9300;max-width:min(640px,94vw);padding:14px 44px 14px 18px;border-radius:16px;background:rgba(10,14,40,.96);border:1px solid rgba(120,150,255,.6);color:#e8f0ff;font:600 14px/1.45 system-ui,'Segoe UI',sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s}
#simpleMsgDock.show{opacity:1;pointer-events:auto;transform:translate(-50%,0)}
#simpleMsgDock[data-kind="err"]{border-color:rgba(255,110,130,.8)}
#simpleMsgDock[data-kind="ok"]{border-color:rgba(80,230,170,.7)}
#simpleMsgDock #msg{display:block}
#simpleMsgDock button:not(.smd-x){display:inline-block !important;width:auto !important;margin:8px 6px 0 0;padding:8px 12px;border-radius:10px;border:1px solid rgba(140,160,255,.5);background:rgba(25,32,75,.9);color:#fff;font:700 13px system-ui,sans-serif;cursor:pointer}
#simpleMsgDock .smd-x{position:absolute;top:8px;right:8px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:#fff;cursor:pointer}
@media (max-width:640px){
  body.simple-ui main{padding:8px !important}
  body.simple-ui header{padding:8px 10px !important;gap:8px}
  body.simple-ui .brand-tag{display:none}
  body.simple-ui .brand-name{font-size:17px;letter-spacing:.2em}
  body.simple-ui .brand-mark{width:28px;height:28px}
  body.simple-ui .account-area{gap:6px;flex-wrap:nowrap}
  body.simple-ui .account-area button{padding:6px 8px !important;font-size:11px !important;min-width:0}
  #simpleHome{padding:12px 10px 30px}
  .sh-top{gap:10px}
  .sh-add{flex:1 1 100%;min-height:58px;font-size:17px}
  .sh-continue{flex-direction:column;align-items:stretch;padding:12px}
  .sh-continue .sh-cover{width:100%;height:120px}
  .sh-continue textarea{display:none}
  .sh-play{width:100%}
  .sh-grid{grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
  #simpleHome h2{margin:18px 0 10px}
  .graphics-grid{grid-template-columns:1fr !important}
  .feature-head,.graphics-title,.premium-title{flex-wrap:wrap}
  .feature-box,.graphics-box{padding:12px !important;width:96vw !important}
}
`;
    document.head.appendChild(st);
  }

  function cover(g){
    const st = typeof sysStyle === 'function' ? sysStyle(g.system) : { c: '#3be8ff', m: '' };
    if (g.cover) return `<div class="sh-cover" style="background-image:url('${String(g.cover).replace(/'/g, '%27')}')"></div>`;
    return `<div class="sh-cover" style="--sys:${st.c};background:radial-gradient(circle at 30% 20%,${st.c}33,#141a3a 70%)">${esc(st.m || '🎮')}</div>`;
  }
  function games(){ return Array.isArray(window.libraryGames) ? window.libraryGames : (typeof libraryGames !== 'undefined' ? libraryGames : []); }
  function short(sys){ const st = typeof sysStyle === 'function' ? sysStyle(sys) : null; return (st && st.m) || sys || '?'; }
  // « 14 h 05 » / « 25 min » : lisible dans toutes les langues.
  function fmtTime(sec){ sec = Math.max(0, Math.round(Number(sec) || 0)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h ? `${h} h ${String(m).padStart(2, '0')}` : `${Math.max(m, sec ? 1 : 0)} min`; }

  function render(){
    const host = $('simpleHome'); if (!host) return;
    const list = games();
    // V119 — « Continuer » : la partie la plus récente, sur cet appareil OU sur tes autres appareils (compte Kartouch).
    const L = window.KARTOUCH_CLOUD ? KARTOUCH_CLOUD.latest(list) : { game: [...list].filter(g => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed)[0], remote: null };
    const recent = L.game, far = L.remote;
    const ago = at => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 60 ? t('ago_min', { n: Math.max(1, m) }) : m < 1440 ? t('ago_h', { n: Math.round(m / 60) }) : new Date(at).toLocaleDateString(window.KT ? KT.locale() : 'fr-FR'); };
    const farLine = far ? `<div class="sh-far">${far.device === 'android' ? '📱' : '💻'} ${esc(t('cloud_from', { where: far.device_name || '', ago: ago(Date.parse(far.played_at)) }))}</div>` : '';
    const systems = [...new Set(list.map(g => short(g.system)))].sort();
    const shown = list.filter(g => filter === 'all' || (filter === 'fav' ? g.favorite : short(g.system) === filter))
      .sort((a, b) => (b.favorite - a.favorite) || ((b.lastPlayed || b.addedAt || 0) - (a.lastPlayed || a.addedAt || 0)));
    let note = ''; try { note = recent ? (localStorage.getItem('kartouchNote:' + recent.id) || '') : ''; } catch (e) {}
    const missing = far && !recent ? `<div class="sh-continue"><div class="sh-cover" style="--sys:#3be8ff">${far.device === 'android' ? '📱' : '💻'}</div><div style="flex:1;min-width:0">
        <div style="font-size:12px;letter-spacing:2px;opacity:.75;text-transform:uppercase">${esc(t('continue'))}</div>
        <h3>${esc(far.title)}</h3>${farLine}<p>${esc(t('cloud_missing'))}</p>
        <button class="sh-play" id="shContinueAdd">${esc(t('add_game'))}</button></div></div>` : '';
    const cont = missing || (recent ? `<div class="sh-continue">${cover(recent)}<div style="flex:1;min-width:0">
        <div style="font-size:12px;letter-spacing:2px;opacity:.75;text-transform:uppercase">${esc(t('continue'))}</div>
        <h3>${esc(far ? far.title : recent.name.replace(/\.[^.]+$/, ''))}</h3>
        <p>${esc(recent.system)}${recent.lastPlayed && !far ? ' · ' + esc(t('last_played', { date: new Date(recent.lastPlayed).toLocaleDateString(window.KT ? KT.locale() : 'fr-FR') })) : ''}${recent.totalTime ? ' · ' + esc(t('play_time', { time: fmtTime(recent.totalTime) })) : ''}</p>
        <textarea id="shNote" placeholder="${esc(t('note_ph'))}">${esc(note)}</textarea>
        <button class="sh-play" id="shContinue" data-sh-resume="${esc(recent.id)}">${esc(t('continue_btn'))}</button><small style="margin-left:10px;opacity:.75">${esc(far || recent.resumeAt || recent.native ? t('resume_point') : '')}</small>${farLine}</div></div>` : '');
    const chips = list.length ? `<div class="sh-chips"><button data-sh-filter="all" class="${filter === 'all' ? 'on' : ''}">${esc(t('all'))}</button>`
      + (list.some(g => g.favorite) ? `<button data-sh-filter="fav" class="${filter === 'fav' ? 'on' : ''}">${esc(t('favorites'))}</button>` : '')
      + systems.map(s => `<button data-sh-filter="${esc(s)}" class="${filter === s ? 'on' : ''}">${esc(s)}</button>`).join('') + '</div>' : '';
    const grid = list.length ? `<div class="sh-grid">${shown.map(g => `<button class="sh-card" data-sh-play="${esc(g.id)}" title="${esc(g.name)}">${cover(g)}<b>${g.favorite ? '★ ' : ''}${esc(g.name.replace(/\.[^.]+$/, ''))}</b><small>${esc(short(g.system))} · ${g.lastPlayed ? esc(t('play_time', { time: fmtTime(g.totalTime) })) : esc(t('never_played'))}</small></button>`).join('')}</div>`
      : `<div class="sh-empty"><h3 style="margin-top:0">${esc(t('empty_title'))}</h3><p>${esc(t('empty_text'))}</p><button type="button" class="sh-dump" data-sh-dump>${esc(t('dump_btn'))}</button></div>`;
    host.innerHTML = `<div class="sh-top"><button class="sh-add" id="shAdd">${esc(t('add_game'))}</button>${(typeof IS_ANDROID !== 'undefined' && IS_ANDROID) ? `<button type="button" class="sh-add sh-usb" id="shUsb">${esc(t('usb_btn'))}</button>` : ''}${cont}</div><div class="sh-gameshead"><h2>${esc(t('my_games'))}</h2>${list.length ? `<button type="button" class="sh-dump" data-sh-dump>${esc(t('dump_btn'))}</button>` : ''}</div>${chips}${grid}`;
    $('shAdd').onclick = () => $('rom')?.click();
    if ($('shUsb')) $('shUsb').onclick = () => window.KARTOUCH_IMPORT?.addFolder();
    host.querySelectorAll('[data-sh-dump]').forEach(b => b.onclick = () => window.KARTOUCH_DUMP?.open());
    host.querySelectorAll('[data-sh-play]').forEach(b => b.onclick = () => play(b.dataset.shPlay));
    const c = $('shContinue'); if (c) c.onclick = () => resume(c.dataset.shResume);
    const ca = $('shContinueAdd'); if (ca) ca.onclick = () => $('rom')?.click();
    host.querySelectorAll('[data-sh-filter]').forEach(b => b.onclick = () => { filter = b.dataset.shFilter; render(); });
    const n = $('shNote'); if (n && recent) n.oninput = () => { try { localStorage.setItem('kartouchNote:' + recent.id, n.value); } catch (e) {} };
  }

  // V118 — « Continuer » : relance la dernière partie au point exact où le joueur l'a quittée.
  async function resume(id){
    try { const g = await dbGet(id); if (!g) return; if (typeof playLibraryGame === 'function') await playLibraryGame(g, true); else await play(id); }
    catch (e) { console.warn('Kartouch resume', e); }
  }
  async function toggleFav(id){
    const g = await dbGet(id); if (!g) return; g.favorite = !g.favorite; await dbPut(g);
    libraryGames = await dbAll(); try { renderHome(); } catch (e) { render(); }
  }
  async function play(id){
    try {
      const g = await dbGet(id); if (!g) return;
      if (g.androidFile) { currentGameId = g.id; const mf = makeAndroidFile(g.androidFile); await startRom(mf, [mf, ...(g.siblings || []).map(makeAndroidFile)]); return; }
      if (g.native) { currentGameId = g.id; await launchStoredGame(g); return; }
      const f = await gameFile(g);
      if (f) { currentGameId = g.id; setHomeMode(false); await startRom(f); }
    } catch (e) { console.warn('Kartouch play', e); }
  }

  function gameBar(){
    const game = $('game'); if (!game || $('simpleGameBar')) return;
    const bar = document.createElement('div'); bar.id = 'simpleGameBar';
    const mk = (key, target) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = key; b.onclick = () => $(target)?.click(); bar.appendChild(b); };
    mk('fullscreen', 'fs'); mk('cheats', 'cheatBtn'); mk('graphics', 'graphicsBtn'); mk('quit', 'stopGame');
    const fb = document.createElement('button'); fb.type = 'button'; fb.dataset.k = 'frame'; fb.onclick = () => window.KARTOUCH_FRAME?.toggle(); bar.insertBefore(fb, bar.firstChild); const cb = document.createElement('button'); cb.type = 'button'; cb.dataset.k = 'frame_color'; cb.onclick = () => { const n = window.KARTOUCH_FRAME?.cycleColor(); if (n && window.setMessage) setMessage('🎨 Coloris : ' + n, 'ok'); }; bar.insertBefore(cb, fb.nextSibling);
    game.appendChild(bar);
  }

  function settings(){
    if ($('simpleSettings')) return;
    const m = document.createElement('div'); m.id = 'simpleSettings';
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
    document.body.appendChild(m);
    const area = document.querySelector('.account-area');
    if (area && !$('simpleSettingsBtn')) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'simpleSettingsBtn'; b.className = 'account-btn';
      b.onclick = openSettings; area.insertBefore(b, area.firstChild);
    }
  }
  function openSettings(){
    const m = $('simpleSettings'); if (!m) return;
    const L = window.KT ? KT.LANGS : { fr: 'Français' };
    const item = (key, target) => `<button type="button" data-ss="${target}">${esc(t(key))}</button>`;
    m.innerHTML = `<div class="box"><div style="display:flex;justify-content:space-between;align-items:center"><h3>${esc(t('settings'))}</h3><button type="button" id="ssClose" style="background:none;border:0;color:#fff;font:700 15px system-ui;cursor:pointer">${esc(t('close'))}</button></div>
      <div class="row"><label for="ssLang" style="font-weight:700">${esc(t('language'))}</label><select id="ssLang">${Object.entries(L).map(([k, v]) => `<option value="${k}" ${window.KT && KT.lang === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="grid">${item('controller', 'controllerBtn')}${item('graphics', 'graphicsBtn')}${item('account_friends', 'friendsBtn')}${item('library', 'libraryBtn')}${item('setup', 'homeSetup')}</div>
      <div id="ssCloud">${window.KARTOUCH_CLOUD ? KARTOUCH_CLOUD.settingsRow() : ''}${window.KARTOUCH_ERRORS ? KARTOUCH_ERRORS.settingsRow() : ''}</div>
      ${window.KARTOUCH_SEASON ? KARTOUCH_SEASON.settingsRow() : ''}
      <div id="ssConsole"></div>
      <small><a href="confidentialite.html" target="_blank" rel="noopener" style="color:#8fe9ff">${t('privacy')}</a> · <a href="#" id="ssLicences" style="color:#8fe9ff">${t('licences')}</a></small>
      <div class="grid" style="margin-top:10px;grid-template-columns:1fr"><button type="button" id="ssAdvanced">${esc(t(isSimple() ? 'advanced' : 'simple'))}</button></div>
      <small>${esc(t('advanced_note'))}</small></div>`;
    m.classList.add('open');
    $('ssClose').onclick = () => m.classList.remove('open');
    $('ssLang').onchange = e => window.KT?.setLang(e.target.value);
    m.querySelectorAll('[data-ss]').forEach(b => b.onclick = () => { m.classList.remove('open'); $(b.dataset.ss)?.click(); });
    $('ssAdvanced').onclick = () => { m.classList.remove('open'); setSimple(!isSimple()); };
    consoleSection(); window.KARTOUCH_SEASON?.bindSettings(); window.KARTOUCH_CLOUD?.bindSettings(); const li = $('ssLicences'); if (li) li.onclick = e => { e.preventDefault(); m.classList.remove('open'); openFeature('licencesModal'); }; window.KARTOUCH_ERRORS?.bindSettings();
  }

  // V118 — mode console (PC) : démarrage avec Windows, plein écran, raccourci, mises à jour automatiques.
  const autoUpdate = () => { try { return localStorage.getItem('kartouchAutoUpdate') !== '0'; } catch (e) { return true; } };
  async function consoleSection(){
    const box = $('ssConsole'); if (!box) return;
    const pc = !(typeof IS_ANDROID !== 'undefined' && IS_ANDROID) && window.JARVIS_BRIDGE_TOKEN && typeof bridgeGet === 'function';
    const row = (id, key, on) => `<label style="display:flex;gap:10px;align-items:center;padding:8px 0;cursor:pointer"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="width:20px;height:20px"> ${esc(t(key))}</label>`;
    let st = null; if (pc) { try { st = await bridgeGet('/pc-console'); } catch (e) {} }
    box.innerHTML = `<h3 style="margin:18px 0 6px;font-size:16px">${esc(t('console_title'))}</h3>`
      + (st ? row('ssStartup', 'console_startup', st.startup) + row('ssFull', 'console_full', st.fullscreen) + row('ssDesk', 'console_desk', st.desktop) : '')
      + (pc ? row('ssAutoUp', 'auto_update', autoUpdate()) : '');
    if (!pc) { box.innerHTML = ''; return; }
    const send = async () => { try { await bridgePost('/pc-console', { startup: $('ssStartup')?.checked, fullscreen: $('ssFull')?.checked, desktop: $('ssDesk')?.checked }); } catch (e) { console.warn('pc-console', e); } };
    for (const id of ['ssStartup', 'ssFull', 'ssDesk']) if ($(id)) $(id).onchange = send;
    if ($('ssAutoUp')) $('ssAutoUp').onchange = e => { try { localStorage.setItem('kartouchAutoUpdate', e.target.checked ? '1' : '0'); } catch (x) {} };
  }

  function labels(){
    const b = $('simpleSettingsBtn'); if (b) b.textContent = isSimple() ? t('settings') : t('simple');
    const bb = $('simpleBackPanel'); if (bb) bb.textContent = t('simple');
    const tag = document.querySelector('.brand-tag'); if (tag) tag.textContent = t('tagline');
    const acc = $('accountBtn'); if (acc && /^👤 (COMPTE|Compte|Account|Cuenta|Konto|Conta)$/.test(acc.textContent.trim())) acc.textContent = t('account');
    document.querySelectorAll('#simpleGameBar [data-k]').forEach(x => { x.textContent = t(x.dataset.k).replace(/^[^\p{L}\p{N}]+/u, ''); x.title = x.textContent; });
  }

  // V121 — dans la nouvelle interface, la zone de messages (« Partie reprise », erreurs, choix à faire…) était
  // cachée avec le panneau de gauche : plus aucun message ne s'affichait. Elle devient une bulle en bas de l'écran.
  let msgHome = null, msgTimer = null;
  function dockMessages(){
    const m = $('msg'); if (!m) return;
    if (!msgHome) { msgHome = document.createComment('msg'); m.before(msgHome); }
    let dock = $('simpleMsgDock');
    if (!dock) {
      dock = document.createElement('div'); dock.id = 'simpleMsgDock';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'smd-x'; x.textContent = '✕'; x.setAttribute('aria-label', 'Fermer');
      x.onclick = () => dock.classList.remove('show'); dock.appendChild(x); document.body.appendChild(dock);
      new MutationObserver(() => {
        if (!document.body.classList.contains('simple-ui')) return;
        const txt = (m.textContent || '').trim(); clearTimeout(msgTimer);
        if (!txt || /^Awaiting ROM input/.test(txt)) { dock.classList.remove('show'); return; }
        dock.classList.add('show');
        dock.dataset.kind = m.className || '';
        if (!m.querySelector('button')) msgTimer = setTimeout(() => dock.classList.remove('show'), m.className === 'err' ? 12000 : 7000);
      }).observe(m, { childList: true, subtree: true, characterData: true, attributes: true });
    }
    if (isSimple()) { if (m.parentElement !== dock) dock.appendChild(m); }
    else { dock.classList.remove('show'); if (msgHome && m.parentElement === dock) msgHome.after(m); }
  }
  function apply(){
    document.body.classList.toggle('simple-ui', isSimple());
    dockMessages();
    // En mode avancé, le bouton ⚙ ramène à l'accueil simple.
    const b = $('simpleSettingsBtn'); if (b) { b.style.display = ''; b.onclick = isSimple() ? openSettings : () => setSimple(true); }
    labels(); render();
  }

  function init(){
    css();
    const game = $('game'); if (!game) return;
    if (!$('simpleHome')) { const h = document.createElement('div'); h.id = 'simpleHome'; game.appendChild(h); }
    gameBar(); settings();
    // V120 — retour à la nouvelle interface depuis le mode avancé : bouton en haut du panneau de gauche aussi.
    const panel = document.querySelector('main>.panel');
    if (panel && !$('simpleBackPanel')) { const bb = document.createElement('button'); bb.type = 'button'; bb.id = 'simpleBackPanel'; bb.onclick = () => setSimple(true); panel.prepend(bb); }
    // Re-rendu quand la bibliothèque change (renderHome est appelé à chaque mise à jour).
    if (typeof window.renderHome === 'function' && !window.renderHome.__simple) {
      const orig = window.renderHome; const wrapped = function(){ const r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
      wrapped.__simple = true; window.renderHome = wrapped; try { renderHome = wrapped; } catch (e) {}
    }
    window.addEventListener('kartouch-lang', () => { labels(); render(); const m = $('simpleSettings'); if (m?.classList.contains('open')) openSettings(); });
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.KARTOUCH_SIMPLE = { render, play, resume, toggleFav, setSimple, isSimple, openSettings };
})();
