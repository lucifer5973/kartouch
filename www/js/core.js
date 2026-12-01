/* Kartouch — core.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */

const cores = {
  gb:"gambatte",
  gbc:"gambatte",
  gba:"mgba",
  nes:"nestopia",
  sfc:APP_CONFIG.allowNonCommercialCores?"snes9x":"bsnes",
  smc:APP_CONFIG.allowNonCommercialCores?"snes9x":"bsnes",
  md:"genesis_plus_gx",
  gen:"genesis_plus_gx",
  sms:"smsplus",
  gg:"smsplus",
  n64:"parallel_n64",
  z64:"parallel_n64",
  v64:"parallel_n64",
  nds:"desmume2015", // V60 : plus léger que « desmume » dans le navigateur → son stable
  iso:"ppsspp",
  cue:"pcsx_rearmed",
  bin:"pcsx_rearmed",
  cso:"ppsspp",
  // V93 — nouvelles consoles (cœurs EmulatorJS sous licence libre, usage commercial autorisé)
  pce:"mednafen_pce",                       // PC Engine / TurboGrafx-16 (GPL-2.0)
  a26:"stella2014",                         // Atari 2600 (GPL-2.0)
  a78:"prosystem",                          // Atari 7800 (GPL-2.0)
  ngp:"mednafen_ngp", ngc:"mednafen_ngp",   // Neo Geo Pocket / Color (GPL-2.0)
  ws:"mednafen_wswan", wsc:"mednafen_wswan",// WonderSwan / Color (GPL-2.0)
  vb:"beetle_vb", vboy:"beetle_vb",         // Virtual Boy (GPL-2.0)
  adf:"puae", hdf:"puae", lha:"puae",       // Amiga (GPL-2.0)
  d64:"vice_x64sc", t64:"vice_x64sc", prg:"vice_x64sc", crt:"vice_x64sc", tap:"vice_x64sc", // Commodore 64 (GPL-2.0)
  dosz:"dosbox_pure"                        // DOS (GPL-2.0) ; un .zip de jeu DOS est aussi reconnu
};

// EmulatorJS : copie locale si elle existe (hors ligne, version maîtrisée), sinon CDN sur la version figée.
// Version vendable : on retire les systèmes dont tous les cœurs EmulatorJS sont non commerciaux.
if(!APP_CONFIG.allowNonCommercialCores){ for(const e of ["md","gen","sms","gg"]) delete cores[e]; }

const EJS_CDN_DATA = "https://cdn.emulatorjs.org/" + APP_CONFIG.emulatorjsVersion + "/data/";
const EJS_LOCAL_DATA = "emulatorjs/data/";
let DATA = EJS_CDN_DATA;
let emulatorDataResolved = false;
async function resolveEmulatorData(){
  if(emulatorDataResolved) return DATA;
  emulatorDataResolved = true;
  try{
    const r = await fetch(EJS_LOCAL_DATA + "loader.js", {method:"HEAD", cache:"no-store"});
    if(r.ok){ DATA = EJS_LOCAL_DATA; }
  }catch(e){ /* page ouverte en file:// ou copie absente */ }
  if(typeof logDiag === "function") logDiag("EMULATORJS", DATA === EJS_LOCAL_DATA ? "Copie locale (version " + APP_CONFIG.emulatorjsVersion + ")" : "CDN version " + APP_CONFIG.emulatorjsVersion, DATA === EJS_LOCAL_DATA ? "ok" : "warn");
  return DATA;
}
let emulatorBootToken = 0;
let currentFile = null;
let currentBlobUrl = null;
let currentParentBlobUrl = null;
let loaderScript = null;
let emulatorStarted = false;

