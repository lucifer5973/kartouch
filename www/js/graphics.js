/* Kartouch — graphics.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* ===== KARTOUCH GRAPHICS CORE V15 ===== */
const graphicsState = window.graphicsStateRaw = {
  scale: 2,
  render: "pixel",
  color: "original",
  sharpness: 50,
  contrast: 100,
  saturation: 100,
  brightness: 100,
  scanlines: "off"
};

// V73 — la fenêtre GRAPHICS s'ouvre pour tout le monde. Gratuit : préréglages ORIGINAL / PIXEL PERFECT,
// agrandissement, mode de rendu, scanlines. Premium : couleurs, netteté, contraste, saturation, luminosité
// et préréglages SHARP HD / VIVID / CINEMA.
const GRAPHICS_PREMIUM_KEYS=["color","sharpness","contrast","saturation","brightness"];
const GRAPHICS_PREMIUM_PRESETS=["sharp","vivid","cinema"];
const GRAPHICS_FREE_DEFAULTS={color:"original",sharpness:0,contrast:100,saturation:100,brightness:100};
const graphicsPremium=()=>typeof premiumState!=="undefined" && !!premiumState.active;

function applyGraphics(){
  const scr=document.getElementById("screen");
  if(!scr)return;
  // Sans Premium, les réglages avancés gardent leur valeur d'origine (même s'ils avaient été changés avant).
  const graphicsState=graphicsPremium()?window.graphicsStateRaw:{...window.graphicsStateRaw,...GRAPHICS_FREE_DEFAULTS};

  scr.classList.remove("graphics-pixel","graphics-smooth","graphics-sharp",
                        "graphics-vivid","graphics-cinema","graphics-lcd",
                        "graphics-crt","graphics-hd");
  scr.classList.add("graphics-"+graphicsState.render);

  // Apply the user's visual adjustments to the actual emulator canvas.
  const contrast=graphicsState.contrast/100;
  const saturation=graphicsState.saturation/100;
  const brightness=graphicsState.brightness/100;
  const sharpBoost=1+(graphicsState.sharpness/100)*0.18;

  scr.querySelectorAll("canvas,img,video").forEach(el=>{
    el.style.imageRendering = graphicsState.render==="smooth" ? "auto" : "pixelated";
    el.style.filter =
      `contrast(${contrast*sharpBoost}) saturate(${saturation}) brightness(${brightness})`;
    el.style.transformOrigin="center center";
    el.style.maxWidth="100%";
    el.style.maxHeight="100%";
  });

  // Upscale the display without altering the ROM itself.
  scr.style.setProperty("--jarvis-scale", String(graphicsState.scale));

  let scan=document.getElementById("jarvisScanlines");
  if(graphicsState.scanlines==="off"){
    if(scan) scan.remove();
  }else{
    if(!scan){
      scan=document.createElement("div");
      scan.id="jarvisScanlines";
      scan.style.cssText="position:absolute;inset:0;pointer-events:none;z-index:30;background:repeating-linear-gradient(to bottom,rgba(0,0,0,.0) 0px,rgba(0,0,0,.0) 2px,rgba(0,0,0,.14) 3px);";
      scr.appendChild(scan);
    }
    scan.style.opacity=graphicsState.scanlines==="light" ? ".45" : ".8";
  }

  document.getElementById("scaleValue").textContent=graphicsState.scale+"×";
  document.getElementById("renderValue").textContent=graphicsState.render.toUpperCase();
  document.getElementById("colorValue").textContent=graphicsState.color.toUpperCase();
  document.getElementById("sharpValue").textContent=graphicsState.sharpness;
  document.getElementById("contrastValue").textContent=graphicsState.contrast+"%";
  document.getElementById("saturationValue").textContent=graphicsState.saturation+"%";
  document.getElementById("brightnessValue").textContent=graphicsState.brightness+"%";
  document.getElementById("scanlineValue").textContent=graphicsState.scanlines.toUpperCase();

  const st=document.getElementById("graphicsStatus");
  if(st) st.textContent=`GRAPHICS MATRIX // ${graphicsState.scale}× // ${graphicsState.render.toUpperCase()} // ${graphicsState.color.toUpperCase()}`;

  try{localStorage.setItem("jarvisGraphicsV15",JSON.stringify(window.graphicsStateRaw));}catch(e){}
}

