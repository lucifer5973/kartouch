/* Kartouch — launch.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* V59 — Nintendo DS : le stylet suit exactement la souris.
   Par défaut, le cœur DeSmuME utilise une souris « relative » avec son propre curseur : il se décale de la vraie
   souris et le clic tombe à côté. En mode « touch », le cœur prend la position réelle du pointeur (absolue).
   Le verrouillage du pointeur (qui cache la souris et fige sa position) est désactivé pour ces cœurs. */
const DS_CORES=new Set(['desmume','desmume2015','melonds']);
const isDsCore=core=>DS_CORES.has(core);
// Mode fluide (V63, activé par défaut) : le cœur n'affiche qu'une image sur deux (desmume_frameskip = 1).
// Le jeu tourne toujours à pleine vitesse, mais l'ordinateur a deux fois moins d'images à dessiner :
// le son, calculé en même temps, n'est plus interrompu. Contours 3D (edgemark) coupés : effet léger, coût réel.
const dsSmooth=()=>{ try{ return localStorage.getItem('jarvisDsSmooth')!=='0'; }catch(e){ return true; } };
function dsTouchOptions(core){
  if(!isDsCore(core)) return {};
  return {desmume_pointer_mouse:'enabled',desmume_pointer_type:'touch',
    desmume_frameskip:dsSmooth()?'1':'0',desmume_gfx_edgemark:dsSmooth()?'disabled':'enabled'};
}
// Les réglages déjà enregistrés par EmulatorJS l'emportent sur les valeurs par défaut : on force donc aussi
// l'option une fois le jeu démarré (même nom de méthode dans EmulatorJS 4.x).
function applyDsTouch(core){
  if(!isDsCore(core)) return;
  const emu=window.EJS_emulator; if(!emu) return;
  for(const [k,v] of Object.entries(dsTouchOptions(core))){
    try{ if(typeof emu.changeSettingOption==='function') emu.changeSettingOption(k,v); }catch(e){}
    try{ emu.gameManager?.setVariable?.(k,v); }catch(e){}
  }
  try{ if(document.pointerLockElement) document.exitPointerLock(); }catch(e){}
}
(function(){
  const proto=window.Element?.prototype; const orig=proto?.requestPointerLock;
  if(!orig) return;
  proto.requestPointerLock=function(...a){
    if(window.__jarvisNoPointerLock) return Promise.resolve();
    return orig.apply(this,a);
  };
})();