// V75 — sons du jeu : chaque « AudioContext » créé pendant une partie est noté, pour pouvoir couper
// complètement le son quand on quitte le jeu (sinon le son pouvait continuer après l'arrêt).
(function(){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC || AC.__jarvis) return;
  const game=window.__jarvisGameAudio=new Set();
  class JarvisAudioContext extends AC{
    constructor(...a){ super(...a); if(window.__jarvisAudioTag){ game.add(this); this.__ktGame=true; } }
    // V133 — « le son sort de la console » : le jeu se branche sur une entrée à nous, que console-frame.js
    // relie au vrai haut-parleur à travers un filtre (petit haut-parleur de portable, télé…) ou en direct.
    get destination(){
      const real=super.destination;
      if(!this.__ktGame) return real;
      if(!this.__ktIn){
        const g=this.createGain();
        try{ Object.defineProperty(g,'maxChannelCount',{value:real.maxChannelCount}); }catch(e){}
        this.__ktIn=g; this.__ktReal=real;
        try{ window.KARTOUCH_SOUND?.rewire(this); }catch(e){ try{ g.connect(real); }catch(_){} }
        if(!this.__ktWired){ try{ g.connect(real); this.__ktWired='direct'; }catch(e){} }
      }
      return this.__ktIn;
    }
  }
  JarvisAudioContext.__jarvis=true;
  window.AudioContext=JarvisAudioContext;
  if(window.webkitAudioContext) window.webkitAudioContext=JarvisAudioContext;
})();
function closeGameAudio(){
  for(const c of [...(window.__jarvisGameAudio||[])]){ try{ c.close(); }catch(e){} window.__jarvisGameAudio.delete(c); }
  document.querySelectorAll('#screen audio,#screen video').forEach(m=>{ try{ m.pause(); m.src=''; }catch(e){} });
}

const $ = id => document.getElementById(id);
const bindClick=(id,fn)=>{const el=$(id);if(el)el.addEventListener("click",fn);return el};
const status = $("status");
const msg = $("msg");
const overlay = $("overlay");
const romInput = $("rom");
const game = $("game");
const screen = $("screen");
const reloadBtn = $("reload");

function setStatus(text, cls=""){
  status.textContent = text;
  status.className = cls;
  if (typeof updateHud === "function") { updateHud(text, text === "En jeu" ? "PLAYING" : text.toUpperCase()); }
}

function setMessage(text, cls=""){
  msg.className = cls;
  msg.innerHTML = text;
}

function clearScreen(){
  try{window.KARTOUCH_FRAME?.stop();}catch(e){}
  screen.innerHTML = "";
  overlay.classList.remove("hidden");
}

async function stopOldEmulator(){
  // Ne pas invalider le token du nouveau lancement : startRom() le contrôle.
  emulatorStarted = false;
  try{
    const old = window.EJS_emulator;
    if(old && typeof old.exit === "function") await Promise.resolve(old.exit());
  }catch(e){ console.warn("EmulatorJS exit:",e); }
  // Nettoyage complet avant de recréer EmulatorJS.
  document.querySelectorAll('script[data-emulatorjs="1"]').forEach(s=>s.remove());
  loaderScript = null;
  try{ delete window.EJS_emulator; }catch(e){ window.EJS_emulator = undefined; }
  closeGameAudio();
  screen.innerHTML = "";
  await new Promise(r=>setTimeout(r,250));
}

function loadLoader(){
  return new Promise((resolve,reject)=>{
    if(window.EJS_emulator || document.querySelector('script[data-emulatorjs="1"]')){
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.dataset.emulatorjs = "1";
    s.src = DATA + "loader.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Le fichier loader.js d’EmulatorJS n’a pas pu être chargé."));
    document.head.appendChild(s);
    loaderScript = s;
  });
}

function setGamingPerformance(active){
  document.documentElement.classList.toggle("jarvis-performance", !!active);
  if(active){
    document.documentElement.classList.add("jarvis-reduced-motion");
    const hud=document.querySelector(".hud-orbit");
    if(hud) hud.style.display="none";
  }else{
    const hud=document.querySelector(".hud-orbit");
    if(hud) hud.style.display=$("hudMinimal")?.checked?"none":"block";
    try{applySettings()}catch(e){}
  }
}

