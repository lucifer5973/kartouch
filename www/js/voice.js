/* =====================================================================
   V105 — Appels vocaux entre amis
   - La voix passe DIRECTEMENT d'un joueur à l'autre (WebRTC) : le serveur ne fait que les mettre en relation,
     rien n'est enregistré.
   - Chacun active les appels lui-même en déclarant avoir 16 ans ou plus ; seulement entre amis ;
     un appel se décroche toujours à la main ; bloquer en un clic, même pendant l'appel.
   ===================================================================== */
(function(){
  const F = () => window.JARVIS_FRIENDS;
  const rpc = (fn, a) => F().rpc(fn, a);
  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s ?? '')) : String(s ?? ''));
  const ICE = (Array.isArray(APP_CONFIG.iceServers) && APP_CONFIG.iceServers.length) ? APP_CONFIG.iceServers
    : [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  const POLL_MS = window.JARVIS_VOICE_POLL_MS || 1000;

  let call = null;      // { id, role, peer:{id,pseudo}, pc, stream, state, started, lastSig, muted, loop }
  let ringing = null;   // appel entrant : { call_id, from_id, from_pseudo }
  let ringTimer = null, endNote = '', endTimer = null, audioCtx = null;

  // ---------- micro et connexion ----------
  async function getMic(){
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne permet pas d’utiliser le micro.');
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
    catch (e) {
      if (/NotAllowed|Permission/i.test(e.name || e.message)) throw new Error('Kartouch n’a pas accès au micro : autorise-le (icône 🎙 dans la barre d’adresse, ou réglages du téléphone), puis réessaie.');
      if (/NotFound/i.test(e.name || '')) throw new Error('Aucun micro trouvé : branche un casque ou un micro.');
      throw new Error('Micro indisponible : ' + (e.message || e.name));
    }
  }
  function remoteAudio(){
    let a = document.getElementById('voiceRemote');
    if (!a) { a = document.createElement('audio'); a.id = 'voiceRemote'; a.autoplay = true; a.setAttribute('playsinline', ''); document.body.appendChild(a); }
    return a;
  }
  function newPC(){
    const pc = new RTCPeerConnection({ iceServers: ICE });
    pc.ontrack = e => { const a = remoteAudio(); a.srcObject = e.streams[0]; a.play?.().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (!call || call.pc !== pc) return;
      if (pc.connectionState === 'connected' && call.state !== 'incall') { call.state = 'incall'; call.started = Date.now(); paint(); }
      if (pc.connectionState === 'failed') finish('failed');
    };
    return pc;
  }
  const gathered = (pc, ms = 3000) => new Promise(ok => {
    if (pc.iceGatheringState === 'complete') return ok();
    const t = setTimeout(ok, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  const desc = pc => ({ type: pc.localDescription.type, sdp: pc.localDescription.sdp });

  // ---------- sonnerie (sons générés, aucun fichier) ----------
  function beep(){
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      for (const [f, at] of [[880, 0], [660, 0.22]]) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = f; g.gain.value = 0.06; o.connect(g); g.connect(audioCtx.destination);
        o.start(audioCtx.currentTime + at); o.stop(audioCtx.currentTime + at + 0.18);
      }
    } catch (e) {}
  }
  const startRing = () => { stopRing(); beep(); ringTimer = setInterval(beep, 2000); };
  const stopRing = () => { clearInterval(ringTimer); ringTimer = null; };

  // ---------- barre d'appel ----------
  const fmt = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  function paint(){
    let bar = document.getElementById('voiceBar');
    if (!call && !ringing && !endNote) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'voiceBar'; document.body.appendChild(bar); }
    if (ringing && !call) {
      bar.className = 'voice-bar ringing';
      bar.innerHTML = `<span>📞 <b>${esc(ringing.from_pseudo)}</b> t’appelle</span><button type="button" id="vAccept">✔ DÉCROCHER</button><button type="button" id="vDecline">✕ REFUSER</button><button type="button" id="vBlockIn" title="Bloquer ce joueur">🚫</button>`;
      document.getElementById('vAccept').onclick = accept;
      document.getElementById('vDecline').onclick = () => decline(false);
      document.getElementById('vBlockIn').onclick = () => decline(true);
      return;
    }
    if (call) {
      const label = { outgoing: `📞 Appel vers <b>${esc(call.peer.pseudo)}</b>…`, connecting: `🔄 Connexion avec <b>${esc(call.peer.pseudo)}</b>…`,
        incall: `🔊 En appel avec <b>${esc(call.peer.pseudo)}</b> · <span id="vTime">${fmt(Date.now() - (call.started || Date.now()))}</span>` }[call.state] || '';
      bar.className = 'voice-bar ' + call.state;
      bar.innerHTML = `<span>${label}</span>${call.state === 'incall' ? `<button type="button" id="vMute">${call.muted ? '🔇 MICRO COUPÉ' : '🎙 COUPER MON MICRO'}</button>` : ''}<button type="button" id="vHang">📞 RACCROCHER</button><button type="button" id="vBlock" title="Bloquer ce joueur">🚫</button>`;
      document.getElementById('vHang').onclick = () => hangup();
      document.getElementById('vBlock').onclick = () => hangup(true);
      if (document.getElementById('vMute')) document.getElementById('vMute').onclick = toggleMute;
      return;
    }
    bar.className = 'voice-bar ended'; bar.innerHTML = `<span>${endNote}</span>`;
  }
  setInterval(() => { const t = document.getElementById('vTime'); if (t && call?.started) t.textContent = fmt(Date.now() - call.started); }, 1000);

  function toggleMute(){
    if (!call?.stream) return;
    call.muted = !call.muted; for (const t of call.stream.getAudioTracks()) t.enabled = !call.muted; paint();
  }

  // ---------- fin d'appel ----------
  const END = { declined: 'a refusé l’appel.', ended: 'Appel terminé.', missed: 'ne répond pas.', gone: 'Appel terminé.', hangup: 'Appel terminé.',
    failed: 'La connexion directe n’a pas pu s’établir (réseau trop protégé, par exemple certaines 4G ou box d’entreprise).' };
  function finish(reason, blocked){
    const c = call; call = null;
    if (c) {
      clearTimeout(c.loop);
      try { c.pc?.close(); } catch (e) {}
      for (const t of c.stream?.getTracks?.() || []) t.stop();
      if (reason === 'failed') rpc('end_call', { p_call: c.id }).catch(() => {});
    }
    const a = document.getElementById('voiceRemote'); if (a) a.srcObject = null;
    const who = c ? `<b>${esc(c.peer.pseudo)}</b> ` : '';
    endNote = blocked ? `🚫 ${who}est bloqué.` : (['declined', 'missed'].includes(reason) ? `📞 ${who}${END[reason]}` : `📞 ${END[reason] || END.ended}`);
    clearTimeout(endTimer); endTimer = setTimeout(() => { endNote = ''; paint(); }, 4000);
    paint();
  }

  // ---------- boucle pendant un appel ----------
  async function loop(){
    if (!call) return;
    const c = call;
    try {
      const st = await rpc('call_state', { p_call: c.id });
      if (call !== c) return;
      if (['declined', 'ended', 'missed', 'gone'].includes(st)) return finish(st);
      if (c.role === 'caller' && !c.remoteSet) {
        const sigs = await rpc('get_signals', { p_call: c.id, p_after: c.lastSig || 0 }) || [];
        for (const s of sigs) {
          c.lastSig = Math.max(c.lastSig || 0, Number(s.id));
          if (s.kind === 'answer' && !c.remoteSet) { await c.pc.setRemoteDescription(s.payload); c.remoteSet = true; if (c.state === 'outgoing') { c.state = 'connecting'; paint(); } }
        }
      }
    } catch (e) { /* réseau : on réessaie */ }
    if (call === c) c.loop = setTimeout(loop, c.state === 'incall' ? 5000 : POLL_MS);
  }

  // ---------- appeler ----------
  async function startCall(friendId, pseudo){
    if (call || ringing) { F().toast('📞 Un appel est déjà en cours.'); return; }
    let stream;
    try { stream = await getMic(); } catch (e) { F().toast('🎙 ' + esc(e.message)); return; }
    let r;
    try { r = await rpc('start_call', { p_to: friendId }); } catch (e) { stream.getTracks().forEach(t => t.stop()); F().toast('❌ ' + esc(e.message)); return; }
    if (r?.status !== 'ringing') {
      stream.getTracks().forEach(t => t.stop());
      F().toast({ voice_off: '🎙 Active d’abord les appels vocaux dans 👥 AMIS.', friend_voice_off: `📞 ${esc(pseudo)} n’a pas activé les appels vocaux.`,
        busy: `📞 ${esc(pseudo)} est déjà en appel.`, slow_down: '⏳ Trop d’appels d’un coup : attends quelques minutes.', not_friend: 'Vous n’êtes plus amis.',
        blocked: 'Appel impossible.' }[r?.status] || 'Appel impossible.');
      return;
    }
    call = { id: r.call_id, role: 'caller', peer: { id: friendId, pseudo }, stream, state: 'outgoing', lastSig: 0 };
    paint();
    try {
      call.pc = newPC(); for (const t of stream.getTracks()) call.pc.addTrack(t, stream);
      await call.pc.setLocalDescription(await call.pc.createOffer());
      await gathered(call.pc);
      if (!call) return;
      await rpc('send_signal', { p_call: call.id, p_kind: 'offer', p_payload: desc(call.pc) });
      loop();
    } catch (e) { await rpc('end_call', { p_call: call?.id }).catch(() => {}); finish('failed'); }
  }

  // ---------- recevoir ----------
  async function pollIncoming(){
    if (call || !F()?.isIn?.()) return;
    try {
      if (ringing) {
        const st = await rpc('call_state', { p_call: ringing.call_id });
        if (st !== 'ringing') { const who = ringing.from_pseudo; ringing = null; stopRing(); endNote = `📞 Appel manqué de <b>${esc(who)}</b>.`; clearTimeout(endTimer); endTimer = setTimeout(() => { endNote = ''; paint(); }, 5000); paint(); }
        return;
      }
      const rows = await rpc('my_incoming_call') || [];
      if (rows[0] && !ringing) { ringing = rows[0]; startRing(); paint(); }
    } catch (e) {}
  }
  async function accept(){
    if (!ringing) return;
    const inc = ringing; stopRing();
    let stream;
    try { stream = await getMic(); } catch (e) { F().toast('🎙 ' + esc(e.message)); return; }
    ringing = null;
    const st = await rpc('answer_call', { p_call: inc.call_id, p_accept: true }).catch(() => 'gone');
    if (st !== 'accepted') { stream.getTracks().forEach(t => t.stop()); endNote = '📞 L’appel n’est plus disponible.'; paint(); setTimeout(() => { endNote = ''; paint(); }, 3000); return; }
    call = { id: inc.call_id, role: 'callee', peer: { id: inc.from_id, pseudo: inc.from_pseudo }, stream, state: 'connecting', lastSig: 0 };
    paint();
    try {
      let offer = null;
      for (let i = 0; i < 30 && !offer && call; i++) {
        const sigs = await rpc('get_signals', { p_call: call.id, p_after: 0 }) || [];
        offer = sigs.find(s => s.kind === 'offer')?.payload || null;
        if (!offer) await new Promise(r => setTimeout(r, 500));
      }
      if (!call) return;
      if (!offer) throw new Error('no offer');
      call.pc = newPC(); for (const t of stream.getTracks()) call.pc.addTrack(t, stream);
      await call.pc.setRemoteDescription(offer);
      await call.pc.setLocalDescription(await call.pc.createAnswer());
      await gathered(call.pc);
      if (!call) return;
      await rpc('send_signal', { p_call: call.id, p_kind: 'answer', p_payload: desc(call.pc) });
      loop();
    } catch (e) { await rpc('end_call', { p_call: call?.id }).catch(() => {}); finish('failed'); }
  }
  async function decline(block){
    if (!ringing) return;
    const inc = ringing; ringing = null; stopRing(); paint();
    await rpc('answer_call', { p_call: inc.call_id, p_accept: false }).catch(() => {});
    if (block && confirm(`Bloquer ${inc.from_pseudo} ?\n\nVous ne serez plus amis et il ne pourra plus t’appeler ni t’écrire.`)) {
      await F().blockUser(inc.from_id).catch(() => {});
      endNote = `🚫 <b>${esc(inc.from_pseudo)}</b> est bloqué.`; paint(); setTimeout(() => { endNote = ''; paint(); }, 4000);
    }
  }
  async function hangup(block){
    if (!call) return;
    const c = call;
    if (block && !confirm(`Raccrocher et bloquer ${c.peer.pseudo} ?\n\nVous ne serez plus amis et il ne pourra plus t’appeler ni t’écrire.`)) return;
    await rpc('end_call', { p_call: c.id }).catch(() => {});
    if (block) await F().blockUser(c.peer.id).catch(() => {});
    finish('hangup', block);
  }

  // ---------- dans le panneau AMIS ----------
  function hook(body, me){
    const slot = body.querySelector('#fVoiceSlot');
    if (slot) {
      slot.innerHTML = `<label class="friend-small"><input type="checkbox" id="fVoice" ${me.voice_ok ? 'checked' : ''}> 🎙 Appels vocaux : j’ai 16 ans ou plus et j’accepte que mes amis m’appellent</label>`;
      document.getElementById('fVoice').onchange = async e => {
        const on = e.target.checked;
        if (on && !confirm('Activer les appels vocaux ?\n\nTu confirmes avoir 16 ans ou plus. Seuls tes amis pourront t’appeler, et tu décroches toujours toi-même. La voix passe directement entre vous deux, rien n’est enregistré.')) { e.target.checked = false; return; }
        try { await rpc('set_voice', { p_on: on }); me.voice_ok = on; F().render(); } catch (err) { e.target.checked = !on; F().toast('❌ ' + esc(err.message)); }
      };
    }
    body.querySelectorAll('.friend-call-slot').forEach(s => {
      const ok = me.voice_ok && s.dataset.voice === '1' && s.dataset.online === '1';
      const why = !me.voice_ok ? 'Active les appels vocaux plus haut' : s.dataset.voice !== '1' ? 'Ton ami n’a pas activé les appels vocaux' : s.dataset.online !== '1' ? 'Ton ami n’est pas en ligne' : 'Appeler';
      s.innerHTML = `<button type="button" class="friend-call" ${ok ? '' : 'disabled'} title="${esc(why)}">📞</button>`;
      s.firstChild.onclick = () => startCall(s.dataset.id, s.dataset.name);
    });
  }
  function init(){
    if (!window.JARVIS_FRIENDS) return setTimeout(init, 300);
    F().onRender(hook);
    setInterval(pollIncoming, window.JARVIS_VOICE_RING_POLL_MS || 3000);
    window.addEventListener('pagehide', () => { if (call) rpc('end_call', { p_call: call.id }).catch(() => {}); });
    F().render();
  }
  window.JARVIS_VOICE = { startCall, accept, hangup, state: () => ({ call: call ? { id: call.id, state: call.state, role: call.role, conn: call.pc?.connectionState } : null, ringing }), pollIncoming };
  init();
})();
