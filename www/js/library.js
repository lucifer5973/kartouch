/* Kartouch — library.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* ===== Kartouch V21 FEATURE SUITE ===== */
/* ===== Kartouch V21 FEATURE SUITE ===== */
const JDB_NAME="jarvisArcadeV21",JDB_VERSION=3;
let jdb=null,libraryGames=[],currentGameId=null,playTimer=null,playSessionStart=0;
const systemNames={gb:"GAME BOY / GBC",gbc:"GAME BOY / GBC",gba:"GAME BOY ADVANCE",nes:"NES",sfc:"SNES",smc:"SNES",md:"MEGA DRIVE",gen:"MEGA DRIVE",sms:"MASTER SYSTEM",gg:"GAME GEAR",n64:"NINTENDO 64",z64:"NINTENDO 64",v64:"NINTENDO 64",nds:"NINTENDO DS",iso:"PLAYSTATION",cue:"PLAYSTATION",bin:"PLAYSTATION",cso:"PSP",pce:"PC ENGINE",a26:"ATARI 2600",a78:"ATARI 7800",ngp:"NEO GEO POCKET",ngc:"NEO GEO POCKET",ws:"WONDERSWAN",wsc:"WONDERSWAN",vb:"VIRTUAL BOY",vboy:"VIRTUAL BOY",smd:"MEGA DRIVE",sg:"SG-1000",adf:"AMIGA",hdf:"AMIGA",lha:"AMIGA",d64:"COMMODORE 64",t64:"COMMODORE 64",prg:"COMMODORE 64",crt:"COMMODORE 64",tap:"COMMODORE 64",dosz:"DOS"};
const statHtml=(n,l)=>`<div class="stat"><b>${n}</b><span>${l}</span></div>`;
// V116 — la liste des jeux (quelques Ko) est séparée des fichiers de jeux (store "gameData"),
// lus seulement au lancement : l'accueil s'affiche tout de suite, même avec une grosse bibliothèque.
function openJDB(){return new Promise((resolve,reject)=>{if(jdb)return resolve(jdb);if(!window.indexedDB)return reject(new Error("IndexedDB indisponible"));const r=indexedDB.open(JDB_NAME,JDB_VERSION);r.onupgradeneeded=()=>{const db=r.result,tx=r.transaction;if(!db.objectStoreNames.contains("games"))db.createObjectStore("games",{keyPath:"id"});
    if(!db.objectStoreNames.contains("states"))db.createObjectStore("states",{keyPath:"key"});
    if(!db.objectStoreNames.contains("gameData"))db.createObjectStore("gameData",{keyPath:"id"});};r.onsuccess=()=>{jdb=r.result;jdb.onversionchange=()=>{try{jdb.close()}catch(e){}jdb=null};resolve(jdb)};r.onerror=()=>reject(r.error)});}