async function startRom(inputFile, allFiles){
  if(!inputFile) return null;
  // V115 — un jeu qu'on vient de quitter finit d'être rangé avant d'en lancer un autre.
  try{ if(window.__kartouchQuitting) await window.__kartouchQuitting; }catch(e){}
  const files=(allFiles&&allFiles.length)?Array.from(allFiles):[inputFile];
  const plan=await planLaunch(files);
  if(!plan) return null;
  if(plan.mode==='native') return await runNativePlan(plan);
  if(plan.mode==='embedded') return await runEmbeddedPlan(plan);

  // ---- Lancement dans le navigateur (EmulatorJS) ----
  if(plan.main && plan.main.android){
    if(plan.main.size>NATIVE_MIN_BYTES){ setStatus('Trop volumineux','err'); setMessage('❌ Ce jeu est trop gros pour le navigateur intégré : installe l’émulateur de la console.','err'); return null; }
    try{
      plan.main=await androidToBrowserFile(plan.main);
      if(plan.extraFiles) plan.extraFiles=await Promise.all(plan.extraFiles.map(f=>f.android?androidToBrowserFile(f):f));
    }catch(e){ setStatus('Lecture impossible','err'); setMessage('❌ '+escapeHtml(e.message||String(e)),'err'); return null; }
  }
  let prepared;
  if(plan.extraFiles && plan.extraFiles.length){
    // .cue + .bin sélectionnés ensemble : les pistes sont fournies à côté du .cue.
    const externalFiles={};
    for(const f of plan.extraFiles) externalFiles['/'+f.name]=URL.createObjectURL(f);
    prepared={file:plan.main,launchName:plan.main.name,launchExt:extOf(plan.main.name),externalFiles};
  }else{
    prepared=await unwrapRomArchive(plan.main);
  }
  if(!prepared) return null;

  const file=prepared.file;
  const ext=(prepared.launchExt || file.name.split('.').pop()).toLowerCase();
  let core=prepared.dos?'dosbox_pure':(plan.webCore||cores[ext]);
  let detectedSystem=plan.id?.system||'';
  // Jeu extrait d'un petit ZIP : on refait l'identification (une ISO PSP dans un ZIP part aussi sur le PC).
  if(prepared.sourceArchive && !Object.keys(prepared.externalFiles||{}).length){
    const p2=await planLaunch([file]);
    if(!p2) return null;
    if(p2.mode==='native') return await runNativePlan(p2);
    if(p2.mode==='embedded') return await runEmbeddedPlan(p2);
    core=p2.webCore||core;
    detectedSystem=p2.id?.system||detectedSystem;
  }
  if(core==='pcsx_rearmed' && file.size>WEB_MAX_PS1_BYTES){
    setStatus('Image non PS1','err');
    setMessage('❌ <b>'+escapeHtml(file.name)+'</b> ('+fmtSize(file.size)+') est trop volumineux pour un jeu PlayStation 1 dans le navigateur.','err');
    return null;
  }
  if(!core){
    setStatus("Format inconnu","err");
    setMessage("❌ Extension non prise en charge : <b>."+escapeHtml(ext)+"</b>","err");
    return null;
  }

  const boot=++emulatorBootToken;
  window.__jarvisAudioTag=true;
  currentFile=file;
  reloadBtn.disabled=false;
  if(currentBlobUrl){try{URL.revokeObjectURL(currentBlobUrl)}catch(e){} currentBlobUrl=null;}
  if(currentParentBlobUrl){try{URL.revokeObjectURL(currentParentBlobUrl)}catch(e){} currentParentBlobUrl=null;}

  // Release old external file object URLs created for a previous disc set.
  if(window.__JARVIS_EXTERNAL_URLS){
    for(const u of window.__JARVIS_EXTERNAL_URLS){try{URL.revokeObjectURL(u)}catch(e){}}
  }
  window.__JARVIS_EXTERNAL_URLS=[];

  await stopOldEmulator();
  if(boot!==emulatorBootToken) return;
  clearScreen();

  window.EJS_player="#screen";
  window.EJS_core=core;
  await resolveEmulatorData();
  if(boot!==emulatorBootToken) return;
  window.EJS_pathtodata=DATA;
  window.EJS_language=window.KT?KT.ejsLanguage():"fr-FR";
  window.EJS_disableAutoLang=true;
  window.EJS_startOnLoaded=true;
  window.EJS_volume=0.75;
  window.EJS_noAutoFocus=false;
  window.EJS_askBeforeExit=false;
  window.EJS_controlScheme=core;
  window.EJS_defaultOptions={...(window.EJS_defaultOptions||{}),...(window.jarvisSpeedOptions?window.jarvisSpeedOptions(core):{}),...(window.jarvisVisualsOptions?window.jarvisVisualsOptions(core):{}),"save-state-location":"browser","save-state-on-exit":false,...dsTouchOptions(core)};
  window.__jarvisNoPointerLock=isDsCore(core);

  // EJS_gameUrl doit être une URL (texte), comme dans la documentation d'EmulatorJS.
  // V52.2 : retour à l'URL blob: — la version « stable » du CDN refuse un objet File
  // (« Unsupported data type »). Le vrai nom du fichier passe par EJS_gameName.
  const launchName=prepared.launchName || file.name;
  const sourceBlob=prepared.gameBlob || file;
  currentBlobUrl=URL.createObjectURL(sourceBlob);
  window.EJS_gameUrl=currentBlobUrl;
  logDiag('ROM',`Cœur web ${core} — fichier ${launchName} (${(file.size/1048576).toFixed(1)} Mo)`,'info');
  setMessage('⏳ Démarrage de <b>'+escapeHtml(core)+'</b> avec <b>'+escapeHtml(launchName)+'</b> ('+(file.size/1048576).toFixed(1)+' Mo)…','warn');
  window.EJS_gameName=launchName;
  window.EJS_gameParentUrl="";
  if(prepared.externalFiles && Object.keys(prepared.externalFiles).length){
    window.EJS_externalFiles=prepared.externalFiles;
    window.__JARVIS_EXTERNAL_URLS=Object.values(prepared.externalFiles);
  }else{
    window.EJS_externalFiles={};
  }
  window.EJS_disableCue=false;
  window.EJS_gameID=Math.abs(hashString((prepared.sourceArchive||file.name)+":"+file.size+":"+file.lastModified))||1;
  window.EJS_browserMode="desktop";
  window.EJS_forceLegacyCores=false;
  window.EJS_DEBUG_XX=false;
  window.EJS_Buttons={...(window.EJS_Buttons||{}),cheat:{displayName:"CHEATS"}};
  // V101 — codes de triche seulement pour la bonne version du jeu (lue dans la ROM), et aucun code resté coché.
  window.__jarvisGbaCode=core==='mgba'?await gbaGameCode(sourceBlob):'';
  const detectedCheats=cheatsForGame(launchName, window.__jarvisGbaCode);
  window.__jarvisGameCheats=detectedCheats;
  const unchecked=clearSavedEjsCheats();
  if(unchecked) logDiag('CHEATS',`${unchecked} code(s) de triche resté(s) coché(s) dans EmulatorJS : décoché(s)`,'warn');
  if(boot!==emulatorBootToken) return;
  window.EJS_cheats=detectedCheats.map(c=>[String(c.name||"Cheat"),String(c.code||"").trim()]).filter(c=>c[1]);

  window.EJS_ready=function(){
    if(boot!==emulatorBootToken)return;
    setMessage("⏳ Moteur EmulatorJS prêt. Démarrage de la ROM…","warn");
  };
  window.EJS_onGameStart=function(){
    if(boot!==emulatorBootToken)return;
    emulatorStarted=true;setGamingPerformance(true);overlay.classList.add("hidden");setStatus("En jeu","ok");
    try{window.KARTOUCH_FRAME?.start(launchName);}catch(e){} // V132 : la console autour du jeu
    setMessage("✅ ROM chargée. Utilise le clavier ou une manette compatible.","ok");
    try{screen.setAttribute("tabindex","-1");screen.focus({preventScroll:true});}catch(e){}
    try{document.querySelector("#screen canvas")?.focus?.();}catch(e){}
    applyDsTouch(core);
    try{const v=window.jarvisVisualsOnStart?.();if(v?.applied?.length)logDiag("GRAPHICS","Filtre / HD : "+v.applied.join(", "),"ok");}catch(e){}
    updateGameCenter();updateSaveSlots();
    try{window.jarvisAutoCover?.();}catch(e){}
    try{window.jarvisRememberSaveBase?.();}catch(e){}
    setTimeout(()=>{if(boot!==emulatorBootToken||!emulatorStarted)return;startPlayClock();if($("autoFullscreen")?.checked)try{$("fs").click()}catch(e){}logDiag("STATE","Reprise automatique désactivée pour éviter les blocages de progression","ok");},250);
  };
  window.EJS_onExit=function(){
    if(boot!==emulatorBootToken)return;
    try{window.KARTOUCH_FRAME?.stop();}catch(e){}
    closeGameAudio();setHomeMode(true);renderHome();emulatorStarted=false;setGamingPerformance(false);setStatus("Prêt","warn");setMessage("Émulateur arrêté. Tu peux choisir un autre jeu.");
  };

  setStatus("Chargement…","warn");
  setMessage("⏳ Chargement de <b>"+escapeHtml(prepared.launchName||file.name)+"</b>"+(detectedSystem?" — <b>"+escapeHtml(detectedSystem)+"</b>":"")+" avec le cœur <b>"+core+"</b>…");
  try{
    await loadLoader();
    if(boot!==emulatorBootToken)return;
    setTimeout(()=>{
      if(boot!==emulatorBootToken||emulatorStarted)return;
      if(window.EJS_emulator){setMessage("⏳ Le cœur est chargé mais le jeu n'est pas encore démarré…","warn");logDiag("EMULATOR","Instance créée, attente du démarrage du contenu…","warn");}
      else{setStatus("Erreur","err");setMessage("❌ EmulatorJS n'a pas créé son instance. Consulte F12 > Console pour le détail.","err");logDiag("EMULATOR","Instance EmulatorJS absente après chargement du loader","err");}
    },8000);
  }catch(err){console.error(err);setStatus("Erreur","err");setMessage("❌ "+escapeHtml(err.message||String(err)),"err");logDiag("EMULATOR",err.message||String(err),"err");return null;}
  return currentFile;
}
function hashString(s){
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}



