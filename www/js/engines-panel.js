/* ===== V50 : panneau POWER ENGINES ===== */
(function(){
  const $e=id=>document.getElementById(id);
  const modal=$e('enginesModal'); if(!modal) return;
  const statusBox=$e('engineStatus'), grid=$e('engineGrid');
  async function renderAndroid(){
    statusBox.textContent='Recherche des émulateurs installés…';
    const st=await refreshBridge(true);
    if(!st.connected){ statusBox.textContent='❌ '+st.error; grid.innerHTML=''; return; }
    // V124 — 3DS / Wii U : affichés seulement si le joueur a installé l'émulateur lui-même.
    const ids=Object.keys(ENGINE_INFO).filter(id=>!SELF_INSTALL.has(id)||st.engines[id]?.ok);
    const n=ids.filter(id=>st.engines[id]?.ok).length;
    const embedded=[...new Set(Object.entries(st.cores||{}).filter(([,v])=>v).map(([c])=>CORE_SYSTEMS[c]||c))];
    statusBox.innerHTML=`📱 <b>Intégré à Kartouch</b> (aucune app à installer) : ${embedded.length?escapeHtml(embedded.join(' · ')):'aucun cœur inclus dans cette version'}<br>
      Émulateurs externes trouvés : <b>${n}</b> (utilisés pour les consoles non intégrées).<br>
      <button type="button" id="androidAddFolder">📁 AJOUTER MON DOSSIER DE JEUX</button> <button type="button" id="androidBios">💾 IMPORTER UN BIOS</button>`;
    grid.innerHTML=ids.map(id=>{const i=ENGINE_INFO[id],e=st.engines[id]||{};
      const state=ANDROID_UNSUPPORTED.has(id)?'○ PC UNIQUEMENT':(e.ok?'● '+escapeHtml(e.label||'INSTALLÉ'):'○ NON INSTALLÉ');
      return `<div class="engine-card ${e.ok?'ready':''}"><h3>${escapeHtml(i.system)}</h3><div class="engine-state">${state}</div>
      ${!e.ok&&SELF_INSTALL.has(id)?`<p>Non fourni par Kartouch : lancé si tu l'installes toi-même.</p>`:''}${!e.ok&&!ANDROID_UNSUPPORTED.has(id)&&!SELF_INSTALL.has(id)?`<p>Suggestion : ${escapeHtml(ANDROID_SUGGEST[id]||i.label)}</p><button data-store="${id}">▶ INSTALLER DEPUIS LE PLAY STORE</button>`:''}</div>`}).join('');
    grid.querySelectorAll('[data-store]').forEach(b=>b.onclick=()=>AndroidLauncher().openStore({engine:b.dataset.store}));
    $e('androidAddFolder').onclick=addAndroidFolder;
    $e('androidBios').onclick=async()=>{ try{ const r=await AndroidLauncher().importBios(); statusBox.insertAdjacentHTML('beforeend',`<br>✅ ${r.copied} fichier(s) BIOS importé(s)${r.names?.length?' : '+escapeHtml(r.names.join(', ')):''}.`); }catch(err){ statusBox.insertAdjacentHTML('beforeend','<br>❌ '+escapeHtml(err.message||String(err))); } };
  }
  // Ajoute à la bibliothèque tous les jeux d'un dossier du téléphone (sans rien copier).
  async function addAndroidFolder(){
    try{
      const pick=await AndroidLauncher().pickFolder(); if(!pick.treeUri) return;
      statusBox.textContent='Analyse du dossier…';
      const {files=[]}=await AndroidLauncher().scanFolder({treeUri:pick.treeUri});
      // Un jeu = son fichier principal (le .cue plutôt que ses .bin, le .m3u plutôt que ses disques…)
      const byDir={};
      for(const f of files){ const d=f.path.split('/').slice(0,-1).join('/'); (byDir[d]=byDir[d]||[]).push(f); }
      const games=[];
      for(const list of Object.values(byDir)){
        const names=list.map(f=>f.name), refs=new Set();
        const hasDesc=names.some(n=>['cue','gdi','m3u','ccd'].includes(extOf(n)));
        for(const f of list){
          const e=extOf(f.name);
          if(!(MAIN_PRIORITY[e]||cores[e])) continue;
          if(hasDesc && ['bin','img','sub','raw'].includes(e)) continue;
          if(['zip','7z'].includes(e) && f.size>=NATIVE_MIN_BYTES) continue;
          games.push(f);
        }
      }
      let added=0;
      for(const f of games){
        const id='android:'+f.uri; if(await dbGet(id)) continue;
        const e=extOf(f.name);
        const dir=f.path.split('/').slice(0,-1).join('/');
        const siblings=['cue','gdi','m3u','ccd'].includes(e)?(byDir[dir]||[]).filter(x=>x!==f && ['bin','img','sub','raw','cue','chd','iso','pbp'].includes(extOf(x.name))).slice(0,40).map(x=>({uri:x.uri,name:x.name,size:x.size})):[];
        await dbPut({id,name:f.name,size:f.size,type:'application/octet-stream',system:(EXT_ENGINE[e]?.system)||(systemNames[e])||e.toUpperCase(),ext:e,androidFile:{uri:f.uri,name:f.name,size:f.size},siblings,data:null,lastPlayed:0,totalTime:0,favorite:false,addedAt:Date.now()});
        added++;
      }
      libraryGames=await dbAll(); renderLibrary(); renderStats();
      statusBox.innerHTML=`✅ ${added} jeu(x) ajouté(s) à la bibliothèque (${games.length} trouvé(s)). Rien n’a été copié : les jeux restent dans ton dossier.`;
    }catch(err){ statusBox.textContent='❌ '+(err.message||err); }
  }
  async function render(force){
    if(IS_ANDROID) return renderAndroid();
    statusBox.textContent='Analyse du PC…';
    const st=await refreshBridge(force);
    if(!st.connected){
      statusBox.innerHTML='❌ Desktop Bridge non connecté : '+escapeHtml(st.error)+'<br>Ferme cet onglet et lance <b>start-jarvis-pc.bat</b>.';
      grid.innerHTML=''; return;
    }
    const ids=Object.keys(ENGINE_INFO);
    const n=ids.filter(id=>st.engines[id]?.ok).length;
    statusBox.innerHTML=`✅ Bridge connecté — <b>${n}/${ids.length}</b> émulateurs trouvés.<br>Jeux copiés dans : <b>${escapeHtml(st.gamesDir)}</b><br>Émulateur installé ailleurs ? Indique le chemin de son .exe dans <b>${escapeHtml(st.enginesJson)}</b> puis clique ⚡ DÉTECTER.`;
    grid.innerHTML=ids.map(id=>{const i=ENGINE_INFO[id],e=st.engines[id]||{};return `<div class="engine-card ${e.ok?'ready':''}">
      <h3>${escapeHtml(i.label)} — ${escapeHtml(i.system)}</h3>
      <div class="engine-state">${e.ok?'● INSTALLÉ':'○ NON TROUVÉ'}</div>
      <p>${e.ok?escapeHtml(e.path):'<a href="'+i.url+'" target="_blank" rel="noopener">Télécharger '+escapeHtml(i.label)+'</a> · ou dossier engines\\'+id+'\\'}</p>
      ${e.ok?`<button data-engine-launch="${id}">▶ LANCER LE CHEMIN CI-DESSUS</button>`:''}
    </div>`}).join('');
    grid.querySelectorAll('[data-engine-launch]').forEach(b=>b.onclick=async()=>{
      const rom=($e('engineRomPath').value||'').trim().replace(/^"|"$/g,'');
      if(!rom){ statusBox.textContent='Colle d’abord le chemin complet du jeu (clic droit sur le fichier → Copier en tant que chemin d’accès).'; return; }
      try{ const r=await bridgePost('/launch',{engine:b.dataset.engineLaunch,rom,hd:window.jarvisNativeHd?.()||1}); statusBox.textContent='✅ '+r.message; }
      catch(err){ statusBox.textContent='❌ '+err.message; }
    });
  }
  const open=()=>{modal.classList.add('open');render(true)};
  const btn=$e('enginesBtn'); if(btn) btn.addEventListener('click',open);
  $e('closeEngines').onclick=()=>modal.classList.remove('open');
  $e('engineDetect').onclick=()=>render(true);
  $e('engineBridgeTest').onclick=()=>render(true);
  if(IS_ANDROID){
    // Sur téléphone : pas de chemin Windows, et LOAD ROM passe par le sélecteur Android.
    const pathInput=$e('engineRomPath'); if(pathInput) pathInput.style.display='none';
    const inp=$e('rom');
    if(inp) inp.addEventListener('click',async ev=>{
      ev.preventDefault();
      try{
        const r=await AndroidLauncher().pickFiles({multiple:true});
        const fl=(r.files||[]).map(makeAndroidFile);
        if(fl.length) startRom(fl[0],fl);
      }catch(err){ setMessage('❌ '+escapeHtml(err.message||String(err)),'err'); }
    });
  }
  $e('engineAuto').onclick=()=>{statusBox.innerHTML=`<b>Règles de routage Kartouch</b><br>
    • PSP (.iso, .cso, .pbp) → PPSSPP · PS2 (.iso, .chd) → PCSX2 · GameCube/Wii (.iso, .rvz, .wbfs, .gcz…) → Dolphin<br>
    • Wii U (.wud, .wux, .wua, .rpx) → Cemu · Xbox (.iso) → xemu · Xbox 360 (.iso, .xex) → Xenia · 3DS → Azahar · Vita (.vpk) → Vita3K · Dreamcast (.gdi, .cdi, .chd) → Flycast<br>
    • PS1 (.cue+.bin, .chd, .pbp, .m3u) → DuckStation dès ${NATIVE_MIN_BYTES/1048576} Mo, sinon navigateur<br>
    • ZIP/7Z de plus de ${NATIVE_MIN_BYTES/1048576} Mo → décompressés par le PC · petits jeux rétro (NES, SNES, GBA, N64, DS…) → navigateur<br>
    • Le système est reconnu en lisant le contenu du jeu ; chaque jeu n’est copié qu’une fois.`;};
})();