function jreq(q){return new Promise((res,rej)=>{q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function dbAll(){const db=await openJDB();const all=(await jreq(db.transaction("games","readonly").objectStore("games").getAll()))||[];libLoaded=true;cacheLibrary(all);return all;}
// V117 — copie légère de la liste des jeux (sans fichiers ni jaquettes) : l'accueil s'affiche dès l'ouverture,
// avant même que la bibliothèque du navigateur ait fini de s'ouvrir.
const LIB_CACHE="kartouchLibCache";let libLoaded=false;
function cacheLibrary(all){try{localStorage.setItem(LIB_CACHE,JSON.stringify(all.map(g=>{const m={...g};delete m.data;delete m.blob;delete m.cover;delete m.saveBackups;return m})))}catch(e){}}
function cachedLibrary(){try{const a=JSON.parse(localStorage.getItem(LIB_CACHE)||"[]");return Array.isArray(a)?a:[]}catch(e){return []}}
async function dbGet(id){const db=await openJDB();return (await jreq(db.transaction("games","readonly").objectStore("games").get(id)))||null;}
async function dbGetData(id){const db=await openJDB();return (await jreq(db.transaction("gameData","readonly").objectStore("gameData").get(id)))||null;}
// Une fiche qui porte encore un fichier : le fichier part dans "gameData", la fiche reste légère.
async function dbPut(g){const db=await openJDB();const hasBuf=g&&(g.data||g.blob);const meta=hasBuf?{...g,data:null,hasData:true}:g;if(hasBuf)delete meta.blob;const tx=db.transaction(["games","gameData"],"readwrite");if(hasBuf)tx.objectStore("gameData").put({id:g.id,data:g.data||null,blob:g.blob||null});tx.objectStore("games").put(meta);return new Promise((res,rej)=>{tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)});}
async function dbDelete(id){const db=await openJDB();const tx=db.transaction(["games","gameData"],"readwrite");tx.objectStore("games").delete(id);tx.objectStore("gameData").delete(id);return new Promise((res,rej)=>{tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)});}
// Anciennes bibliothèques (fichier rangé avec la fiche) : rangées jeu par jeu, en arrière-plan, après l'affichage.
async function migrateLibrary(){try{const db=await openJDB();const keys=(await jreq(db.transaction("games","readonly").objectStore("games").getAllKeys()))||[];for(const id of keys){const g=await dbGet(id);if(g&&(g.data||g.blob))await dbPut(g);await new Promise(r=>setTimeout(r,30))}}catch(e){logDiag("STORAGE","Rangement bibliothèque : "+e.message,"warn")}}
function gameId(file){return hashString(file.name+":"+file.size+":"+file.lastModified).toString(16)}
function formatTime(sec){sec=Math.max(0,Math.floor(sec||0));return [Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(v=>String(v).padStart(2,"0")).join(":")}
function detectSystem(file){return systemNames[file.name.split(".").pop().toLowerCase()]||file.name.split(".").pop().toUpperCase()}
async function addToLibrary(file){try{if(file&&file.native){const id=(file.android?"android:":"native:")+file.path,old=await dbGet(id);const g={id,name:file.name,size:file.size,type:"application/octet-stream",system:file.system,ext:file.ext,native:{engine:file.engine,path:file.path,android:!!file.android},androidFile:file.androidFile||null,siblings:file.siblings||null,data:null,lastPlayed:old?.lastPlayed||0,totalTime:old?.totalTime||0,favorite:!!old?.favorite,addedAt:old?.addedAt||Date.now()};await dbPut(g);currentGameId=id;libraryGames=await dbAll();renderLibrary();renderStats();return g}if(file.size>(/\.nds$/i.test(file.name||"")?DS_WEB_MAX:NATIVE_MIN_BYTES)){logDiag("STORAGE","Jeu volumineux non copié dans la bibliothèque du navigateur : "+file.name,"warn");return null}const id=gameId(file),old=await dbGet(id);const buffer=await file.arrayBuffer();const g={id,name:file.name,size:file.size,type:file.type||"application/octet-stream",system:detectSystem(file),ext:file.name.split(".").pop().toLowerCase(),data:buffer,lastPlayed:old?.lastPlayed||0,totalTime:old?.totalTime||0,favorite:!!old?.favorite,addedAt:old?.addedAt||Date.now()};await dbPut(g);currentGameId=id;libraryGames=await dbAll();renderLibrary();renderStats();return g}catch(e){logDiag("STORAGE","Impossible de sauvegarder la ROM : "+e.message,"err");return null}}
async function gameFile(g){if(!g)return null;let src=g;if(!(g.data||g.blob)){const d=await dbGetData(g.id).catch(()=>null);if(d)src=d}const o={type:g.type||"application/octet-stream",lastModified:g.addedAt||Date.now()};if(src.data instanceof ArrayBuffer)return new File([src.data],g.name,o);if(src.data?.buffer instanceof ArrayBuffer)return new File([src.data.buffer],g.name,o);if(src.blob instanceof Blob)return new File([src.blob],g.name,{...o,type:g.type||src.blob.type||o.type});return null}
function setHomeMode(on){const g=$("game");if(!g)return;g.classList.toggle("home-mode",!!on)}
// V76 — couleur et sigle de chaque console sur les cartes de jeux.
const SYS_STYLE=[[/Mega Drive|Genesis/i,"#ff4d6d","MD"],[/Master System|SG-1000/i,"#ff7a59","SMS"],[/Game Gear/i,"#ffb347","GG"],[/Saturn/i,"#9aa7ff","SAT"],[/PC Engine|TurboGrafx/i,"#ff9f9f","PCE"],[/Atari 2600/i,"#d9a066","2600"],[/Atari 7800/i,"#e0b870","7800"],[/Neo Geo Pocket/i,"#7fd1ff","NGP"],[/WonderSwan/i,"#b3e07a","WS"],[/Virtual Boy/i,"#ff3b3b","VB"],[/\bDOS\b/,"#c8c8c8","DOS"],[/Amiga/i,"#ff8c42","AMIGA"],[/Commodore 64|\bC64\b/i,"#8c9eff","C64"],[/Game Boy Advance|GBA/i,"#7b6cff","GBA"],[/Game Boy Color|GBC/i,"#2fd6a0","GBC"],[/Game Boy|\bGB\b/i,"#9ad04a","GB"],[/Super Nintendo|SNES/i,"#c084fc","SNES"],[/Nintendo 64|N64/i,"#ff9f43","N64"],[/Nintendo DS|NDS/i,"#5ec8ff","DS"],[/3DS/i,"#ff5c7a","3DS"],[/NES/i,"#ff6b6b","NES"],[/PlayStation Portable|PSP/i,"#4f8bff","PSP"],[/PlayStation 2|PS2/i,"#4a6cff","PS2"],[/PlayStation|PS1/i,"#a3b1c6","PS1"],[/GameCube/i,"#8a7dff","GC"],[/Wii U/i,"#2fb5ff","WII U"],[/Wii/i,"#d6e4f0","WII"],[/Dreamcast/i,"#ff8a3d","DC"],[/Xbox/i,"#42d36b","XBOX"]];
function sysStyle(name){for(const [re,c,m] of SYS_STYLE) if(re.test(name||"")) return {c,m};return {c:"#3be8ff",m:""};}
function homeGameCard(g){const st=sysStyle(g.system);return `<article class="home-game" style="--sys:${st.c}"><span class="sys-mark" aria-hidden="true">${st.m}</span><div class="system">${escapeHtml(g.system)}</div><h4 title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</h4><p>${g.lastPlayed?"Dernière partie : "+new Date(g.lastPlayed).toLocaleDateString("fr-FR"):"Jamais lancé"} · ${formatTime(g.totalTime)}</p><div class="home-game-actions"><button data-home-play="${g.id}">▶ JOUER</button><button data-home-fav="${g.id}">${g.favorite?"★":"☆"}</button></div></article>`}
function renderHome(){
  const stats=$("homeStats"),recentBox=$("homeRecent"),favBox=$("homeFavorites"); if(!stats||!recentBox||!favBox)return;
  const recent=[...libraryGames].sort((a,b)=>(b.lastPlayed||b.addedAt)-(a.lastPlayed||a.addedAt)).slice(0,6);
  const fav=libraryGames.filter(g=>g.favorite).slice(0,6);
  stats.innerHTML=statHtml(libraryGames.length,"JEUX")+statHtml(libraryGames.filter(g=>g.favorite).length,"FAVORIS")+statHtml(formatTime(libraryGames.reduce((a,g)=>a+(g.totalTime||0),0)),"TEMPS DE JEU")+statHtml(libraryGames.filter(g=>g.lastPlayed).length,"JEUX JOUÉS");
  recentBox.innerHTML=recent.length?recent.map(homeGameCard).join(""):homeEmpty();
  favBox.innerHTML=fav.length?fav.map(homeGameCard).join(""):homeEmpty("Aucun favori","Ajoute des jeux avec ★ pour les retrouver ici.");
  document.querySelectorAll("[data-home-play]").forEach(b=>b.onclick=async()=>{const g=await dbGet(b.dataset.homePlay);if(g?.androidFile){currentGameId=g.id;const mf=makeAndroidFile(g.androidFile);await startRom(mf,[mf,...(g.siblings||[]).map(makeAndroidFile)]);return;}if(g?.native){currentGameId=g.id;await launchStoredGame(g);return;}const f=await gameFile(g);if(f){currentGameId=g.id;setHomeMode(false);await startRom(f);}});
  document.querySelectorAll("[data-home-fav]").forEach(b=>b.onclick=async()=>{const g=await dbGet(b.dataset.homeFav);if(g){g.favorite=!g.favorite;await dbPut(g);libraryGames=await dbAll();renderHome();renderLibraryStats();renderStats();}});
}
function homeEmpty(title="AUCUN JEU DANS LA BIBLIOTHÈQUE",text="Importe tes propres ROMs avec le bouton ci-dessus pour commencer."){return `<div class="home-empty"><strong>${title}</strong><p>${text}</p><button type="button" data-home-import>＋ IMPORTER UNE ROM</button></div>`}
function renderLibrary(){renderHome();const list=$("libraryList"),q=($("librarySearch")?.value||"").toLowerCase(),f=$("libraryFilter")?.value||"all";const rows=libraryGames.filter(g=>(!q||g.name.toLowerCase().includes(q))&&(f==="all"||g.ext===f));list.innerHTML=rows.length?rows.sort((a,b)=>(b.lastPlayed||b.addedAt)-(a.lastPlayed||a.addedAt)).map(g=>`<div class="library-row"><div><strong>${escapeHtml(g.favorite?"★ ":"")+escapeHtml(g.name)}</strong><div class="library-meta">${escapeHtml(g.system)} · ${formatTime(g.totalTime)} joués · ${g.lastPlayed?new Date(g.lastPlayed).toLocaleString("fr-FR"):"jamais lancé"}</div></div><button data-lib-play="${g.id}">▶ JOUER</button><button data-lib-fav="${g.id}" class="${g.favorite?"star":""}">${g.favorite?"★":"☆"}</button><button data-lib-del="${g.id}" class="danger">✕</button></div>`).join(""):"<div class='feature-card'><p>Aucun jeu dans la bibliothèque. Utilise IMPORTER ou charge une ROM.</p></div>";list.querySelectorAll("[data-lib-play]").forEach(b=>b.onclick=async()=>{const g=await dbGet(b.dataset.libPlay);if(g?.androidFile){currentGameId=g.id;const mf=makeAndroidFile(g.androidFile);await startRom(mf,[mf,...(g.siblings||[]).map(makeAndroidFile)]);return;}if(g?.native){currentGameId=g.id;await launchStoredGame(g);return;}const f=await gameFile(g);if(f){currentGameId=g.id;await startRom(f);openFeature("gameCenterModal")}else alert("Cette sauvegarde de bibliothèque est invalide. Recharge la ROM depuis le bouton LOAD ROM.")});list.querySelectorAll("[data-lib-fav]").forEach(b=>b.onclick=async()=>{const g=await dbGet(b.dataset.libFav);if(g){g.favorite=!g.favorite;await dbPut(g);libraryGames=await dbAll();renderLibrary();renderStats();updateGameCenter()}});list.querySelectorAll("[data-lib-del]").forEach(b=>b.onclick=async()=>{if(confirm("Supprimer ce jeu de la bibliothèque ?")){const gd=await dbGet(b.dataset.libDel);if(gd?.native&&!gd.native.android&&confirm("Supprimer aussi la copie de ce jeu sur ton PC ("+fmtSize(gd.size)+") ?")){try{await bridgePost("/delete-stored",{path:gd.native.path})}catch(e){alert("Copie non supprimée : "+e.message)}}await dbDelete(b.dataset.libDel);libraryGames=await dbAll();renderLibrary();renderStats()}});renderLibraryStats()}
function renderLibraryStats(){const el=$("libraryStats");if(!el)return;el.innerHTML=statHtml(libraryGames.length,"JEUX")+statHtml(libraryGames.filter(g=>g.favorite).length,"FAVORIS")+statHtml(formatTime(libraryGames.reduce((a,g)=>a+(g.totalTime||0),0)),"TEMPS TOTAL")+statHtml(libraryGames.filter(g=>g.lastPlayed).length,"JOUÉS")}
function renderStats(){renderLibraryStats();const recent=[...libraryGames].sort((a,b)=>(b.lastPlayed||0)-(a.lastPlayed||0)).slice(0,5),ps=$("playerStats");if(ps)ps.innerHTML=statHtml(libraryGames.length,"JEUX EN BIBLIOTHÈQUE")+statHtml(formatTime(libraryGames.reduce((a,g)=>a+(g.totalTime||0),0)),"TEMPS DE JEU")+statHtml(libraryGames.filter(g=>g.favorite).length,"FAVORIS")+statHtml(recent.length,"JEUX RÉCENTS");$("recentGames").innerHTML=recent.length?recent.map(g=>`<p><span class="badge">${escapeHtml(g.system)}</span> ${escapeHtml(g.name)}<br><small>${formatTime(g.totalTime)}</small></p>`).join(""):"<p>Aucune partie récente.</p>";$("favoriteGames").innerHTML=libraryGames.filter(g=>g.favorite).map(g=>`<p>★ ${escapeHtml(g.name)}</p>`).join("")||"<p>Aucun favori.</p>";const counts={};libraryGames.forEach(g=>counts[g.system]=(counts[g.system]||0)+1);$("systemStats").innerHTML=Object.entries(counts).map(([k,v])=>`<p>${escapeHtml(k)} : <b>${v}</b></p>`).join("")||"<p>Aucun système.</p>"}
function updateGameCenter(){const g=libraryGames.find(x=>x.id===currentGameId);$("gcTitle").textContent=g?.name||currentFile?.name||"AUCUN JEU CHARGÉ";$("gcSystem").textContent=g?.system||(currentFile?detectSystem(currentFile):"SELECT A ROM TO BEGIN");$("gcStatus").textContent=emulatorStarted?"PLAYING":"READY";$("gcMeta").innerHTML=g?`<p>Format : <b>${escapeHtml(g.ext.toUpperCase())}</b></p><p>Taille : <b>${(g.size/1048576).toFixed(2)} MB</b></p><p>Favori : <b>${g.favorite?"OUI":"NON"}</b></p>`:"<p>Charge une ROM pour afficher ses informations.</p>";$("gcTotal").textContent=formatTime(g?.totalTime||0);$("gcLast").textContent=g?.lastPlayed?new Date(g.lastPlayed).toLocaleString("fr-FR"):"—";$("gcFavorite").textContent=g?.favorite?"★ FAVORI":"☆ FAVORI"}
function openFeature(id){$(id)?.classList.add("open");if(id==="libraryModal")renderLibrary();if(id==="gameCenterModal")updateGameCenter();if(id==="controllerModal")scanGamepads();if(id==="diagnosticsModal")runDiagnostics();if(id==="statsModal")renderStats()}
$("aiBtn").onclick=()=>openFeature("aiModal");
function aiSay(t){$("aiResponse").textContent="Kartouch : "+t}
function runAiCommand(raw){const c=raw.toLowerCase().trim();if(!c){aiSay("commande vide.");return}if(c.includes("bibli")||c.includes("library")){openFeature("libraryModal");aiSay("bibliothèque ouverte.")}else if(c.includes("game center")||c.includes("jeu center")){openFeature("gameCenterModal");aiSay("Game Center ouvert.")}else if(c.includes("diagnostic")){openFeature("diagnosticsModal");aiSay("diagnostic lancé.")}else if(c.includes("premium")){openPremium();aiSay("Premium ouvert.")}else if(c.includes("plein écran")||c.includes("fullscreen")){$("fs").click();aiSay("plein écran demandé.")}else if(c.includes("manette")||c.includes("controller")){openFeature("controllerModal");aiSay("centre manette ouvert.")}else if(c.includes("réglage")||c.includes("paramètre")||c.includes("setting")){openFeature("settingsModal");aiSay("réglages ouverts.")}else if(c.includes("stat")){openFeature("statsModal");aiSay("statistiques ouvertes.")}else if(c.includes("relance")||c.includes("redémarre")){if(currentFile){startRom(currentFile);aiSay("réinitialisation du jeu demandée.")}else aiSay("aucune ROM chargée.")}else if(c.includes("rouge")){$("themeColor").value="red";applySettings();openFeature("settingsModal");aiSay("thème Iron Red activé.")}else if(c.includes("minimal")){$("hudMinimal").checked=true;applySettings();aiSay("mode HUD minimal activé.")}else{aiSay("je ne connais pas encore cette commande. Essaie : bibliothèque, Game Center, manette, diagnostic, plein écran, Premium, statistiques ou réglages.")}}
$("aiRun").onclick=()=>runAiCommand($("aiCommand").value);$("aiCommand").addEventListener("keydown",e=>{if(e.key==="Enter")runAiCommand(e.target.value)});document.querySelectorAll("[data-ai-cmd]").forEach(b=>b.onclick=()=>runAiCommand(b.dataset.aiCmd));$("aiMic").onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){aiSay("la reconnaissance vocale n'est pas disponible dans ce navigateur.");return}const r=new SR();r.lang="fr-FR";r.interimResults=false;r.onresult=e=>{const t=e.results[0][0].transcript;$("aiCommand").value=t;runAiCommand(t)};r.onerror=()=>aiSay("micro indisponible ou autorisation refusée.");r.start()};
document.querySelectorAll("[data-close-feature]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.closeFeature)?.classList.remove("open")));document.querySelectorAll(".feature-modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("open")}));
$("homeImport").onclick=()=>romInput.click();$("homeLibrary").onclick=()=>openFeature("libraryModal");$("homeShowAll").onclick=()=>openFeature("libraryModal");document.addEventListener("click",e=>{if(e.target?.closest?.("[data-home-import]"))romInput.click()});
$("libraryBtn").onclick=()=>openFeature("libraryModal");$("gameCenterBtn").onclick=()=>openFeature("gameCenterModal");$("controllerBtn").onclick=()=>openFeature("controllerModal");$("settingsBtn").onclick=()=>openFeature("settingsModal");$("diagnosticsBtn").onclick=()=>openFeature("diagnosticsModal");$("statsBtn").onclick=()=>openFeature("statsModal");$("libraryImport").onclick=()=>romInput.click();$("librarySearch").oninput=renderLibrary;$("libraryFilter").onchange=renderLibrary;
async function dbStateGet(key){const db=await openJDB();return new Promise((res,rej)=>{const q=db.transaction("states","readonly").objectStore("states").get(key);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error)})}
async function dbStatePut(record){const db=await openJDB();return new Promise((res,rej)=>{const q=db.transaction("states","readwrite").objectStore("states").put(record);q.onsuccess=()=>res();q.onerror=()=>rej(q.error)})}
async function waitForGameManager(timeout=8000){const deadline=Date.now()+timeout;while(Date.now()<deadline){const gm=window.EJS_emulator?.gameManager;if(gm?.getState&&gm?.loadState)return gm;await new Promise(r=>setTimeout(r,100))}return null}
async function emulatorState(action,slot=1){
  const emu=window.EJS_emulator,gm=emu?.gameManager;
  if(!gm){setMessage("Kartouch : moteur de jeu non prêt.","warn");return false}
  try{
    const base=(typeof emu.getBaseFileName==="function"?emu.getBaseFileName():null)||currentFile?.name||"jarvis-game";
    const key=`${base}.slot${slot}.state`;
    if(action==="save"){
      const state=typeof gm.getState==="function"?await Promise.resolve(gm.getState()):null;
      if(!state)throw new Error("état vide");
      if(emu.storage?.states?.put) await emu.storage.states.put(key,state);
      else if(typeof gm.quickSave==="function") await Promise.resolve(gm.quickSave(slot));
      else throw new Error("API de sauvegarde EmulatorJS indisponible");
      tagStateCore(key);
      if(typeof gm.saveSaveFiles==="function") await Promise.resolve(gm.saveSaveFiles());
      localStorage.setItem(`jarvisLastSlot:${base}`,String(slot));
      updateSaveSlots();
      $("gcPersist").textContent=`SLOT ${slot} · PERSISTANT`;
      logDiag("SAVE",`État persistant enregistré (slot ${slot})`,"ok");
      setMessage(`💾 Slot ${slot} sauvegardé par l'émulateur.`,"ok");
      return true;
    }
    if(action==="load"){
      if(!stateCoreOk(key)){ setMessage(`⚠ Le slot ${slot} a été créé avec une ancienne version de l'émulateur : il ne peut pas être chargé (le jeu planterait). Tes sauvegardes faites dans le jeu ne sont pas touchées.`,"warn"); return false; }
      let state=null;
      if(emu.storage?.states?.get) state=await emu.storage.states.get(key);
      if(state && typeof gm.loadState==="function") await Promise.resolve(gm.loadState(state));
      else if(typeof gm.quickLoad==="function") await Promise.resolve(gm.quickLoad(slot));
      else throw new Error("aucun état EmulatorJS disponible");
      if(typeof gm.loadSaveFiles==="function") await Promise.resolve(gm.loadSaveFiles());
      updateSaveSlots();
      $("gcPersist").textContent=`SLOT ${slot} · CHARGÉ`;
      logDiag("LOAD",`État persistant chargé (slot ${slot})`,"ok");
      setMessage(`↺ Slot ${slot} chargé.`,"ok");
      return true;
    }
  }catch(err){
    console.error(err);logDiag("SAVE",`${action.toUpperCase()} : ${err?.message||err}`,"err");
    alert(`Impossible de ${action==="save"?"sauvegarder":"charger"} : ${err?.message||err}`);return false;
  }
  return false;
}
/* V61 : un état sauvegardé ne fonctionne qu'avec le cœur qui l'a créé. Charger un état DeSmuME dans DeSmuME 2015
   (changement de la V60) donnait un écran blanc. Chaque état garde donc le nom de son cœur ; les anciens états
   sans étiquette sont attribués au cœur utilisé avant le changement. */