let jsZipPromise = null;
function loadJSZip(){
  if(window.JSZip) return Promise.resolve(window.JSZip);
  if(jsZipPromise) return jsZipPromise;
  jsZipPromise = new Promise((resolve,reject)=>{
    const existing=document.querySelector('script[data-jarvis-jszip="1"]');
    if(existing){existing.addEventListener('load',()=>resolve(window.JSZip));existing.addEventListener('error',()=>reject(new Error("JSZip n'a pas pu être chargé.")));return;}
    // V81 — JSZip est fourni avec Kartouch (marche sans Internet, sur PC et téléphone) ; le CDN ne sert qu'en secours.
    const sources=['vendor/jszip.min.js','https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'];
    const tryNext=k=>{
      if(k>=sources.length){ jsZipPromise=null; reject(new Error("Impossible de charger le support ZIP.")); return; }
      const s=document.createElement('script');
      s.dataset.jarvisJszip='1';
      s.src=sources[k];
      s.onload=()=>window.JSZip?resolve(window.JSZip):tryNext(k+1);
      s.onerror=()=>{ s.remove(); tryNext(k+1); };
      document.head.appendChild(s);
    };
    tryNext(0);
  });
  return jsZipPromise;
}

async function unwrapRomArchive(file){
  if(!file) return null;
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext!=="zip") return {file, launchName:file.name, launchExt:ext, externalFiles:{}};
  // JSZip charge toute l'archive en mémoire : au-delà de cette taille, le navigateur
  // risque de planter. Les ISO lourdes doivent être extraites puis importées directement.
  const ZIP_MAX_BYTES=700*1024*1024;
  if(file.size>ZIP_MAX_BYTES){
    setStatus("Archive trop lourde","err");
    setMessage("❌ Archive ZIP de "+(file.size/1073741824).toFixed(1)+" Go : extrais l'ISO/CSO sur ton PC puis importe-la directement (lancement natif en flux, sans chargement en mémoire).","err");
    return null;
  }
  setStatus("Analyse ZIP…","warn");
  setMessage("⏳ Ouverture de l'archive et recherche de la ROM compatible…","warn");
  try{
    const JSZip=await loadJSZip();
    const zip=await JSZip.loadAsync(file);
    const candidates=[];
    zip.forEach((path,entry)=>{
      if(entry.dir) return;
      const clean=path.split('/').pop();
      const e=clean.split('.').pop().toLowerCase();
      if(cores[e]) candidates.push({path,entry,name:clean,ext:e});
    });
    if(!candidates.length){
      // V93 — jeu DOS : le zip contient un programme (.exe, .com, .bat) → DOSBox Pure ouvre le zip directement.
      let dos=false; zip.forEach((p,en)=>{ if(!en.dir && /\.(exe|com|bat)$/i.test(p)) dos=true; });
      if(dos){ setMessage(`✅ Jeu DOS détecté : <b>${escapeHtml(file.name)}</b>`,'ok'); return {file, launchName:file.name, launchExt:'zip', externalFiles:{}, dos:true}; }
      throw new Error("Aucune ROM compatible trouvée dans cette archive ZIP.");
    }

    const priority={m3u:130,cue:125,ccd:120,iso:110,cso:105,nds:100,gba:95,gbc:90,gb:85,sfc:80,smc:80,n64:75,z64:75,v64:75,md:70,gen:70,sms:65,gg:65,nes:65,pce:65,a26:60,a78:60,ngp:60,ngc:60,ws:60,wsc:60,vb:60,adf:60,d64:60,bin:30};
    candidates.sort((a,b)=>(priority[b.ext]||1)-(priority[a.ext]||1)||a.name.localeCompare(b.name));
    const selected=candidates[0];

    // Disc images need their companion tracks/files. Put every disc member in the
    // EJS filesystem and launch the descriptor itself. This is more reliable than
    // asking EJS_gameParentUrl to infer a descriptor inside a user ZIP.
    const discExts=['cue','ccd','m3u','bin','img','sub','toc','chd','iso'];
    const discSet=candidates.filter(c=>discExts.includes(c.ext));
    if(['cue','ccd','m3u'].includes(selected.ext) && discSet.length>1){
      const mainBlob=await selected.entry.async('blob');
      const externalFiles={};
      for(const c of discSet){
        if(c===selected) continue;
        const b=await c.entry.async('blob');
        // Preserve only the basename because descriptors normally reference tracks
        // relative to themselves. Nested archive paths are flattened intentionally.
        externalFiles['/'+c.name]=URL.createObjectURL(b);
      }
      const prepared={
        file:new File([mainBlob],selected.name,{type:'text/plain',lastModified:file.lastModified||Date.now()}),
        launchName:selected.name,
        launchExt:selected.ext,
        gameBlob:mainBlob,
        externalFiles,
        sourceArchive:file.name
      };
      setMessage(`✅ Disque détecté : <b>${escapeHtml(selected.name)}</b> + ${discSet.length-1} fichier(s) associé(s)`,'ok');
      return prepared;
    }

    const blob=await selected.entry.async('blob');
    const extractedName=selected.name.replace(/\\/g,'/').split('/').pop().replace(/\s+/g,' ').trim();
    const extracted=new File([blob],extractedName,{type:blob.type||'application/octet-stream',lastModified:file.lastModified||Date.now()});
    if(candidates.length>1) logDiag("ROM",`ZIP : ${candidates.length} fichiers compatibles, sélection de ${extractedName}`,'warn');
    setMessage(`✅ ROM extraite : <b>${escapeHtml(extractedName)}</b>`,'ok');
    return {file:extracted,launchName:extractedName,launchExt:selected.ext,gameBlob:blob,externalFiles:{},sourceArchive:file.name};
  }catch(e){
    logDiag("ROM",e.message||String(e),"err");
    setStatus("Erreur ZIP","err");
    // V82 — messages de JSZip (en anglais) traduits, avec la marche à suivre.
    const raw=e.message||String(e);
    const broken=/central directory|Corrupted zip|signature|End of data|Invalid/i.test(raw);
    setMessage("❌ "+(broken
      ? "Le fichier <b>"+escapeHtml(file.name)+"</b> n'est pas un .zip valide : il est abîmé ou incomplet (téléchargement interrompu ?), ou c'est une autre archive renommée en .zip (.7z, .rar).<br><small>Essaie de l'ouvrir avec l'app Fichiers : s'il ne s'ouvre pas non plus, télécharge-le à nouveau depuis ta source légale. Sinon, choisis directement le jeu extrait.</small>"
      : escapeHtml(raw)),"err");
    return null;
  }
}

// Liste « SUPPORTED SYSTEMS » et filtre du sélecteur de fichiers alignés sur la configuration.
(function(){
  if(APP_CONFIG.allowNonCommercialCores) return;
  const el=document.getElementById("supportedSystems");
  if(el) el.innerHTML="GB · GBC · GBA · NES · SNES · N64 · DS<br>PS1 · PSP · PS2 · GameCube · Wii · 3DS<br>Mega Drive · Master System · Game Gear · Saturn · Dreamcast<br>PC Engine · Atari · Neo Geo Pocket · WonderSwan · Virtual Boy<br>DOS · Amiga · C64<br><a href=\"#\" onclick=\"openCompat();return false\">ℹ Quelle console sur quel appareil ?</a>";
  const inp=document.getElementById("rom");
  // V93 — Mega Drive / Master System / Game Gear restent acceptées : Gearsystem et ClownMDEmu (licences libres) les lancent.
})();