// Cadenas sur les réglages Premium, et rappel de ce que touchent ces réglages.
function refreshGraphicsLock(){
  const pro=graphicsPremium();
  const ids={color:"colorMode",sharpness:"sharpness",contrast:"contrast",saturation:"saturation",brightness:"brightness"};
  for(const k of GRAPHICS_PREMIUM_KEYS){
    const input=document.getElementById(ids[k]); if(!input) continue;
    input.disabled=!pro;
    if(!pro) input.value=String(GRAPHICS_FREE_DEFAULTS[k]); else input.value=String(window.graphicsStateRaw[k]);
    const box=input.closest(".graphics-control"); if(!box) continue;
    box.classList.toggle("g-locked",!pro);
    let tag=box.querySelector(".g-tag");
    if(!pro && !tag){ tag=document.createElement("span"); tag.className="g-tag"; tag.textContent="★ PREMIUM"; box.querySelector("label")?.appendChild(tag); }
    if(pro && tag) tag.remove();
  }
  document.querySelectorAll("[data-gpreset]").forEach(b=>{
    const locked=!pro && GRAPHICS_PREMIUM_PRESETS.includes(b.dataset.gpreset);
    b.classList.toggle("g-locked",locked);
    b.textContent=b.textContent.replace(/^★ /,"");
    if(locked) b.textContent="★ "+b.textContent;
  });
  const note=document.getElementById("graphicsNote");
  if(note){
    note.innerHTML=(pro?"":"★ Couleurs, netteté, contraste, saturation, luminosité et préréglages SHARP HD / VIVID / CINEMA : inclus dans <b>Premium</b>. ")+
      "Couleurs et netteté : jeux qui tournent dans Kartouch (GBA, NES, DS…). « Jeux 3D en HD » s'applique aussi aux émulateurs PC (PS1, PS2, PSP, GameCube, Wii).";
  }
}
function openGraphicsCore(){
  document.getElementById("graphicsModal").classList.add("open");
  loadGraphicsState();
  refreshGraphicsLock();
}
window.openGraphicsCore=openGraphicsCore;

function loadGraphicsState(){
  try{
    const saved=JSON.parse(localStorage.getItem("jarvisGraphicsV15")||"null");
    if(saved) Object.assign(graphicsState,saved);
  }catch(e){}
  document.getElementById("graphicsScale").value=graphicsState.scale;
  document.getElementById("renderMode").value=graphicsState.render;
  document.getElementById("colorMode").value=graphicsState.color;
  document.getElementById("sharpness").value=graphicsState.sharpness;
  document.getElementById("contrast").value=graphicsState.contrast;
  document.getElementById("saturation").value=graphicsState.saturation;
  document.getElementById("brightness").value=graphicsState.brightness;
  document.getElementById("scanlines").value=graphicsState.scanlines;
  applyGraphics();
}

function setGraphicsPreset(name){
  if(!graphicsPremium() && GRAPHICS_PREMIUM_PRESETS.includes(name)){ askPremium("Le préréglage "+name.toUpperCase()+" est inclus dans Premium."); return; }
  if(name==="original"){
    Object.assign(graphicsState,{scale:2,render:"smooth",color:"original",sharpness:0,contrast:100,saturation:100,brightness:100,scanlines:"off"});
  }else if(name==="pixel"){
    Object.assign(graphicsState,{scale:3,render:"pixel",color:"original",sharpness:40,contrast:100,saturation:100,brightness:100,scanlines:"off"});
  }else if(name==="sharp"){
    Object.assign(graphicsState,{scale:4,render:"sharp",color:"hd",sharpness:85,contrast:108,saturation:112,brightness:102,scanlines:"off"});
  }else if(name==="vivid"){
    Object.assign(graphicsState,{scale:3,render:"sharp",color:"vivid",sharpness:65,contrast:108,saturation:125,brightness:103,scanlines:"off"});
  }else if(name==="cinema"){
    Object.assign(graphicsState,{scale:3,render:"smooth",color:"cinema",sharpness:35,contrast:112,saturation:110,brightness:102,scanlines:"light"});
  }
  loadGraphicsState();
}