const LEGACY_STATE_CORE={desmume2015:'desmume'};
function stateCoreOk(key){
  const cur=window.EJS_core||''; let saved=null;
  try{ saved=localStorage.getItem('jarvisStateCore:'+key); }catch(e){}
  return (saved||LEGACY_STATE_CORE[cur]||cur)===cur;
}
function tagStateCore(key){ try{ localStorage.setItem('jarvisStateCore:'+key,window.EJS_core||''); }catch(e){} }
function stateBaseKey(){const emu=window.EJS_emulator;return (typeof emu?.getBaseFileName==="function"?emu.getBaseFileName():null)||currentFile?.name||"jarvis-game"}
async function updateSaveSlots(){
  const box=$("saveSlots");if(!box)return;const base=stateBaseKey();
  const emu=window.EJS_emulator;
  const rows=[];
  for(let i=1;i<=10;i++){
    let exists=false;
    try{exists=!!(emu?.storage?.states?.get && await emu.storage.states.get(`${base}.slot${i}.state`))}catch(e){}
    const last=localStorage.getItem(`jarvisSlotTime:${base}:${i}`);
    rows.push(`<div class="save-slot ${exists?'active':''}"><b>SLOT ${i}</b><small>${exists?(last?new Date(Number(last)).toLocaleString('fr-FR'):'SAUVEGARDÉ'):'VIDE'}</small><div style="display:flex;gap:4px"><button data-save-slot="${i}" style="min-height:28px;padding:4px;font-size:9px">SAVE</button><button data-load-slot="${i}" style="min-height:28px;padding:4px;font-size:9px" ${exists?'':'disabled'}>LOAD</button></div></div>`);
  }
  box.innerHTML=rows.join('');
  box.querySelectorAll('[data-save-slot]').forEach(b=>b.onclick=async()=>{const slot=Number(b.dataset.saveSlot);if(await emulatorState('save',slot))localStorage.setItem(`jarvisSlotTime:${base}:${slot}`,String(Date.now()));updateSaveSlots()});
  box.querySelectorAll('[data-load-slot]').forEach(b=>b.onclick=async()=>{const slot=Number(b.dataset.loadSlot);await emulatorState('load',slot)});
}
async function autoSaveState(){
  if(!$('gcAutoState')?.checked||!emulatorStarted||!window.EJS_emulator?.gameManager)return;
  const slot=Number(localStorage.getItem(`jarvisLastSlot:${stateBaseKey()}`)||1);
  const ok=await emulatorState('save',slot);if(ok)localStorage.setItem(`jarvisSlotTime:${stateBaseKey()}:${slot}`,String(Date.now()));
}
function captureGame(){
  const root=document.querySelector('#game canvas')||document.querySelector('#game canvas');
  if(!root){alert('Aucun écran de jeu capturable.');return}
  try{const url=root.toDataURL('image/png');const a=document.createElement('a');a.href=url;a.download=`Kartouch-${(currentFile?.name||'game').replace(/[^a-z0-9._-]+/gi,'_')}-${Date.now()}.png`;a.click();logDiag('CAPTURE','Capture écran enregistrée','ok')}catch(e){alert('Capture impossible : '+e.message)}
}
function emulatorSpeed(mode){
  // V111 : délègue au module speed.js (vraies commandes EmulatorJS).
  const S=window.JARVIS_SPEED; if(!S){setMessage('Avance rapide / rembobinage indisponibles.','warn');return}
  if(mode==='fast'){S.setFast(!S.state().ffOn);$('gcSpeed').textContent=S.state().ffOn?'SPEED ×3':'SPEED ×1'}
  else{S.setRewind(true);setTimeout(()=>S.setRewind(false),3000);$('gcSpeed').textContent='REWIND'}
}