reloadBtn.addEventListener("click", ()=>{
  if(currentFile) startRom(currentFile);
});

$("fs").addEventListener("click", async ()=>{
  try{
    if(!document.fullscreenElement) await game.requestFullscreen();
    else await document.exitFullscreen();
  }catch(e){
    setMessage("⚠️ Le plein écran n’est pas disponible dans ce navigateur.","warn");
  }
});


function updateHud(core, state){
  const hc = document.getElementById("hudCore");
  const at = document.getElementById("aiText");
  if(hc) hc.textContent = state === "PLAYING" ? String(core).toUpperCase() : state;
  if(at) at.textContent = state === "PLAYING" ? "EMULATION ACTIVE" : state;
}

const originalStartRom = startRom;
// V53.1 : transmet TOUS les fichiers (.cue + .bin…) et renvoie le résultat (nécessaire à la bibliothèque).
startRom = async function(file, allFiles){
  updateHud("LOADING","ANALYZING ROM");
  return await originalStartRom(file, allFiles);
};

setInterval(()=>{
  const frame = document.getElementById("hudFrame");
  if(frame && emulatorStarted){
    frame.textContent = String((Date.now() / 37 | 0) % 10000).padStart(4,"0");
  }
}, 1000);




/* V73 — pendant une partie, les flèches, Espace et Entrée ne font plus défiler la page (l'événement continue
   jusqu'à l'émulateur). Ce code existait depuis la V36 mais avait été collé par erreur dans les styles. */