document.getElementById("graphicsBtn").onclick=openGraphicsCore;
// Clic sur un réglage verrouillé : on explique et on propose Premium (la fenêtre Premium s'ouvre par-dessus).
document.querySelectorAll("#graphicsModal .graphics-control").forEach(box=>{
  box.addEventListener("click",()=>{ if(box.classList.contains("g-locked")) askPremium("Les réglages graphiques avancés sont inclus dans Premium."); });
});
function closeGraphicsCore(){
  document.getElementById("graphicsModal").classList.remove("open");
}
document.getElementById("closeGraphics").onclick=closeGraphicsCore;
document.getElementById("graphicsModal").addEventListener("click",e=>{
  if(e.target.id==="graphicsModal") closeGraphicsCore();
});

document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){ closeGraphicsCore(); closePremium(); }
});

document.querySelectorAll("[data-gpreset]").forEach(b=>{
  b.onclick=()=>setGraphicsPreset(b.dataset.gpreset);
});

document.getElementById("graphicsScale").oninput=e=>{
  graphicsState.scale=Number(e.target.value); applyGraphics();
};
document.getElementById("renderMode").onchange=e=>{
  graphicsState.render=e.target.value; applyGraphics();
};
document.getElementById("colorMode").onchange=e=>{
  graphicsState.color=e.target.value; applyGraphics();
};
document.getElementById("sharpness").oninput=e=>{
  graphicsState.sharpness=Number(e.target.value); applyGraphics();
};
document.getElementById("contrast").oninput=e=>{
  graphicsState.contrast=Number(e.target.value); applyGraphics();
};
document.getElementById("saturation").oninput=e=>{
  graphicsState.saturation=Number(e.target.value); applyGraphics();
};
document.getElementById("brightness").oninput=e=>{
  graphicsState.brightness=Number(e.target.value); applyGraphics();
};
document.getElementById("scanlines").onchange=e=>{
  graphicsState.scanlines=e.target.value; applyGraphics();
};

loadGraphicsState();

// Reapply after EmulatorJS creates/replaces its canvas.
// V60 : uniquement quand un NOUVEAU canvas apparaît (EmulatorJS modifie souvent son interface : réappliquer
// les réglages à chaque modification coûtait du temps de calcul pendant le jeu).
let graphicsCanvas=null;
const graphicsObserver=new MutationObserver(()=>{
  const c=document.getElementById("screen")?.querySelector("canvas");
  if(c && c!==graphicsCanvas){ graphicsCanvas=c; applyGraphics(); }
});
graphicsObserver.observe(document.getElementById("screen"),{childList:true,subtree:true});

window.addEventListener("error", e=>{
  console.error(e.error || e.message);
  if(e.message && /emulator|EJS|wasm|core|game/i.test(e.message)){
    setStatus("Erreur","err");
    setMessage("❌ Erreur navigateur : "+escapeHtml(e.message),"err");
  }
});

window.addEventListener("unhandledrejection", e=>{
  console.error(e.reason);
  const text = e.reason?.message || String(e.reason || "");
  if(text){
    setStatus("Erreur","err");
    setMessage("❌ Erreur : "+escapeHtml(text),"err");
  }
});

window.addEventListener("beforeunload", ()=>{
  // EmulatorJS possède son propre stockage IDBFS pour les sauvegardes de jeu.
  try{ window.EJS_emulator?.gameManager?.saveSaveFiles?.(); }catch(e){}
  if(playTimer){clearInterval(playTimer);playTimer=null;}
  if(currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
});
window.addEventListener("pagehide", ()=>{ try{ window.EJS_emulator?.gameManager?.saveSaveFiles?.(); }catch(e){} });


// V97 — image du jeu trop grande ou coupée : EmulatorJS ne recalcule la taille de son écran que quand la
// FENÊTRE change de taille. Quand c'est la zone de jeu qui change (accueil masqué, panneaux, mur de
// jaquettes), on le prévient nous-mêmes.
(function(){
  const scr=document.getElementById("screen");
  if(!scr || typeof ResizeObserver!=="function") return;
  let t=null, last="";
  new ResizeObserver(()=>{
    const size=scr.clientWidth+"x"+scr.clientHeight;
    if(size===last || !scr.clientWidth || !scr.clientHeight) return;
    last=size;
    clearTimeout(t);
    t=setTimeout(()=>{ try{ window.dispatchEvent(new Event("resize")); }catch(e){} },120);
  }).observe(scr);
})();