async function emulatorSaveFile(){
  const gm=window.EJS_emulator?.gameManager;
  if(!gm?.saveSaveFiles)return false;
  try{await Promise.resolve(gm.saveSaveFiles());logDiag("SRAM","Sauvegarde du jeu écrite par EmulatorJS","ok");return true}catch(e){logDiag("SRAM",e.message||String(e),"err");return false}
}

function flashButton(id,text){const b=$(id);if(!b||b.dataset.flash)return;b.dataset.flash=b.innerHTML;b.textContent=text;setTimeout(()=>{b.innerHTML=b.dataset.flash;delete b.dataset.flash},1600)}
$("gcPlay").onclick=()=>currentFile?startRom(currentFile):romInput.click();$("gcReset").onclick=()=>currentFile?startRom(currentFile):flashButton("gcReset","AUCUN JEU EN COURS");$("gcSave").onclick=()=>emulatorState("save",1);$("gcLoad").onclick=()=>emulatorState("load",1);$("gcSaveNow").onclick=()=>emulatorState("save",Number(localStorage.getItem(`jarvisLastSlot:${stateBaseKey()}`)||1));$("gcShot").onclick=captureGame;$("gcFast").onclick=()=>emulatorSpeed('fast');$("gcRewind").onclick=()=>emulatorSpeed('rewind');$("gcNormal").onclick=()=>{for(const n of ['setFastForward','setRewind']){try{const f=window.EJS_emulator?.gameManager?.[n];if(typeof f==='function')f(false)}catch(e){}}$("gcSpeed").textContent='SPEED 1×'};$("gcFavorite").onclick=async()=>{if(!currentGameId){flashButton("gcFavorite","AUCUN JEU EN COURS");return}const g=await dbGet(currentGameId);if(g){g.favorite=!g.favorite;await dbPut(g);libraryGames=await dbAll();updateGameCenter();renderStats()}};
function startPlayClock(){
  if(playTimer)clearInterval(playTimer);
  if(window.jarvisAutoStateTimer)clearInterval(window.jarvisAutoStateTimer);
  if(window.jarvisPersistTimer)clearInterval(window.jarvisPersistTimer);
  playSessionStart=Date.now();
  let displayedTotal=0;
  window.jarvisAutoStateTimer=setInterval(autoSaveState,60000);
  // V75 — aussi appelé en quittant le jeu (⏹), pour ne pas perdre la dernière minute de jeu.
  window.jarvisFlushPlay=async()=>{
    if(!currentGameId)return;
    const g=await dbGet(currentGameId); if(!g)return;
    const elapsed=Math.floor((Date.now()-playSessionStart)/1000);
    g.totalTime=(g.totalTime||0)+Math.max(0,elapsed-displayedTotal); displayedTotal=elapsed;
    g.lastPlayed=Date.now(); await dbPut(g); libraryGames=await dbAll();
  };
  window.jarvisPersistTimer=setInterval(async()=>{
    if(!currentGameId||!emulatorStarted)return;
    const g=await dbGet(currentGameId);
    if(!g)return;
    const elapsed=Math.floor((Date.now()-playSessionStart)/1000);
    g.totalTime=(g.totalTime||0)+Math.max(0,elapsed-displayedTotal);
    displayedTotal=elapsed;
    g.lastPlayed=Date.now();
    await dbPut(g);
    if(window.EJS_emulator?.gameManager?.saveSaveFiles) await emulatorSaveFile();
    libraryGames=await dbAll();
    $("gcTotal").textContent=formatTime(g.totalTime);
  },60000);
  playTimer=setInterval(async()=>{
    if(!currentGameId||!emulatorStarted)return;
    const g=await dbGet(currentGameId);
    if(!g)return;
    const elapsed=Math.floor((Date.now()-playSessionStart)/1000);
    $("gcSession").textContent=formatTime(elapsed);
    $("gcTotal").textContent=formatTime((g.totalTime||0)+Math.max(0,elapsed-displayedTotal));
  },1000);
}
function scanGamepads(){const pads=[...(navigator.getGamepads?navigator.getGamepads():[])].filter(Boolean),st=$("controllerStatus"),list=$("controllerList");if(!pads.length){st.textContent="Aucune manette détectée. Branche une manette USB/Bluetooth puis appuie sur un bouton.";list.innerHTML="<div class='feature-card'><p>Le navigateur doit autoriser l'accès Gamepad. EmulatorJS peut ensuite gérer les contrôles.</p></div>";$("diagPad").textContent="NONE";return}$("diagPad").textContent="CONNECTED";st.innerHTML=`${pads.length} manette(s) détectée(s). <b>${escapeHtml(pads[0].id)}</b>`;list.innerHTML=pads.map((p,i)=>`<div class="controller-row"><span>🎮 P${i+1} — ${escapeHtml(p.id)}</span><button data-pad-test="${i}">TEST</button><button data-pad-vibrate="${i}">VIBRATION</button><button data-pad-refresh>RAFRAÎCHIR</button></div>`).join("");list.querySelectorAll("[data-pad-test]").forEach(b=>b.onclick=()=>alert(`Manette P${Number(b.dataset.padTest)+1} détectée.`));list.querySelectorAll("[data-pad-vibrate]").forEach(b=>b.onclick=()=>{try{navigator.getGamepads()[Number(b.dataset.padVibrate)]?.vibrationActuator?.playEffect("dual-rumble",{duration:180,strongMagnitude:1,weakMagnitude:.5})}catch(e){}});list.querySelectorAll("[data-pad-refresh]").forEach(b=>b.onclick=scanGamepads)}
window.addEventListener("gamepadconnected",scanGamepads);window.addEventListener("gamepaddisconnected",scanGamepads);$("saveControllerProfile").onclick=()=>{localStorage.setItem("jarvisControllerProfile",$("controllerProfile").value);logDiag("INPUT","Profil sauvegardé","ok")};$("controllerProfile").value=localStorage.getItem("jarvisControllerProfile")||"default";
const SETTINGS_KEY="jarvisSettingsV21";function applySettings(){const st={hudAnim:$("hudAnim").checked,hudRings:$("hudRings").checked,hudMinimal:$("hudMinimal").checked,themeColor:$("themeColor").value,hudOpacity:Number($("hudOpacity").value),autoFullscreen:$("autoFullscreen").checked,soundFx:$("soundFx").checked,reduceMotion:$("reduceMotion").checked};const c={cyan:"#42e8ff",red:"#ff3045",violet:"#b46cff",green:"#4dff9a"}[st.themeColor]||"#42e8ff";document.documentElement.style.setProperty("--cyan",c);document.documentElement.style.setProperty("--line",c);document.documentElement.style.setProperty("--hud-opacity",st.hudOpacity/100);$("hudMinimal").checked?document.querySelector(".hud-orbit").style.display="none":document.querySelector(".hud-orbit").style.display="block";document.querySelectorAll(".hud-orbit .ring").forEach(r=>r.style.display=st.hudRings?"block":"none");document.documentElement.classList.toggle("jarvis-reduced-motion",st.reduceMotion||!st.hudAnim);localStorage.setItem(SETTINGS_KEY,JSON.stringify(st))}
function loadSettings(){try{const s=JSON.parse(localStorage.getItem(SETTINGS_KEY)||"null");if(s)Object.entries(s).forEach(([k,v])=>{const e=$(k);if(e)e.type==="checkbox"?e.checked=!!v:e.value=v})}catch(e){}applySettings()}["hudAnim","hudRings","hudMinimal","themeColor","hudOpacity","autoFullscreen","soundFx","reduceMotion"].forEach(id=>$(id).addEventListener($(id).type==="range"?"input":"change",applySettings));$("resetSettings").onclick=async()=>{if(!confirm(emulatorStarted?"Réinitialiser les réglages ? La partie en cours sera fermée (un point de reprise est enregistré).":"Réinitialiser tous les réglages ?"))return;if(typeof saveResumePoint==="function")await saveResumePoint("réinitialisation");localStorage.removeItem(SETTINGS_KEY);location.reload()};$("exportSettings").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([localStorage.getItem(SETTINGS_KEY)||"{}"],{type:"application/json"}));a.download="jarvis-settings.json";a.click()};$("importSettings").onclick=()=>$("settingsFile").click();$("settingsFile").onchange=async e=>{try{localStorage.setItem(SETTINGS_KEY,await e.target.files[0].text());loadSettings()}catch(err){alert("Réglages invalides.")}};
function logDiag(type,text,level="info"){const l=$("diagLog");if(!l)return;const cls=level==="ok"?"ok":level==="warn"?"warn":level==="err"?"err":"";l.innerHTML+=`<div class="${cls}">[${new Date().toLocaleTimeString("fr-FR")}] ${escapeHtml(type)} :: ${escapeHtml(text)}</div>`;l.scrollTop=l.scrollHeight}
function runDiagnostics(){const tests=[["Browser",!!window.fetch],["IndexedDB",!!window.indexedDB],["Fullscreen",!!document.fullscreenEnabled],["Gamepad",!!navigator.getGamepads],["Storage",!!window.localStorage]];$("diagnosticStats").innerHTML=tests.map(([n,v])=>statHtml(v?"OK":"NO",n.toUpperCase())).join("");$("diagEmu").textContent=window.EJS_emulator?"READY":"STANDBY";$("diagStorage").textContent=window.indexedDB?"READY":"LIMITED";logDiag("SYSTEM","Analyse Kartouch V"+(typeof APP_CONFIG!=="undefined"?APP_CONFIG.version:"")+" exécutée","ok");tests.forEach(([n,v])=>logDiag("CHECK",`${n}: ${v?"OK":"INDISPONIBLE"}`,v?"ok":"warn"));
  // V91 — l'émulateur intégré ne se charge qu'au lancement d'un jeu : « en attente » est normal, pas une erreur.
  if(typeof IS_ANDROID!=="undefined"&&IS_ANDROID) logDiag("CHECK",`Lecteur de jeux Android : ${typeof AndroidLauncher==="function"&&AndroidLauncher()?"OK":"INDISPONIBLE"}`,typeof AndroidLauncher==="function"&&AndroidLauncher()?"ok":"warn");
  else logDiag("CHECK",`Émulateur intégré : ${window.EJS_emulator?"EN JEU":"EN ATTENTE (se charge au lancement d’un jeu)"}`,"ok")}$("runDiagnostics").onclick=runDiagnostics;
