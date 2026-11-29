/* Kartouch — inbox.js (V71) : ce que tu télécharges arrive tout seul dans Kartouch.
   - Jeux : un jeu terminé dans tes Téléchargements (ou le dossier choisi dans Chrome / Edge, ou « JEUX A AJOUTER »)
     est reconnu, déplacé dans le dossier games\ de Kartouch et ajouté à la bibliothèque, prêt à jouer.
     Ce qui n'est pas reconnu comme un jeu n'est jamais déplacé.
   - Mises à jour : un fichier JARVIS_Vxx.zip plus récent est proposé ; un clic l'installe et Kartouch redémarre. */
(function(){
  if(typeof IS_ANDROID!=='undefined' && IS_ANDROID) return;
  const $i=id=>document.getElementById(id);
  const autoOn=()=>{ try{ return localStorage.getItem('jarvisInboxAuto')!=='0'; }catch(e){ return true; } };
  let busy=false, dead=false, oldAsked=false;
  const offeredUpdates=new Set(), failedAt=new Map();
  let lastFolders=[];

  // ---------- petite notification en bas à droite ----------
  function toast(html, buttons=[], ms=12000){
    let box=$i('inboxToasts');
    if(!box){ box=document.createElement('div'); box.id='inboxToasts'; box.className='inbox-toasts'; document.body.appendChild(box); }
    const t=document.createElement('div'); t.className='inbox-toast';
    t.innerHTML=`<div>${html}</div>`;
    const bar=document.createElement('div'); bar.className='inbox-toast-actions';
    for(const b of buttons){ const el=document.createElement('button'); el.type='button'; el.textContent=b.label; el.onclick=async()=>{ t.remove(); await b.run(); }; bar.appendChild(el); }
    const close=document.createElement('button'); close.type='button'; close.textContent='✕'; close.onclick=()=>t.remove(); bar.appendChild(close);
    t.appendChild(bar); box.appendChild(t);
    if(ms) setTimeout(()=>t.remove(), ms);
    return t;
  }

  // ---------- lecture d'un fichier encore dans le dossier de téléchargement ----------
  async function inboxReader(it, ref){
    const q=`/inbox/peek?id=${encodeURIComponent(it.id)}`+(ref!=null?`&ref=${ref}`:'');
    const first=await bridgeGet(q+'&offset=0&length=0');
    return { size:first.size, name:ref!=null?it.refs[ref]:it.name, async read(off,len){
      if(off<0 || off>=first.size) return new Uint8Array(0);
      const r=await bridgeGet(q+'&offset='+off+'&length='+Math.min(len,65536));
      return Uint8Array.from(atob(r.data), c=>c.charCodeAt(0));
    }};
  }
  // Identification sans fenêtre de question (si Kartouch hésite, le fichier n'est pas touché).
  async function identifyQuiet(reader, dataReader){
    window.JARVIS_QUIET_IDENTIFY=true;
    try{ return await identifyGame(reader, dataReader); } catch(e){ return null; } finally{ window.JARVIS_QUIET_IDENTIFY=false; }
  }
  async function rawStored(rel){
    const r=await fetch(BRIDGE_URL+'/stored-raw?path='+encodeURIComponent(rel),{headers:{'X-Jarvis-Token':window.JARVIS_BRIDGE_TOKEN},cache:'no-store'});
    if(!r.ok) throw new Error('lecture impossible ('+r.status+')');
    return await r.arrayBuffer();
  }
  window.jarvisRawStored=rawStored;

  // Ajout à la bibliothèque : petits jeux (GBA, NES, DS…) dans la bibliothèque du navigateur, les autres
  // restent dans games\ et se lancent avec l'émulateur PC, comme un jeu chargé avec LOAD ROM.
  async function addToLib(rel, size, id){
    id=await adaptPs2(id);
    const name=baseOf(rel), ext=extOf(rel), keep=currentGameId;
    let g;
    const dsIn=id.engine==='melonds' && size<=DS_WEB_MAX && localStorage.getItem('jarvisDsNative')!=='1';
    if(id.web && (size<NATIVE_MIN_BYTES || !id.engine || dsIn) && !['cue','gdi','m3u','ccd'].includes(ext)){
      const f=new File([await rawStored(rel)], name, {type:'application/octet-stream'});
      g=await addToLibrary(f);
    }else{
      g=await addToLibrary({native:true,name,size,system:id.system,engine:id.engine,path:rel,ext});
    }
    currentGameId=keep;
    return g;
  }
  async function playLib(g){
    if(!g) return;
    currentGameId=g.id;
    if(g.native) return launchStoredGame(g);
    const f=await gameFile(g); if(f) await startRom(f);
  }

  async function importItem(it){
    const t0=failedAt.get(it.id); if(t0 && Date.now()-t0<60000) return;
    try{
      let id=null;
      if(it.kind==='file'){
        const reader=await inboxReader(it);
        const dataReader=(extOf(it.name)==='cue' && it.refs?.length)?await inboxReader(it,0).catch(()=>null):null;
        id=await identifyQuiet(reader, dataReader);
        if(!id){ await bridgePost('/inbox/ignore',{id:it.id}); logDiag('TÉLÉCHARGEMENTS',`${it.name} : pas un jeu reconnu, laissé à sa place`,'info'); return; }
      }
      const t=await bridgePost('/inbox/take',{id:it.id});
      let main=t.path, size=t.size;
      if(it.kind==='archive'){
        const ex=await bridgePost('/extract',{path:t.path,size:t.size});
        main=pickMain([].concat(ex.files||[]));
        if(!main) throw new Error('aucun jeu dans l’archive');
        const reader=await storedReader(main); size=reader.size;
        let dataReader=null;
        if(extOf(main)==='cue'){
          const first=referencedFiles(asciiAt(await reader.read(0,65536),0,65536),'cue')[0];
          const dir=main.split('/').slice(0,-1).join('/');
          if(first) dataReader=await storedReader((dir?dir+'/':'')+first).catch(()=>null);
        }
        id=await identifyQuiet(reader, dataReader);
        if(!id){ toast(`📥 <b>${escapeHtml(it.name)}</b> est rangé dans le dossier games de Kartouch, mais sa console n'a pas été reconnue. Lance-le avec LOAD ROM.`); return; }
      }
      const g=await addToLib(main, size, id);
      logDiag('TÉLÉCHARGEMENTS',`${baseOf(main)} (${id.system}) ajouté à la bibliothèque depuis ${t.from}`,'ok');
      // V99 — le fichier a été DÉPLACÉ : on dit où il est, avec un bouton pour l'ouvrir.
      const where=[gamesDir||'games',...main.split('/').slice(0,-1)].join('\\');
      toast(`📥 Nouveau jeu dans ta bibliothèque : <b>${escapeHtml(baseOf(main))}</b> <small>(${escapeHtml(id.system)})</small><br><small>Le fichier a été déplacé de ${escapeHtml(t.from||'tes Téléchargements')} vers <b>${escapeHtml(where)}</b>.</small>`,[{label:'▶ JOUER',run:()=>playLib(g)},{label:'📂 OÙ EST-IL ?',run:()=>bridgePost('/open-folder',{what:'game',path:main}).catch(e=>setMessage('❌ '+escapeHtml(e.message),'err'))}],25000);
    }catch(e){
      failedAt.set(it.id, Date.now());
      logDiag('TÉLÉCHARGEMENTS',`${it.name} : ${e.message||e}`,'warn');
    }
  }

  // ---------- mise à jour de Kartouch ----------
  async function waitAndReload(){
    await new Promise(r=>setTimeout(r,1500));
    for(let i=0;i<60;i++){
      try{ const r=await fetch(BRIDGE_URL+'/health',{cache:'no-store'}); if(r.ok){ location.reload(); return; } }catch(e){}
      await new Promise(r=>setTimeout(r,500));
    }
    setMessage('⚠ Kartouch a été mis à jour mais ne redémarre pas tout seul : relance <b>start-jarvis-pc.bat</b>.','warn');
  }
  window.jarvisApplyUpdate=async function(u){
    setStatus('Mise à jour…','warn');
    setMessage(`⬆ Installation de <b>Kartouch V${escapeHtml(u.version)}</b>… Tes jeux, émulateurs et sauvegardes sont gardés.`,'warn');
    try{
      const r=await bridgePost('/update/apply',{id:u.id});
      logDiag('MISE À JOUR',`V${r.from} → V${r.to} : ${r.changed} fichier(s) mis à jour. Ancienne version gardée dans _backup.`,'ok');
      setMessage(`✅ Kartouch V${escapeHtml(r.to)} installé (${r.changed} fichier(s)). Redémarrage…`,'ok');
      await waitAndReload();
    }catch(e){
      setStatus('Mise à jour impossible','err');
      setMessage('❌ Mise à jour non installée : '+escapeHtml(e.message||String(e))+'<br>Ta version actuelle n’a pas été modifiée.','err');
    }
  };
  // V118 — mises à jour toutes seules : installées dès que le joueur n'est pas en pleine partie
  // (réglable : ⚙ Réglages → Mode console). Tes jeux, émulateurs et sauvegardes sont gardés.
  const autoUpdateOn=()=>{ try{ return localStorage.getItem('kartouchAutoUpdate')!=='0'; }catch(e){ return true; } };
  const playing=()=>typeof emulatorStarted!=='undefined' && !!emulatorStarted;
  let pendingAuto=null;
  function autoUpdate(u){
    pendingAuto=u;
    const go=()=>{ if(!pendingAuto) return; if(playing()) return setTimeout(go,5000); const x=pendingAuto; pendingAuto=null;
      toast(`⬆ <b>Kartouch V${escapeHtml(x.version)}</b> : installation automatique…<br><small>Tes jeux, émulateurs et sauvegardes sont gardés.</small>`,[],8000);
      window.jarvisApplyUpdate(x); };
    go();
  }
  window.jarvisAutoUpdate=autoUpdate;
  function offerUpdate(u){
    if(autoUpdateOn()) return autoUpdate(u);
    toast(`⬆ <b>Nouvelle version : Kartouch V${escapeHtml(u.version)}</b><br><small>Trouvée dans ${escapeHtml(u.folder)}. Tes jeux, émulateurs et sauvegardes sont gardés.</small>`,
      [{label:'⬆ INSTALLER',run:()=>window.jarvisApplyUpdate(u)},{label:'PLUS TARD',run:async()=>{}}], 0);
  }

  // ---------- jeux déjà présents avant la mise en route : on demande une fois ----------
  function offerOld(items){
    oldAsked=true;
    const names=items.slice(0,4).map(i=>escapeHtml(i.name)).join(', ')+(items.length>4?'…':'');
    toast(`📥 J'ai trouvé <b>${items.length}</b> fichier(s) de jeu déjà dans tes téléchargements : ${names}<br><small>Les ajouter à Kartouch ? Ils seront déplacés dans le dossier games de Kartouch.</small>`,
      [{label:'📥 LES AJOUTER',run:async()=>{ for(const it of items) await importItem(it); }},
       {label:'NON',run:async()=>{ for(const it of items) await bridgePost('/inbox/ignore',{id:it.id}).catch(()=>{}); }}], 0);
  }

  let gamesDir='';
  function renderFolders(){
    const box=$i('inboxFolders'); if(!box) return;
    // V100 — dossier de jeux permanent, le même pour toutes les versions de Kartouch.
    const home=gamesDir?`🎮 <b>Tes jeux</b> (le même dossier pour toutes les versions, jamais vidé par Kartouch) :<br>${escapeHtml(gamesDir)} <button type="button" onclick="bridgePost('/open-folder',{what:'games'}).catch(()=>{})">📂 OUVRIR</button><br><br>`:'';
    box.innerHTML=home+(lastFolders.length?'Dossiers surveillés :<br>'+lastFolders.map(f=>'• '+escapeHtml(f)).join('<br>'):'—');
  }
  function announceGather(g){
    if(!g || g.running || !g.moved) return;
    const key='jarvisGamesGatherSeen'; let seen=0; try{ seen=Number(localStorage.getItem(key)||0); }catch(e){}
    if(seen>=g.at) return;
    try{ localStorage.setItem(key,String(g.at)); }catch(e){}
    logDiag('JEUX',`${g.moved} fichier(s) de jeu rangé(s) dans ${gamesDir}`,'ok');
    toast(`🎮 Tes jeux des anciennes versions de Kartouch sont maintenant rangés au même endroit, pour toutes les versions :<br><b>${escapeHtml(gamesDir)}</b><br><small>${g.moved} fichier(s) rangé(s). Kartouch n’y efface jamais rien tout seul.</small>`,[{label:'📂 OUVRIR',run:()=>bridgePost('/open-folder',{what:'games'}).catch(()=>{})}],30000);
  }

  async function tick(){
    if(dead||busy||!window.JARVIS_BRIDGE_TOKEN) return;
    busy=true;
    try{
      const r=await bridgeGet('/inbox');
      lastFolders=r.folders||[]; if(r.gamesDir) gamesDir=window.JARVIS_GAMES_DIR=r.gamesDir; renderFolders(); announceGather(r.gamesGather);
      if(r.update && !offeredUpdates.has(r.update.id)){ offeredUpdates.add(r.update.id); offerUpdate(r.update); }
      if(autoOn()){
        const fresh=(r.items||[]).filter(i=>!i.old), old=(r.items||[]).filter(i=>i.old);
        for(const it of fresh) await importItem(it);
        if(old.length && !oldAsked) offerOld(old);
      }
    }catch(e){
      // Ancien bridge (PowerShell, ou avant la V71) : la fonction n'existe pas, on n'insiste pas.
      if(/Not found|404/i.test(e.message||'')) dead=true;
    }finally{ busy=false; }
  }
  window.jarvisInboxTick=tick;
  setTimeout(tick,2500);
  setInterval(tick,5000);

  // ---------- réglages ----------
  const box=$i('inboxAuto');
  if(box){
    box.checked=autoOn();
    box.addEventListener('change',()=>{ try{ localStorage.setItem('jarvisInboxAuto',box.checked?'1':'0'); }catch(e){} });
  }
  $i('inboxOpen')?.addEventListener('click',async()=>{
    try{ await bridgePost('/open-folder',{what:'inbox'}); }catch(e){ setMessage('❌ '+escapeHtml(e.message),'err'); }
  });
})();
