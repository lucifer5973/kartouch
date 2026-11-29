/* Kartouch — pads.js (V72) : une seule manette pour tous les émulateurs.
   Kartouch écrit la configuration manette (disposition Xbox) dans PCSX2, DuckStation et Dolphin, pour 1 à 4 joueurs.
   PPSSPP, Play!, Flycast, Vita3K, xemu et melonDS reconnaissent déjà une manette Xbox tout seuls. */
(function(){
  if(typeof IS_ANDROID!=='undefined' && IS_ANDROID) return;
  const $p=id=>document.getElementById(id);
  const TXT={
    jarvis:a=>`✅ Réglée par Kartouch (${a.players} joueur${a.players>1?'s':''})`,
    pending:()=>'⏳ Sera réglée toute seule au premier lancement',
    custom:()=>'✋ Tes propres réglages (Kartouch ne les touche pas)',
    absent:()=>'— Pas encore installé (sera réglé tout seul)',
    automatic:()=>'✅ Reconnaît ta manette tout seul',
    manual:()=>'⚙ À régler une fois dans l’émulateur'
  };
  function render(st){
    const box=$p('padsList'); if(!box) return;
    if($p('padsPlayers') && st.players) $p('padsPlayers').value=String(st.players);
    const rows=Object.entries(st.engines||{}).sort((a,b)=>(b[1].installed-a[1].installed));
    const web=(navigator.getGamepads?[...navigator.getGamepads()].filter(Boolean).length:0);
    box.innerHTML=`<div class="pad-row"><span>Jeux dans Kartouch (GBA, NES, DS…)</span><span>${web?'✅ Manette vue par le navigateur':'⚠ Le navigateur ne voit pas encore ta manette : appuie sur un bouton'}</span></div>`+
      rows.map(([id,e])=>`<div class="pad-row${e.installed?'':' pad-off'}"><span>${escapeHtml(e.label)}</span><span>${escapeHtml((TXT[e.state]||(()=>e.state))(e))}</span></div>`).join('');
  }
  async function refresh(){
    try{ render(await bridgeGet('/pads')); }
    catch(e){ const box=$p('padsList'); if(box) box.textContent=/Not found|404/.test(e.message)?'Relance start-jarvis-pc.bat pour activer ce réglage.':e.message; }
  }
  window.jarvisPadsRefresh=refresh;
  $p('padsApply')?.addEventListener('click',async()=>{
    const players=Number($p('padsPlayers')?.value||1);
    try{
      const r=await bridgePost('/pads',{players});
      render(r);
      const n=Object.values(r.done||{}).filter(v=>v==='set').length;
      $p('padsInfo').textContent=n?`Manette réglée pour ${players} joueur${players>1?'s':''} dans ${n} émulateur${n>1?'s':''}. Les prochains émulateurs installés seront réglés tout seuls.`:'Aucun émulateur concerné installé pour l’instant : ils seront réglés tout seuls à leur installation.';
      logDiag('MANETTE',`réglée partout (${players} joueur(s))`,'ok');
    }catch(e){ $p('padsInfo').textContent='❌ '+e.message; }
  });
  $p('controllerBtn')?.addEventListener('click',()=>setTimeout(refresh,50));
  // V118 — une manette jamais vue (ou un joueur de plus) : réglée toute seule dans les émulateurs PC.
  // Les réglages faits à la main par le joueur ne sont jamais touchés (état « custom » côté bridge).
  const AUTO='kartouchPadsAuto';
  async function autoSetup(){
    if(!window.JARVIS_BRIDGE_TOKEN || typeof bridgePost!=='function') return null;
    const pads=navigator.getGamepads?[...navigator.getGamepads()].filter(Boolean):[];
    if(!pads.length) return null;
    let seen={ids:[],players:0}; try{ seen=JSON.parse(localStorage.getItem(AUTO)||'')||seen; }catch(e){}
    const players=Math.min(4,Math.max(1,pads.length));
    const fresh=pads.some(p=>!seen.ids.includes(p.id));
    if(!fresh && players<=seen.players) return null;
    try{
      const r=await bridgePost('/pads',{players:Math.max(players,seen.players||1),auto:true});
      seen={ids:[...new Set([...seen.ids,...pads.map(p=>p.id)])],players:Math.max(players,seen.players||0)};
      try{ localStorage.setItem(AUTO,JSON.stringify(seen)); }catch(e){}
      const n=Object.values(r.done||{}).filter(v=>v==='set').length;
      if(typeof logDiag==='function') logDiag('MANETTE',`réglée toute seule (${seen.players} joueur(s), ${n} émulateur(s))`,'ok');
      if(n && typeof setMessage==='function') setMessage(window.KT?KT.t('pad_auto'):'🎮 Manette réglée','ok');
      return r;
    }catch(e){ return null; }
  }
  window.jarvisPadsAuto=autoSetup;
  window.addEventListener('gamepadconnected',()=>{ if($p('controllerModal')?.classList.contains('open')) refresh(); setTimeout(autoSetup,400); });
  // Manette déjà branchée à l'ouverture : vue au premier appui, quand le bridge est prêt.
  let tries=0; const wait=setInterval(()=>{ if(window.JARVIS_BRIDGE_TOKEN || ++tries>40){ clearInterval(wait); autoSetup(); } },500);
})();
