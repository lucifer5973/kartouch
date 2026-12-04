/* =====================================================================
   V102 — Liste d'amis en ligne (Supabase)
   - Compte en ligne : pseudo + e-mail + mot de passe (l'e-mail n'est jamais montré aux autres).
   - Chaque joueur a un code ami (ex. K7QM-3XPA) : on ajoute un ami avec son code.
   - On voit ses amis en ligne et à quoi ils jouent (chacun peut le cacher), on leur envoie une réaction.
   - V104 : messages entre amis (filtrés, signaler / bloquer) et recommandations de jeux (nom + console, jamais de fichier).
   Le serveur (supabase/amis.sql) ne laisse rien voir d'autre que ses propres amis.
   ===================================================================== */
(function(){
  const LS = 'retrovaOnlineSession';
  const EMOJIS = ['👍', '🔥', '🎮', '😂', '👏', '🏆'];
  const PSEUDO_RE = /^[A-Za-z0-9À-ÖØ-öø-ÿ_.-]{3,20}$/;
  const $f = id => document.getElementById(id);
  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const cfg = () => {
    let url = '', key = '';
    try { url = localStorage.getItem('retrovaSupabaseUrl') || ''; key = localStorage.getItem('retrovaSupabaseKey') || ''; } catch (e) {}
    return { url: (url || APP_CONFIG.supabaseUrl || '').replace(/\/+$/, ''), key: key || APP_CONFIG.supabaseAnonKey || '' };
  };
  const enabled = () => { const c = cfg(); return !!(c.url && c.key); };

  let session = null, me = null, friends = [], requests = [], mode = 'login', note = '', busy = false, needPseudo = false;
  // V104 — messages
  const renderHooks = [];
  let chatWith = null, conv = [], unread = {}, blocks = [], lastUnreadTotal = 0, chatNote = '', pickGame = false, reportId = null;
  try { session = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
  function saveSession(s){
    session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)), email: s.user?.email || session?.email || '' } : null;
    try { s ? localStorage.setItem(LS, JSON.stringify(session)) : localStorage.removeItem(LS); } catch (e) {}
  }

  // ---------- serveur ----------
  const FR = [
    [/invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
    [/email not confirmed/i, 'Confirme d’abord ton e-mail (clique sur le lien reçu), puis connecte-toi.'],
    [/already registered|already been registered/i, 'Un compte existe déjà avec cet e-mail : connecte-toi.'],
    [/password should be at least|weak password/i, 'Mot de passe trop court : 8 caractères minimum.'],
    [/rate limit|too many/i, 'Trop d’essais : attends une minute.'],
    [/pseudo déjà pris/i, 'Ce pseudo est déjà pris : choisis-en un autre.'],
    [/pseudo invalide/i, 'Pseudo invalide : 3 à 20 lettres, chiffres, « _ », « . » ou « - ».'],
    [/non connecté|JWT|jwt expired/i, 'Ta session a expiré : reconnecte-toi.'],
  ];
  const frMsg = (data, status) => {
    const raw = (data && (data.msg || data.message || data.error_description || data.error)) || ('erreur ' + status);
    const hit = FR.find(([re]) => re.test(raw)); return hit ? hit[1] : String(raw);
  };
  async function refresh(){
    if (!session?.refresh_token) throw new Error('Ta session a expiré : reconnecte-toi.');
    const d = await api('/auth/v1/token?grant_type=refresh_token', { auth: false, body: { refresh_token: session.refresh_token } });
    saveSession(d);
  }
  async function api(path, { body, auth = true, retried = false } = {}){
    const c = cfg(); const headers = { apikey: c.key, 'Content-Type': 'application/json' };
    if (auth) {
      if (!session) throw new Error('Ta session a expiré : reconnecte-toi.');
      if (session.expires_at && session.expires_at - 60 < Date.now() / 1000) await refresh();
      headers.Authorization = 'Bearer ' + session.access_token;
    }
    let res;
    try { res = await fetch(c.url + path, { method: 'POST', headers, body: JSON.stringify(body || {}) }); }
    catch (e) { throw new Error('Pas de connexion au serveur d’amis (Internet coupé ?).'); }
    const txt = await res.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
    if (res.status === 401 && auth && !retried && session?.refresh_token) { await refresh(); return api(path, { body, auth, retried: true }); }
    if (!res.ok) throw new Error(frMsg(data, res.status));
    return data;
  }
  const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { body: args || {} });

  // ---------- compte ----------
  async function loadProfile(pseudo){
    try { me = await rpc('ensure_profile', { p_pseudo: pseudo || null }); needPseudo = false; }
    catch (e) { if (/Pseudo invalide/.test(e.message) && !pseudo) { needPseudo = true; me = null; return; } throw e; }
  }
  async function register(pseudo, email, password){
    if (!PSEUDO_RE.test(pseudo)) throw new Error('Pseudo invalide : 3 à 20 lettres, chiffres, « _ », « . » ou « - ».');
    if (password.length < 8) throw new Error('Mot de passe trop court : 8 caractères minimum.');
    const d = await api('/auth/v1/signup', { auth: false, body: { email, password, data: { pseudo } } });
    if (d?.access_token) { saveSession(d); await loadProfile(pseudo); return 'in'; }
    return 'confirm';
  }
  async function login(email, password){
    const d = await api('/auth/v1/token?grant_type=password', { auth: false, body: { email, password } });
    saveSession(d);
    await loadProfile(d.user?.user_metadata?.pseudo || null);
  }
  async function logout(){
    try { if (session) await api('/auth/v1/logout', {}); } catch (e) {}
    saveSession(null); me = null; friends = []; requests = []; updateBadge(); render();
  }

  // ---------- V129 : connexion avec Google ou Facebook ----------
  // PC : la page part chez Google/Facebook puis revient sur Kartouch avec la session dans l'adresse (#access_token=…).
  // Android : la connexion s'ouvre dans le navigateur du téléphone (Google refuse les fenêtres intégrées aux applis),
  // puis revient dans Kartouch par le lien com.kartouch.arcade://auth (voir JarvisLauncherPlugin).
  const OAUTH_RETURN = 'com.kartouch.arcade://auth';
  const OAUTH_OPEN = 'kartouchOAuthOpen';
  const isAndroidApp = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform?.() === 'android');
  const launcher = () => window.Capacitor?.Plugins?.JarvisLauncher;
  function oauthReturnUrl(){
    if (isAndroidApp()) return OAUTH_RETURN;
    if (!/^https?:$/.test(location.protocol)) return '';
    return location.origin + location.pathname;
  }
  function oauthUrl(provider){
    const c = cfg(), back = oauthReturnUrl();
    if (!back) return '';
    return c.url + '/auth/v1/authorize?provider=' + encodeURIComponent(provider) + '&redirect_to=' + encodeURIComponent(back);
  }
  async function oauthStart(provider){
    const url = oauthUrl(provider);
    if (!url) { note = '❌ Ouvre Kartouch avec son raccourci (pas le fichier index.html) pour utiliser cette connexion.'; render(); return; }
    try { localStorage.setItem(OAUTH_OPEN, '1'); } catch (e) {}
    if (isAndroidApp()) {
      try { await launcher().openAuth({ url }); note = '⏳ Termine la connexion dans le navigateur, Kartouch se rouvrira tout seul.'; }
      catch (e) { note = '❌ Impossible d’ouvrir le navigateur : ' + esc(e.message || e); }
      render(); return;
    }
    location.href = url;
  }
  function oauthParams(str){
    const i = String(str || '').indexOf('#'); if (i < 0) return null;
    const q = new URLSearchParams(String(str).slice(i + 1));
    if (q.get('access_token') && q.get('refresh_token')) return { ok: q };
    if (q.get('error') || q.get('error_description')) return { err: q.get('error_description') || q.get('error') };
    return null;
  }
  async function oauthFinish(str){
    const r = oauthParams(str); if (!r) return false;
    let open = false; try { open = localStorage.getItem(OAUTH_OPEN) === '1'; localStorage.removeItem(OAUTH_OPEN); } catch (e) {}
    if (r.err) { note = '❌ Connexion annulée ou refusée : ' + esc(String(r.err).replace(/\+/g, ' ')); }
    else {
      const q = r.ok;
      saveSession({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'),
        expires_at: Number(q.get('expires_at')) || 0, expires_in: Number(q.get('expires_in')) || 3600 });
      note = '';
      try { await loadProfile(null); if (me) { await heartbeat(); await refreshLists(); } }
      catch (e) { note = '❌ ' + esc(e.message); }
    }
    if (open || r.err || needPseudo) { $f('friendsModal')?.classList.add('open'); }
    updateBadge(); render();
    return true;
  }
  // V141 — n'affiche que les connexions réellement activées sur le serveur (évite « provider is not enabled »)
  let providers = null, providersLoading = false;
  async function loadProviders(){
    if (providers || providersLoading || !enabled()) return;
    providersLoading = true;
    try {
      const c = cfg(); const r = await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.key } });
      if (r.ok) { const j = await r.json(); providers = j.external || {}; render(); }
    } catch (e) {} finally { providersLoading = false; }
  }
  function socialButtons(){
    loadProviders();
    const on = p => !providers || providers[p] === true;
    const g = on('google') ? `<button type="button" class="social-btn social-google" data-oauth="google" ${busy ? 'disabled' : ''}><span class="social-ico">G</span> Continuer avec Google</button>` : '';
    const f = on('facebook') ? `<button type="button" class="social-btn social-facebook" data-oauth="facebook" ${busy ? 'disabled' : ''}><span class="social-ico">f</span> Continuer avec Facebook</button>` : '';
    if (!g && !f) return '';
    return `<div class="friends-social">${g}${f}<div class="social-or"><span>ou avec ton e-mail</span></div></div>`;
  }

  // ---------- présence ----------
  function nowPlaying(){
    try {
      const none = { p_playing: null, p_system: null };
      if (!currentGameId) return none;
      const g = (libraryGames || []).find(x => x.id === currentGameId); if (!g) return none;
      // jeu dans Kartouch : tant qu'il tourne ; émulateur PC / Android : on ne sait pas quand il se ferme → 3 h max
      const live = (typeof emulatorStarted !== 'undefined' && emulatorStarted) || ((g.native || g.androidFile) && g.lastPlayed && Date.now() - g.lastPlayed < 3 * 3600000);
      return live ? { p_playing: String(g.name || '').replace(/\.[^.]+$/, ''), p_system: g.system || null } : none;
    } catch (e) { return { p_playing: null, p_system: null }; }
  }
  async function heartbeat(){
    if (!enabled() || !session || !me) return;
    try { await rpc('heartbeat', nowPlaying()); } catch (e) { if (/reconnecte-toi/.test(e.message)) { saveSession(null); me = null; render(); } }
  }
  async function refreshLists(){
    if (!enabled() || !session || !me) return;
    try {
      let u;
      [friends, requests, u, blocks] = await Promise.all([rpc('my_friends'), rpc('my_requests'), rpc('my_unread').catch(() => []), rpc('my_blocks').catch(() => [])]);
      unread = {}; for (const x of u || []) unread[x.from_id] = Number(x.unread) || 0;
      const total = Object.values(unread).reduce((a, b) => a + b, 0);
      if (total > lastUnreadTotal) for (const x of u || []) if (!(chatWith && chatWith.id === x.from_id)) toast(`💬 Nouveau message de <b>${esc(x.from_pseudo)}</b>`);
      lastUnreadTotal = total;
      updateBadge(); if (!chatWith) render();
    } catch (e) {}
  }
  // ---------- V143 : Wizz ----------
  async function sendWizz(id, pseudo){
    try {
      const r = await rpc('send_wizz', { p_to: id });
      if (r === 'sent') { shake(document.querySelector('#friendsModal.open .feature-box, #friendsModal.open > div') , true); return `⚡ Wizz envoyé à <b>${esc(pseudo)}</b> !`; }
      return { slow_down: '⏳ Un Wizz à la fois : attends quelques secondes avant d’en renvoyer un.', blocked: '🚫 Impossible : un de vous deux a bloqué l’autre.', not_friend: 'ℹ Vous n’êtes plus amis.' }[r] || String(r);
    } catch (e) { return '❌ ' + esc(e.message); }
  }
  const WIZZ_CSS = `@keyframes ktWizz{0%,100%{transform:translate(0,0)}10%{transform:translate(-9px,4px)}20%{transform:translate(8px,-5px)}30%{transform:translate(-7px,-4px)}40%{transform:translate(9px,5px)}50%{transform:translate(-6px,3px)}60%{transform:translate(7px,-3px)}70%{transform:translate(-5px,4px)}80%{transform:translate(4px,-2px)}90%{transform:translate(-2px,1px)}}
.kt-wizz{animation:ktWizz .7s linear}.kt-wizz-soft{animation:ktWizz .45s linear}
@media (prefers-reduced-motion:reduce){.kt-wizz,.kt-wizz-soft{animation:none;outline:4px solid #ffd45a;outline-offset:-4px}}
`;
  { const st = document.createElement('style'); st.id = 'ktQrCss'; st.textContent = '.friend-qr{width:min(220px,70vw);margin:8px 0 4px;border-radius:6px;overflow:hidden;border:3px solid currentColor}.friend-qr svg{display:block;width:100%;height:auto}'; (document.head || document.documentElement).appendChild(st); }
  function shake(el, soft){
    if (!el) return;
    if (!$f('ktWizzCss')) { const st = document.createElement('style'); st.id = 'ktWizzCss'; st.textContent = WIZZ_CSS; document.head.appendChild(st); }
    const c = soft ? 'kt-wizz-soft' : 'kt-wizz';
    el.classList.remove(c); void el.offsetWidth; el.classList.add(c);
    setTimeout(() => el.classList.remove(c), 800);
  }
  // Petit bourdonnement original (synthétisé, aucun son d'un autre logiciel).
  function buzz(){
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = buzz.ctx || (buzz.ctx = new AC()); if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime, o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(95, t + 0.55);
      lfo.type = 'square'; lfo.frequency.value = 24; lg.gain.value = 0.5;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.setValueAtTime(0.16, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      lfo.connect(lg).connect(g.gain); o.connect(g).connect(ctx.destination);
      o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
    } catch (e) {}
  }
  const wizzOff = () => { try { return localStorage.getItem('kartouchWizzOff') === '1'; } catch (e) { return false; } };
  function receiveWizz(w){
    if (wizzOff()) return;
    shake(document.fullscreenElement || document.body);
    buzz();
    toast(`⚡ <b>${esc(w.from_pseudo)}</b> t’a envoyé un Wizz ! <button type="button" data-wizz-reply="${esc(w.from_id)}" data-name="${esc(w.from_pseudo)}">💬 Répondre</button>`);
    if (chatWith && chatWith.id === w.from_id) { chatNote = `⚡ <b>${esc(w.from_pseudo)}</b> t’a envoyé un Wizz !`; renderChat($f('friendsBody')); }
  }
  async function pollWizz(){
    if (!enabled() || !session || !me) return;
    try { for (const w of (await rpc('my_wizz')) || []) receiveWizz(w); } catch (e) {}
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-wizz-reply]'); if (!b) return;
    $f('friendsModal')?.classList.add('open'); openChat(b.dataset.wizzReply, b.dataset.name);
    b.closest('.inbox-toast')?.remove();
  });

  async function pollReactions(){
    if (!enabled() || !session || !me) return;
    try { for (const r of (await rpc('my_reactions')) || []) toast(`${r.emoji} <b>${esc(r.from_pseudo)}</b> t’envoie une réaction`); } catch (e) {}
  }
  function updateBadge(){
    const b = $f('friendsBtn'); if (!b) return;
    const online = friends.filter(x => x.online).length, pending = requests.filter(x => x.direction === 'received').length;
    const msgs = Object.values(unread).reduce((a, c) => a + c, 0);
    const T = (k, v) => window.KT ? KT.t(k, v) : k;
    b.textContent = T('friends') + (online ? ' · ' + T('fr_online', { n: online }) : '') + (pending ? ' · ' + (pending > 1 ? T('fr_reqn', { n: pending }) : T('fr_req1')) : '') + (msgs ? ` · 💬 ${msgs}` : '');
    b.classList.toggle('has-news', pending > 0 || msgs > 0);
  }
  function toast(html){
    let box = $f('friendToasts');
    if (!box) { box = document.createElement('div'); box.id = 'friendToasts'; box.className = 'inbox-toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'inbox-toast'; t.innerHTML = `<div>${html}</div>`;
    box.appendChild(t); setTimeout(() => t.remove(), 8000);
  }

  // ---------- affichage ----------
  const ago = ts => {
    if (!ts) return 'jamais vu';
    const m = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
    if (m < 60) return `vu il y a ${Math.max(m, 1)} min`; const h = Math.round(m / 60); if (h < 48) return `vu il y a ${h} h`;
    return 'vu le ' + new Date(ts).toLocaleDateString('fr-FR');
  };
  // V142 — la liste d'amis se rafraîchit toute seule (toutes les 20 s, et juste après l'ouverture) : on garde
  // ce que le joueur est en train d'écrire (code ami, e-mail, pseudo) au lieu de vider le champ.
  const KEEP = ['fCode', 'fEmail', 'fPass', 'fPseudo', 'fPseudo2'];
  let linkCode = '';
  let clearCode = false, pendingCode = '', showQr = false;
  // V143 — lien du QR code : une page du site Kartouch qui montre le code et propose « Ouvrir dans Kartouch ».
  const FRIEND_LINK = 'https://lucifer5973.github.io/kartouch/www/ami.html#';
  const CODE_RE = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
  const cleanCode = c => { const t = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return t.length === 8 ? t.slice(0, 4) + '-' + t.slice(4) : ''; };
  function render(){
    const kept = {}, act = document.activeElement, focusId = act && KEEP.includes(act.id) ? act.id : null;
    const sel = focusId ? [act.selectionStart, act.selectionEnd] : null;
    KEEP.forEach(id => { const el = $f(id); if (el && el.value) kept[id] = el.value; });
    if (clearCode) { delete kept.fCode; clearCode = false; }
    drawPanel();
    KEEP.forEach(id => { const el = $f(id); if (el && kept[id] && !el.value) el.value = kept[id]; });
    if (focusId) { const el = $f(focusId); if (el) { el.focus(); try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    if (pendingCode && $f('fCode')) { $f('fCode').value = pendingCode; pendingCode = ''; $f('fCode').focus(); }
  }
  // V143 — code ami reçu par QR code (lien com.kartouch.arcade://ami?code=…) : fenêtre Amis ouverte, code déjà rempli.
  function receiveFriendCode(raw){
    const code = cleanCode(raw); if (!CODE_RE.test(code)) return false;
    pendingCode = code;
    note = session && me ? `📷 Code ami reçu : <b>${esc(code)}</b>. Appuie sur « Envoyer la demande ».` : `📷 Code ami reçu : <b>${esc(code)}</b>. Connecte-toi d’abord, il sera rempli tout seul.`;
    $f('friendsModal')?.classList.add('open'); chatWith = null; render();
    return true;
  }
  function handleAppLink(url){
    const u = String(url || '');
    const m = /^com\.kartouch\.arcade:\/\/ami\b.*?[?&#]code=([A-Za-z0-9-]{8,9})/i.exec(u);
    if (m) return receiveFriendCode(m[1]);
    return oauthFinish(u);
  }
  function drawPanel(){
    const body = $f('friendsBody'); if (!body) return;
    if (!enabled()) {
      body.innerHTML = `<div class="feature-card"><h3>👥 BIENTÔT DISPONIBLE</h3><p>La liste d’amis en ligne arrive dans une prochaine version de Kartouch : ajoute tes amis avec leur code, vois qui est en ligne et à quoi il joue.</p></div>`;
      return;
    }
    const msg = note ? `<p class="friend-note">${note}</p>` : '';
    if (!session || (!me && !needPseudo)) {
      const reg = mode === 'register';
      body.innerHTML = `<div class="feature-card friends-auth"><h3>${reg ? 'CRÉER MON COMPTE EN LIGNE' : 'ME CONNECTER'}</h3>
        <p class="friend-small">Tes amis voient seulement ton pseudo. Ton e-mail n’est jamais montré.</p>
        ${socialButtons()}
        <form id="friendsForm">${reg ? '<label>Pseudo<input id="fPseudo" maxlength="20" autocomplete="nickname" required></label>' : ''}
        <label>E-mail<input id="fEmail" type="email" autocomplete="email" required></label>
        <label>Mot de passe<input id="fPass" type="password" minlength="8" autocomplete="${reg ? 'new-password' : 'current-password'}" required></label>
        <button type="submit" ${busy ? 'disabled' : ''}>${reg ? '✨ CRÉER MON COMPTE' : '➜ SE CONNECTER'}</button></form>
        ${msg}<p class="friend-small"><a href="#" id="fSwitch">${reg ? 'J’ai déjà un compte : me connecter' : 'Pas encore de compte ? En créer un'}</a></p></div>`;
      $f('fSwitch').onclick = e => { e.preventDefault(); mode = reg ? 'login' : 'register'; note = ''; render(); };
      body.querySelectorAll('[data-oauth]').forEach(b => b.onclick = () => oauthStart(b.dataset.oauth));
      $f('friendsForm').onsubmit = async e => {
        e.preventDefault(); if (busy) return;
        const v = { pseudo: $f('fPseudo')?.value.trim() || '', email: $f('fEmail')?.value.trim() || '', pass: $f('fPass')?.value || '' };
        busy = true; note = '⏳ …'; render();
        // garder ce qui a été tapé (le formulaire est redessiné)
        const refill = () => { if ($f('fPseudo')) $f('fPseudo').value = v.pseudo; if ($f('fEmail')) $f('fEmail').value = v.email; };
        refill();
        try {
          if (reg) {
            const r = await register(v.pseudo, v.email, v.pass);
            note = r === 'confirm' ? '📧 Compte créé ! Clique sur le lien reçu par e-mail pour le confirmer, puis connecte-toi ici.' : '';
            if (r === 'confirm') mode = 'login';
          } else await login(v.email, v.pass);
          if (me) { note = ''; await heartbeat(); await refreshLists(); }
        } catch (err) { note = '❌ ' + esc(err.message); }
        finally { busy = false; render(); if (!me) refill(); }
      };
      return;
    }
    if (needPseudo) {
      body.innerHTML = `<div class="feature-card"><h3>CHOISIS TON PSEUDO</h3><p class="friend-small">Dernière étape ! C’est ce que tes amis verront (3 à 20 lettres ou chiffres). Ton nom et ton e-mail ne sont jamais montrés.</p>
        <form id="fPseudoForm"><input id="fPseudo2" maxlength="20" required><button type="submit">OK</button></form>${msg}</div>`;
      $f('fPseudoForm').onsubmit = async e => { e.preventDefault(); try { await loadProfile($f('fPseudo2').value.trim()); note = ''; await heartbeat(); await refreshLists(); } catch (err) { note = '❌ ' + esc(err.message); } render(); };
      return;
    }
    if (chatWith) return renderChat(body);
    const received = requests.filter(r => r.direction === 'received'), sent = requests.filter(r => r.direction === 'sent');
    body.innerHTML = `<div class="feature-card friends-me">
        <div><div class="friend-small">CONNECTÉ EN TANT QUE</div><h3 style="margin:2px 0">${esc(me.pseudo)}</h3></div>
        <div class="friend-code-box"><div class="friend-small">MON CODE AMI</div><div class="friend-code" id="fMyCode">${esc(me.friend_code)}</div>
        <button type="button" id="fCopy">📋 COPIER</button> <button type="button" id="fQr" aria-expanded="${showQr}">📱 QR CODE</button>
        ${showQr && window.KartouchQR ? `<div class="friend-qr" id="fQrBox">${KartouchQR.svg(FRIEND_LINK + me.friend_code, { label: 'QR code de mon code ami', dark: '#1f2616', light: '#e9efcf' })}</div>
          <p class="friend-small">Ton ami scanne ce QR code avec l’appareil photo de son téléphone : Kartouch s’ouvre avec ton code déjà rempli.</p>` : ''}</div>
        <label class="friend-small"><input type="checkbox" id="fShow" ${me.show_playing ? 'checked' : ''}> Montrer à mes amis à quoi je joue</label>
        <label class="friend-small"><input type="checkbox" id="fWizzOn" ${wizzOff() ? '' : 'checked'}> Recevoir les Wizz (l’écran tremble avec un petit son)</label>
        <div id="fVoiceSlot"></div></div>
      <div class="feature-card"><h3>➕ AJOUTER UN AMI</h3><form id="fAdd" class="feature-toolbar"><input id="fCode" placeholder="Son code ami, ex. K7QM-3XPA" maxlength="12" autocomplete="off"><button type="submit">ENVOYER LA DEMANDE</button></form>${msg}</div>
      ${received.length ? `<div class="feature-card"><h3>📨 DEMANDES REÇUES</h3>${received.map(r => `<div class="friend-row"><b>${esc(r.pseudo)}</b><span></span><span class="friend-actions"><button type="button" data-accept="${esc(r.id)}">✔ ACCEPTER</button><button type="button" data-refuse="${esc(r.id)}">✕</button></span></div>`).join('')}</div>` : ''}
      <div class="feature-card"><h3>👥 MES AMIS (${friends.length})</h3>${friends.length ? friends.map(fr => `<div class="friend-row">
          <span class="friend-dot ${fr.online ? 'on' : ''}"></span><div><b>${esc(fr.pseudo)}</b><div class="friend-small">${fr.online ? (fr.playing ? `🎮 joue à <b>${esc(fr.playing)}</b>${fr.playing_system ? ' · ' + esc(fr.playing_system) : ''}` : 'En ligne') : esc(ago(fr.last_seen))}</div></div>
          <span class="friend-actions"><span class="friend-call-slot" data-id="${esc(fr.id)}" data-name="${esc(fr.pseudo)}" data-voice="${fr.voice ? 1 : 0}" data-online="${fr.online ? 1 : 0}"></span><button type="button" class="friend-chat" data-chat="${esc(fr.id)}" data-name="${esc(fr.pseudo)}" title="Discuter">💬${unread[fr.id] ? ` <b>${unread[fr.id]}</b>` : ''}</button><button type="button" class="friend-wizz" data-wizz="${esc(fr.id)}" data-name="${esc(fr.pseudo)}" title="Envoyer un Wizz à ${esc(fr.pseudo)}">⚡ Wizz</button>${EMOJIS.map(e => `<button type="button" class="friend-emoji" data-react="${esc(fr.id)}" data-emoji="${e}" title="Envoyer ${e}">${e}</button>`).join('')}<button type="button" data-remove="${esc(fr.id)}" data-name="${esc(fr.pseudo)}" title="Retirer de mes amis">✕</button></span></div>`).join('')
        : '<p class="friend-small">Pas encore d’amis. Donne-leur ton code ami, ou entre le leur au-dessus.</p>'}
        ${sent.length ? `<p class="friend-small" style="margin-top:10px">En attente de réponse : ${sent.map(r => `${esc(r.pseudo)} <a href="#" data-cancel="${esc(r.id)}">(annuler)</a>`).join(', ')}</p>` : ''}</div>
      ${blocks.length ? `<div class="feature-card"><h3>🚫 JOUEURS BLOQUÉS</h3>${blocks.map(x => `<div class="friend-row"><span></span><b>${esc(x.pseudo)}</b><span class="friend-actions"><button type="button" data-unblock="${esc(x.id)}">DÉBLOQUER</button></span></div>`).join('')}</div>` : ''}
      <div class="feature-toolbar"><button type="button" id="fLogout">SE DÉCONNECTER</button><button type="button" id="fDelete" class="danger">SUPPRIMER MON COMPTE EN LIGNE</button></div>`;
    $f('fWizzOn').onchange = e => { try { localStorage.setItem('kartouchWizzOff', e.target.checked ? '0' : '1'); } catch (err) {} };
    $f('fQr').onclick = () => { showQr = !showQr; render(); };
    $f('fCopy').onclick = async () => { try { await navigator.clipboard.writeText(me.friend_code); note = '📋 Code copié : envoie-le à ton ami.'; } catch (e) { note = 'Ton code : ' + esc(me.friend_code); } render(); };
    $f('fShow').onchange = async e => { try { await rpc('set_show_playing', { p_show: e.target.checked }); me.show_playing = e.target.checked; } catch (err) { note = '❌ ' + esc(err.message); render(); } };
    $f('fAdd').onsubmit = async e => {
      e.preventDefault(); const code = $f('fCode').value.trim(); if (!code) return;
      try {
        const r = await rpc('send_friend_request', { p_code: code });
        note = { sent: '✅ Demande envoyée : ton ami doit l’accepter dans son Kartouch.', accepted: '🎉 Vous êtes maintenant amis !', already: 'ℹ Déjà ami, ou demande déjà envoyée.',
          self: 'ℹ C’est ton propre code.', not_found: '❌ Aucun joueur avec ce code : vérifie-le.', limit: '❌ Trop de demandes en attente : attends des réponses.' }[r] || String(r);
        if (r === 'sent' || r === 'accepted' || r === 'already') clearCode = true;
      } catch (err) { note = '❌ ' + esc(err.message); }
      await refreshLists(); render();
    };
    body.querySelectorAll('[data-accept],[data-refuse]').forEach(b => b.onclick = async () => {
      try { await rpc('respond_friend_request', { p_requester: b.dataset.accept || b.dataset.refuse, p_accept: !!b.dataset.accept }); note = b.dataset.accept ? '🎉 Vous êtes maintenant amis !' : ''; } catch (err) { note = '❌ ' + esc(err.message); }
      await refreshLists(); render();
    });
    body.querySelectorAll('[data-react]').forEach(b => b.onclick = async () => {
      try { const r = await rpc('send_reaction', { p_to: b.dataset.react, p_emoji: b.dataset.emoji }); note = r === 'sent' ? `${b.dataset.emoji} envoyé !` : r === 'slow_down' ? '⏳ Doucement : attends un peu avant d’en renvoyer.' : ''; } catch (err) { note = '❌ ' + esc(err.message); }
      render();
    });
    body.querySelectorAll('[data-remove],[data-cancel]').forEach(b => b.onclick = async e => {
      e.preventDefault();
      if (b.dataset.remove && !confirm(`Retirer ${b.dataset.name} de tes amis ?`)) return;
      try { await rpc('remove_friend', { p_other: b.dataset.remove || b.dataset.cancel }); note = ''; } catch (err) { note = '❌ ' + esc(err.message); }
      await refreshLists(); render();
    });
    body.querySelectorAll('[data-chat]').forEach(b => b.onclick = () => openChat(b.dataset.chat, b.dataset.name));
    body.querySelectorAll('[data-wizz]').forEach(b => b.onclick = async () => { note = await sendWizz(b.dataset.wizz, b.dataset.name); render(); });
    body.querySelectorAll('[data-unblock]').forEach(b => b.onclick = async () => { try { await rpc('unblock_user', { p_other: b.dataset.unblock }); note = 'Joueur débloqué. Il faudra vous ajouter à nouveau comme amis.'; } catch (err) { note = '❌ ' + esc(err.message); } await refreshLists(); render(); });
    $f('fLogout').onclick = () => { note = ''; logout(); };
    for (const fn of renderHooks) { try { fn(body, me); } catch (e) {} }
    $f('fDelete').onclick = async () => {
      if (!confirm('Supprimer ton compte en ligne ?\n\nTon pseudo, ton code ami et ta liste d’amis seront effacés définitivement. Tes jeux et tes sauvegardes sur cet appareil ne sont pas touchés.')) return;
      try { await rpc('delete_my_account'); note = '🗑 Compte en ligne supprimé.'; saveSession(null); me = null; friends = []; requests = []; updateBadge(); }
      catch (err) { note = '❌ ' + esc(err.message); }
      render();
    };
  }


  // ---------- V104 : discussion ----------
  const SEND_ERR = { not_friend: 'Vous n’êtes plus amis.', blocked: 'Impossible : l’un de vous a bloqué l’autre.', empty: '', too_long: 'Message trop long (500 caractères max).',
    no_links: '🔗 Les liens sont interdits dans les messages (protection contre les arnaques).',
    no_contact: '🔒 Pas d’e-mail ni de numéro de téléphone dans les messages : ne partage jamais tes coordonnées.',
    filtered: '🚫 Ce message contient un mot interdit.', slow_down: '⏳ Doucement : attends un peu avant d’envoyer d’autres messages.' };
  const REASONS = ['Insultes ou harcèlement', 'Contenu choquant', 'Arnaque ou lien douteux', 'Me demande des infos personnelles', 'Autre'];
  const myGames = () => { try { return (libraryGames || []).filter(g => g && g.name).map(g => ({ name: String(g.name).replace(/\.[^.]+$/, ''), system: g.system || '' })); } catch (e) { return []; } };
  async function loadChat(){
    if (!chatWith) return;
    const sig = c => c.length + ':' + (c.length ? c[c.length - 1].id : 0);
    const before = sig(conv);
    try {
      const fresh = await rpc('my_conversation', { p_with: chatWith.id, p_limit: 60 }) || [];
      const changed = sig(fresh) !== before || !$f('cList'); conv = fresh; unread[chatWith.id] = 0; updateBadge();
      if (changed) { const focus = document.activeElement?.id === 'fMsg'; renderChat($f('friendsBody')); if (focus) $f('fMsg')?.focus(); }
    } catch (e) { chatNote = '❌ ' + esc(e.message); renderChat($f('friendsBody')); }
  }
  function openChat(id, pseudo){ chatWith = { id, pseudo }; conv = []; chatNote = ''; pickGame = false; reportId = null; renderChat($f('friendsBody')); loadChat(); }
  function closeChat(){ chatWith = null; conv = []; render(); refreshLists(); }
  function renderChat(body){
    if (!body || !chatWith) return;
    const typed = $f('fMsg')?.value || '';
    const have = new Set(myGames().map(g => g.name.toLowerCase()));
    const bubble = m => {
      const when = new Date(m.created_at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const inner = m.kind === 'game'
        ? `<div class="chat-game">🎮 ${m.mine ? 'Tu lui recommandes' : 'Je te recommande'} : <b>${esc(m.game_name)}</b>${m.game_system ? ` · ${esc(m.game_system)}` : ''}<div class="friend-small">✅ marche sur Kartouch${!m.mine ? (have.has(String(m.game_name).toLowerCase()) ? ' · il est dans ta bibliothèque' : ' · avec ta propre copie du jeu') : ''}</div></div>`
        : esc(m.body);
      const rep = !m.mine ? (reportId === m.id
        ? `<div class="chat-report">Pourquoi ? ${REASONS.map((r, k) => `<button type="button" data-reason="${k}">${esc(r)}</button>`).join('')} <a href="#" data-cancel-report>annuler</a></div>`
        : `<a href="#" class="chat-flag" data-report="${m.id}" title="Signaler ce message">⚠ signaler</a>`) : '';
      return `<div class="chat-msg ${m.mine ? 'mine' : ''}"><div class="chat-bubble">${inner}</div><div class="friend-small">${when} ${rep}</div></div>`;
    };
    const games = myGames();
    body.innerHTML = `<div class="feature-card chat-card">
        <div class="chat-head"><button type="button" id="cBack">← AMIS</button><b>💬 ${esc(chatWith.pseudo)}</b><button type="button" id="cBlock" class="danger">🚫 BLOQUER</button></div>
        <p class="friend-small">🔒 Ne donne jamais ton adresse, ton téléphone ou tes mots de passe. Un message bizarre ? ⚠ signale-le.</p>
        <div class="chat-list" id="cList">${conv.length ? conv.map(bubble).join('') : '<p class="friend-small">Aucun message pour l’instant. Dis bonjour 👋</p>'}</div>
        ${pickGame ? `<form id="cGameForm" class="feature-toolbar">${games.length ? `<select id="cGame">${games.map((g, k) => `<option value="${k}">${esc(g.name)}${g.system ? ' · ' + esc(g.system) : ''}</option>`).join('')}</select><button type="submit">🎮 RECOMMANDER</button>` : '<span class="friend-small">Ta bibliothèque est vide : lance d’abord un jeu dans Kartouch.</span>'}<button type="button" id="cGameCancel">✕</button></form>` : ''}
        <form id="cForm" class="chat-form"><input id="fMsg" maxlength="500" autocomplete="off" placeholder="Écris un message…"><button type="submit">ENVOYER</button><button type="button" id="cPick" title="Recommander un jeu de ta bibliothèque">🎮</button><button type="button" id="cWizz" class="friend-wizz" title="Envoyer un Wizz">⚡ Wizz</button></form>
        ${chatNote ? `<p class="friend-note">${chatNote}</p>` : ''}</div>`;
    const list = $f('cList'); if (list) list.scrollTop = list.scrollHeight;
    if ($f('fMsg')) { $f('fMsg').value = typed; }
    $f('cBack').onclick = closeChat;
    $f('cPick').onclick = () => { pickGame = !pickGame; renderChat(body); };
    $f('cWizz').onclick = async () => { chatNote = await sendWizz(chatWith.id, chatWith.pseudo); renderChat($f('friendsBody')); };
    if ($f('cGameCancel')) $f('cGameCancel').onclick = () => { pickGame = false; renderChat(body); };
    if ($f('cGameForm')) $f('cGameForm').onsubmit = async e => {
      e.preventDefault(); const g = games[Number($f('cGame')?.value)]; if (!g) return;
      try { const r = await rpc('send_game', { p_to: chatWith.id, p_name: g.name, p_system: g.system || null }); chatNote = r === 'sent' ? '' : (SEND_ERR[r] || r); pickGame = r !== 'sent'; }
      catch (err) { chatNote = '❌ ' + esc(err.message); }
      await loadChat();
    };
    $f('cForm').onsubmit = async e => {
      e.preventDefault(); const t = $f('fMsg').value.trim(); if (!t) return;
      try {
        const r = await rpc('send_message', { p_to: chatWith.id, p_body: t });
        if (r === 'sent') { $f('fMsg').value = ''; chatNote = ''; } else chatNote = SEND_ERR[r] ?? String(r);
      } catch (err) { chatNote = '❌ ' + esc(err.message); }
      await loadChat(); renderChat($f('friendsBody')); $f('fMsg')?.focus();
    };
    $f('cBlock').onclick = async () => {
      if (!confirm(`Bloquer ${chatWith.pseudo} ?\n\nVous ne serez plus amis, il ne pourra plus t’écrire ni te renvoyer de demande. Tu pourras le débloquer plus tard.`)) return;
      try { await rpc('block_user', { p_other: chatWith.id }); note = `🚫 ${esc(chatWith.pseudo)} est bloqué.`; } catch (err) { note = '❌ ' + esc(err.message); }
      closeChat();
    };
    body.querySelectorAll('[data-report]').forEach(a => a.onclick = e => { e.preventDefault(); reportId = Number(a.dataset.report); renderChat(body); });
    body.querySelectorAll('[data-cancel-report]').forEach(a => a.onclick = e => { e.preventDefault(); reportId = null; renderChat(body); });
    body.querySelectorAll('[data-reason]').forEach(b => b.onclick = async () => {
      const id = reportId; reportId = null;
      try {
        const r = await rpc('report_message', { p_message: id, p_reason: REASONS[Number(b.dataset.reason)] });
        chatNote = r === 'reported' ? '✅ Message signalé. Merci, il sera examiné.' : (r === 'slow_down' ? '⏳ Trop de signalements d’un coup.' : 'Message introuvable.');
        if (r === 'reported' && confirm(`Bloquer aussi ${chatWith.pseudo} ?`)) { await rpc('block_user', { p_other: chatWith.id }); note = `🚫 ${esc(chatWith.pseudo)} est bloqué et le message est signalé.`; return closeChat(); }
      } catch (err) { chatNote = '❌ ' + esc(err.message); }
      renderChat(body);
    });
  }

  // ---------- branchements ----------
  function addUi(){
    if ($f('friendsBtn')) return;
    const acc = $f('accountBtn'); if (!acc) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'friendsBtn'; b.className = 'account-btn'; b.textContent = window.KT ? KT.t('friends') : '👥 Amis'; window.addEventListener('kartouch-lang', updateBadge);
    acc.before(b);
    // V120 — un seul compte Kartouch : « COMPTE » ouvre le compte en ligne (le même que pour les amis et la reprise
    // sur tous les appareils), plus l'ancien profil local qui ne servait qu'à cet appareil.
    acc.onclick = () => { b.click(); };
    const m = document.createElement('div'); m.id = 'friendsModal'; m.className = 'feature-modal';
    m.innerHTML = '<div class="feature-box"><div class="feature-head"><span>👤 KARTOUCH // COMPTE & AMIS</span><button type="button" id="friendsClose">✕ CLOSE</button></div><div id="friendsBody"></div></div>';
    document.body.appendChild(m);
    $f('friendsClose').onclick = () => m.classList.remove('open');
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
    b.onclick = async () => { m.classList.add('open'); chatWith = null; render(); await refreshLists(); };
  }
  async function start(){
    addUi(); render();
    // V129 — retour de Google/Facebook (PC) : la session est dans l'adresse, on la range et on nettoie l'adresse.
    if (enabled() && oauthParams(location.hash)) {
      const h = location.hash;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      await oauthFinish(h); return;
    }
    // Android : retour par le lien com.kartouch.arcade://auth
    if (enabled() && isAndroidApp() && launcher()) {
      try { launcher().addListener('authUrl', d => { if (d?.url) handleAppLink(d.url); }); } catch (e) {}
      try { const r = await launcher().getLaunchAuthUrl(); if (r?.url && /:\/\/ami\b/i.test(r.url)) { linkCode = r.url; } else if (r?.url && await oauthFinish(r.url)) return; } catch (e) {}
    }
    if (enabled() && session) { try { await loadProfile(null); await heartbeat(); await refreshLists(); } catch (e) { if (/reconnecte-toi/.test(e.message)) { saveSession(null); me = null; } } render(); }
    if (linkCode) { handleAppLink(linkCode); linkCode = ''; }
  }
  setInterval(heartbeat, 60000);
  setInterval(pollWizz, 8000);
  setInterval(() => { if (chatWith && $f('friendsModal')?.classList.contains('open') && !document.activeElement?.closest?.('#cGameForm')) loadChat(); }, 6000);
  setInterval(() => { if ($f('friendsModal')?.classList.contains('open')) refreshLists(); }, 20000);
  setInterval(() => { if (!$f('friendsModal')?.classList.contains('open')) refreshLists(); pollReactions(); }, 45000);
  window.JARVIS_FRIENDS = { pollWizz, sendWizz, receiveWizz, receiveFriendCode, handleAppLink, friendLink: c => FRIEND_LINK + c, oauthUrl, oauthFinish, start, render, heartbeat, refreshLists, pollReactions, openChat, loadChat, rpc, signedIn: () => enabled() && !!session, onRender: fn => renderHooks.push(fn), blockUser: async id => { await rpc('block_user', { p_other: id }); await refreshLists(); }, toast, setNote: t => { note = t; }, enabled, isIn: () => !!(session && me), state: () => ({ session: !!session, me, friends, requests, unread, chatWith, conv }) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