(()=>{
  const keys=new Set(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," ","Enter"]);
  const guard=e=>{
    if(!(window.emulatorStarted && window.EJS_emulator) || !keys.has(e.key)) return;
    if(e.target && /input|textarea|select|button/i.test(e.target.tagName)) return;
    if(document.querySelector(".open[class*='modal']")) return; // une fenêtre Kartouch est ouverte : clavier normal
    e.preventDefault();
  };
  window.addEventListener("keydown",guard,true);
  window.addEventListener("keyup",guard,true);
})();

/* V75 — ⏹ QUITTER LE JEU : sauvegarde (partie + point de reprise + temps de jeu), puis arrêt complet de
   l'émulateur ET du son, et retour à l'accueil. */
async function stopGame(){
  if(!window.EJS_emulator && !emulatorStarted) return false;
  if(window.__kartouchQuitting) return true;
  const btn=$("stopGame"); if(btn) btn.disabled=true;
  const emu=window.EJS_emulator;
  // 1) V115 — ce qui a besoin du jeu encore vivant : quelques millisecondes.
  let snap=null;
  if(emulatorStarted){
    try{ emu?.gameManager?.saveSaveFiles?.(); }catch(e){}
    try{ snap=typeof grabResumeState==="function" ? await grabResumeState() : null; }catch(e){}
  }
  try{ emu?.pause?.(); }catch(e){}
  try{ emu?.gameManager?.toggleMainLoop?.(0); }catch(e){}
  // 2) L'accueil tout de suite : son coupé, minuteries arrêtées.
  for(const t of ["jarvisAutoStateTimer","jarvisPersistTimer"]) if(window[t]){ clearInterval(window[t]); window[t]=null; }
  if(playTimer){ clearInterval(playTimer); playTimer=null; }
  emulatorBootToken++;            // annule un démarrage encore en cours
  window.__jarvisAudioTag=false;
  closeGameAudio();
  try{ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); }catch(e){}
  currentFile=null; reloadBtn.disabled=true;
  setGamingPerformance(false);
  setHomeMode(true); try{ renderHome(); }catch(e){}
  setStatus("Prêt","warn");
  setMessage("⏹ Jeu arrêté. Ta partie est sauvegardée : retrouve-la dans <b>CONTINUER</b> ou la bibliothèque.","ok");
  // 3) Le reste en arrière-plan (point de reprise, temps de jeu, jaquette, fermeture de l'émulateur).
  const job=(async()=>{
    try{ await storeResumeState?.(snap); }catch(e){}
    try{ await window.jarvisFlushPlay?.(); }catch(e){}
    try{ await stopOldEmulator(); }catch(e){}
    closeGameAudio();
    overlay.classList.remove("hidden");
    try{ renderHome(); }catch(e){}
    logDiag("JEU","arrêté par le joueur (son coupé, partie sauvegardée)","ok");
  })();
  window.__kartouchQuitting=job;
  job.finally(()=>{ if(window.__kartouchQuitting===job) window.__kartouchQuitting=null; });
  return true;
}
window.jarvisStopGame=stopGame;
(()=>{
  const btn=$("stopGame"); if(!btn) return;
  btn.addEventListener("click",()=>stopGame());
  // Le bouton n'est actif que pendant une partie dans Kartouch.
  setInterval(()=>{ btn.disabled=!(window.EJS_emulator||emulatorStarted); },500);
})();