window.addEventListener('load',async()=>{
  const st=await refreshBridge(true);
  const ready=Object.values(st.engines).filter(e=>e.ok).map(e=>e.label.split(' (')[0]);
  if(st.connected && IS_ANDROID){
    logDiag('SYSTEM','Kartouch Android — émulateurs : '+(ready.join(', ')||'aucun'),'ok');
    const emb=[...new Set(Object.entries(st.cores||{}).filter(([,v])=>v).map(([c])=>CORE_SYSTEMS[c]||c))];
    if(!currentFile) setMessage('📱 Consoles intégrées à Kartouch : <b>'+escapeHtml(emb.join(', ')||'aucune')+'</b>'+(ready.length?' — émulateurs externes : <b>'+escapeHtml(ready.join(', '))+'</b>':''),emb.length?'ok':'warn');
  }else if(st.connected){
    logDiag('SYSTEM','Kartouch V'+APP_CONFIG.version+' — Desktop Bridge connecté. Émulateurs PC : '+(ready.join(', ')||'aucun'),'ok');
    const _T=(k,v)=>window.KT?KT.t(k,v):k;
    if(!currentFile) setMessage(_T('bridge_ok',{v:APP_CONFIG.version,list:escapeHtml(ready.join(', ')||_T('bridge_none'))})+(ready.length?'':' — ⚙ POWER ENGINES.'),ready.length?'ok':'warn');
  }else if(IS_ANDROID){
    logDiag('SYSTEM','Plugin Android indisponible : '+st.error,'warn');
  }else{
    logDiag('SYSTEM','Kartouch V'+APP_CONFIG.version+' ouvert sans Desktop Bridge : '+st.error,'warn');
    if(!currentFile) setMessage(window.KT?KT.t('bridge_missing',{v:APP_CONFIG.version}):'⚠ Desktop Bridge','warn');
  }
});$("clearDiagLog").onclick=()=>$("diagLog").innerHTML="";
const previousStartForV21=startRom;startRom=async function(file,allFiles){const result=await previousStartForV21(file,allFiles);if(!result)return null;const g=await addToLibrary(result);if(g){currentGameId=g.id;g.lastPlayed=Date.now();await dbPut(g);libraryGames=await dbAll();renderLibrary();renderStats();updateGameCenter()}return result};
romInput.addEventListener("change",e=>{const fl=Array.from(e.target.files||[]);if(fl.length){startRom(fl[0],fl);e.target.value=""}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')emulatorSaveFile()});
document.addEventListener("DOMContentLoaded",()=>{if(libLoaded||libraryGames.length)return;const c=cachedLibrary();if(!c.length)return;libraryGames=c;try{renderHome();renderStats();}catch(e){}});
// V121 — demande au navigateur de ne jamais effacer la bibliothèque et les sauvegardes (manque de place, nettoyage).
(async()=>{try{if(navigator.storage?.persist){const already=await navigator.storage.persisted?.();const ok=already||await navigator.storage.persist();window.kartouchStoragePersisted=!!ok;logDiag("STORAGE",ok?"Stockage protégé : le navigateur ne l'effacera pas":"Stockage non protégé par le navigateur (copies de secours conseillées)",ok?"ok":"warn")}}catch(e){}})();
(async()=>{try{await openJDB();libraryGames=await dbAll();renderHome();renderStats();updateGameCenter();loadSettings();setTimeout(migrateLibrary,3000);logDiag("STORAGE","Bibliothèque persistante initialisée","ok")}catch(e){logDiag("BOOT",e.message,"warn")}})();

/* ===== V53 : écran Licences (exigé par la GPL-3.0) ===== */
(function(){
  const body=$("licencesBody"); if(!body) return;
  const rows=[
    [APP_CONFIG.appName,"GPL-3.0",APP_CONFIG.sourceUrl||"(adresse du code source à renseigner dans js/config.js)"],
    ["EmulatorJS "+APP_CONFIG.emulatorjsVersion,"GPL-3.0","https://github.com/EmulatorJS/EmulatorJS"],
    ["Cœurs libretro (navigateur et Android)","GPL / MPL — détail dans NOTICE-CORES.md","https://github.com/libretro"],
    ["LibretroDroid (lecteur Android)","GPL-3.0","https://github.com/Swordfish90/LibretroDroid"],
    ["JSZip","MIT ou GPL-3.0","https://github.com/Stuk/jszip"],
    ["Capacitor","MIT","https://capacitorjs.com"],
    ["Polices Pixelify Sans et Atkinson Hyperlegible","SIL Open Font License 1.1 (fonts/OFL-*.txt)","https://fonts.google.com"],
    ["Générateur de QR code (QRCode for JavaScript, Kazuhiko Arase ; qrcode-terminal)","MIT ; Apache-2.0 (js/vendor/LICENSE-qrcode-terminal-Apache-2.0.txt)","https://github.com/gtanner/qrcode-terminal"]
  ];
  // V126 — liens cliquables, texte de la licence dans l'appli, émulateurs PC (téléchargés à part, non inclus).
  const link=u=>/^https?:/.test(u)?`<a href="${escapeHtml(u)}" target="_blank" rel="noopener" style="color:#8fe9ff">${escapeHtml(u)}</a>`:escapeHtml(u);
  body.innerHTML="<h3>LOGICIELS UTILISÉS</h3><p>"+escapeHtml(APP_CONFIG.appName)+" est un logiciel libre : vous pouvez le redistribuer et le modifier selon les termes de la licence GNU GPL version 3 (<a href=\"LICENSE.txt\" target=\"_blank\" rel=\"noopener\" style=\"color:#8fe9ff\">lire la licence</a>). Il est fourni sans aucune garantie. Aucun jeu ni BIOS n’est fourni.</p>"+
    rows.map(r=>`<p><b>${escapeHtml(r[0])}</b> — ${escapeHtml(r[1])}<br><small>${link(r[2])}</small></p>`).join("")+
    "<h3>ÉMULATEURS PC (TÉLÉCHARGÉS À PART)</h3><p><small>Sur PC, Kartouch peut télécharger depuis leur site officiel : PCSX2, Dolphin, PPSSPP, Flycast, melonDS, RPCS3, xemu, Vita3K, Gearsystem, ClownMDEmu (GPL / AGPL), Play! et Xenia (BSD). Ils ne sont pas inclus dans Kartouch et gardent leur propre licence.</small></p>";
  $("openLicences")?.addEventListener("click",()=>openFeature("licencesModal"));
})();
