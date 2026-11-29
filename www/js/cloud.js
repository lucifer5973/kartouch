/* Kartouch — cloud.js : jeu en streaming. Le jeu est envoyé au serveur Kartouch Cloud (cloud/manager),
   l'émulateur y tourne, et l'image revient dans une fenêtre plein écran (Selkies, WebRTC/WebSocket).
   Proposé quand aucun émulateur n'est disponible sur l'appareil (ex. : PlayStation 2 sur téléphone). */

// Consoles proposées par le serveur (identifiants Kartouch, comme dans cloud/manager/server.js).
const CLOUD_ENGINES=new Set(['ppsspp','duckstation','pcsx_rearmed','pcsx2','dolphin','flycast','parallel_n64','desmume','mgba','gambatte','nestopia','snes9x','melonds']);
const CLOUD_COMPANIONS=new Set(['bin','img','sub','iso','chd','raw']); // pistes d'un .cue / .gdi / .m3u
const cloudState={session:null,base:'',auth:null,aborted:false,xhr:null};
let cloudPending=null;
let cloudWatchTimer=null;

function cloudBase(){ let u=''; try{u=localStorage.getItem('jarvisCloudUrl')||''}catch(e){} return (u||APP_CONFIG.cloudUrl||'').trim().replace(/\/+$/,''); }
function cloudKey(){ try{return localStorage.getItem('jarvisCloudKey')||''}catch(e){return ''} }
function cloudAuthHeaders(){
  const k=cloudKey();
  if(k) return {Authorization:'Bearer '+k};
  if(cloudSub.active && cloudSub.token && cloudSub.product) return {'X-Purchase-Product':cloudSub.product,'X-Purchase-Token':cloudSub.token};
  return null;
}
// Ouvre l'offre Kartouch Cloud (fenêtre Premium, carte Cloud mise en avant).
function offerCloudSubscription(reason){
  if(typeof openPremium==='function') openPremium();
  const card=$('cloudOffer'); if(card){ card.classList.add('highlight'); card.scrollIntoView?.({block:'nearest'}); }
  const st=$('premiumStatus'); if(st && reason) st.textContent='☁ '+reason;
}
const fmtMinutes=m=>m>=60?Math.floor(m/60)+' h '+String(m%60).padStart(2,'0'):m+' min';
function cloudCan(id){ return !!(id && CLOUD_ENGINES.has(id.engine)); }

// Bouton ajouté au message « émulateur manquant ».
function cloudOfferHtml(id, files){
  if(!cloudBase()) return ''; // V122 — pas de serveur de streaming en service : rien à proposer
  if(!cloudCan(id) || !files || !files.length || !files.every(f=>f.android || f instanceof Blob)) return '';
  cloudPending={id,files};
  const where=cloudBase()?'':' <small>(serveur à configurer)</small>';
  return `<br><button type="button" class="cloud-offer" onclick="playPendingInCloud()">☁ JOUER EN CLOUD — sans rien installer</button>${where}`;
}
function playPendingInCloud(){ if(cloudPending) return playInCloud(cloudPending.id, cloudPending.files); }

async function cloudJson(path, opts={}){
  const r=await fetch(cloudState.base+path,{...opts,headers:{...(opts.headers||{}),...cloudState.auth}});
  let j={}; try{ j=await r.json(); }catch(e){}
  if(!r.ok){ const err=new Error(j.error||('HTTP '+r.status)); err.status=r.status; err.code=j.code; throw err; }
  return j;
}

// Envoi d'un fichier avec progression. PC : XMLHttpRequest (le fichier est lu en flux par le navigateur).
// Android : envoi natif depuis l'URI content:// (un ISO de plusieurs Go ne passe pas par JavaScript).
async function cloudSend(path, file, onProgress){
  const url=cloudState.base+path;
  let status, text;
  if(file.android){
    const L=AndroidLauncher();
    if(!L?.cloudUpload) throw new Error('Mets à jour l’app Kartouch pour jouer en cloud.');
    const sub=await L.addListener?.('cloudUpload',e=>onProgress(Number(e.sent)||0));
    try{ ({status,body:text}=await L.cloudUpload({uri:file.uri,url,headers:{...cloudState.auth}})); }
    finally{ sub?.remove?.(); }
  }else{
    ({status,text}=await new Promise((resolve,reject)=>{
      const x=new XMLHttpRequest(); cloudState.xhr=x;
      x.open('POST',url);
      for(const [k,v] of Object.entries(cloudState.auth)) x.setRequestHeader(k,v);
      x.setRequestHeader('Content-Type','application/octet-stream');
      x.upload.onprogress=e=>onProgress(e.loaded);
      x.onload=()=>resolve({status:x.status,text:x.responseText});
      x.onerror=()=>reject(new Error('Serveur cloud injoignable.'));
      x.onabort=()=>reject(new Error('Envoi annulé.'));
      x.send(file);
    }));
    cloudState.xhr=null;
  }
  let j={}; try{ j=JSON.parse(text||'{}'); }catch(e){}
  if(status<200 || status>=300){ const err=new Error(j.error||('HTTP '+status)); err.status=status; err.code=j.code; throw err; }
  return j;
}

function cloudUi(phase, pct){
  $('cloudPhase').textContent=phase||'';
  if(pct!=null) $('cloudProgressBar').style.width=Math.max(0,Math.min(100,pct)).toFixed(1)+'%';
  $('cloudProgress').hidden=pct==null;
}
function cloudShow(title){
  $('cloudTitle').textContent='☁ '+title;
  $('cloudFrame').removeAttribute('src');
  $('cloudPlayer').hidden=false;
}
async function cloudQuit(){
  const s=cloudState.session;
  clearInterval(cloudWatchTimer);
  cloudState.aborted=true; cloudState.session=null;
  try{ cloudState.xhr?.abort(); }catch(e){}
  $('cloudFrame').removeAttribute('src');
  $('cloudPlayer').hidden=true;
  try{ if(document.fullscreenElement) await document.exitFullscreen(); }catch(e){}
  if(s){ try{ await cloudJson('/api/sessions/'+s.id,{method:'DELETE'}); }catch(e){} }
  setStatus('Cloud terminé','ok');
}

async function playInCloud(id, files){
  const base=cloudBase();
  if(!base){ openCloudSettings('Indique d’abord l’adresse de ton serveur Kartouch Cloud.'); return null; }
  if(!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(base)){ openCloudSettings('L’adresse du serveur doit commencer par https://'); return null; }
  const auth=cloudAuthHeaders();
  if(!auth){
    setMessage('☁ Le jeu en cloud demande l’abonnement <b>Kartouch Cloud</b> (20 h de jeu par mois), ou une clé d’accès.','err');
    offerCloudSubscription('Kartouch Cloud : 20 h de jeu en streaming par mois, sans rien installer.');
    return null;
  }
  const mainName=pickMain(files.map(f=>f.name));
  const main=files.find(f=>f.name===mainName);
  if(!main){ setMessage('❌ Aucun fichier de jeu reconnu.','err'); return null; }
  const extras=['cue','gdi','m3u'].includes(extOf(mainName))?files.filter(f=>f!==main && CLOUD_COMPANIONS.has(extOf(f.name))):[];
  const total=[main,...extras].reduce((a,f)=>a+(f.size||0),0)||1;
  Object.assign(cloudState,{base,auth,aborted:false,session:null});
  cloudShow(stemOf(mainName)+' — '+(id.system||''));
  setStatus('Cloud…','warn');
  logDiag('CLOUD',`Envoi de ${mainName} (${fmtSize(total)}) vers ${base}`,'ok');
  try{
    let done=0;
    const prog=f=>n=>cloudUi(`Envoi du jeu au serveur… ${fmtSize(done+n)} / ${fmtSize(total)}`,(done+n)*100/total);
    cloudUi('Envoi du jeu au serveur…',0);
    let s=await cloudSend(`/api/sessions?engine=${encodeURIComponent(id.engine)}&name=${encodeURIComponent(mainName)}&files=${extras.length}`, main, prog(main));
    cloudState.session=s; done+=main.size||0;
    for(const f of extras){
      if(cloudState.aborted) return null;
      s=await cloudSend(`/api/sessions/${s.id}/files?name=${encodeURIComponent(f.name)}`, f, prog(f));
      done+=f.size||0;
    }
    cloudUi('Démarrage de l’émulateur sur le serveur…',100);
    const t0=Date.now();
    while(s.state!=='ready'){
      if(cloudState.aborted) return null;
      if(s.state==='ended') throw new Error(s.reason?('Le serveur a arrêté la partie : '+s.reason):'Le serveur a arrêté la partie.');
      if(Date.now()-t0>150000) throw new Error('Le serveur met trop de temps à démarrer l’émulateur.');
      await new Promise(r=>setTimeout(r,1500));
      s=await cloudJson('/api/sessions/'+s.id);
    }
    if(cloudState.aborted) return null;
    cloudUi('En jeu — clique dans l’image pour la manette et le son',null);
    $('cloudLeft').textContent=s.remainingMinutes==null?'':'· reste '+fmtMinutes(s.remainingMinutes);
    cloudWatch(s.id);
    $('cloudFrame').src=base+s.playUrl;
    setStatus('En jeu — Cloud','ok');
    setMessage(`☁ <b>${escapeHtml(mainName)}</b> tourne sur le serveur Kartouch Cloud (${escapeHtml(id.system||'')}). Le jeu sera effacé du serveur à la fin de la partie.`,'ok');
    return {cloud:true,name:mainName,size:total,system:id.system,engine:id.engine};
  }catch(e){
    if(cloudState.aborted) return null;
    const sid=cloudState.session?.id;
    cloudState.session=null; $('cloudPlayer').hidden=true;
    if(sid){ try{ await cloudJson('/api/sessions/'+sid,{method:'DELETE'}); }catch(_){} }
    if(e.code==='QUOTA') offerCloudSubscription(e.message);
    if(e.status===401 && !cloudKey()) offerCloudSubscription('Ton abonnement Kartouch Cloud n’est plus actif.');
    const msg=e.code==='FULL'?'Tous les serveurs sont occupés. Réessaie dans quelques minutes.'
      :e.status===401?'Accès refusé par le serveur : vérifie ta clé d’accès ou ton abonnement Kartouch Cloud.'
      :e.code==='ENGINE_UNSUPPORTED'?'Ce serveur ne propose pas encore cette console.'
      :(e.message||String(e));
    setStatus('Erreur cloud','err');
    setMessage('❌ ☁ '+escapeHtml(msg),'err');
    logDiag('CLOUD',msg,'err');
    return null;
  }
}

// Pendant la partie : heures restantes, et fin de partie décidée par le serveur (heures épuisées, inactivité…).
function cloudWatch(id){
  clearInterval(cloudWatchTimer);
  cloudWatchTimer=setInterval(async()=>{
    if(!cloudState.session || cloudState.session.id!==id){ clearInterval(cloudWatchTimer); return; }
    try{
      const s=await cloudJson('/api/sessions/'+id);
      $('cloudLeft').textContent=s.remainingMinutes==null?'':'· reste '+fmtMinutes(s.remainingMinutes);
      if(s.remainingMinutes!=null && s.remainingMinutes<=5 && s.state==='ready') $('cloudLeft').textContent+=' ⚠ sauvegarde ta partie';
      if(s.state==='ended'){
        clearInterval(cloudWatchTimer); cloudState.session=null;
        $('cloudFrame').removeAttribute('src'); $('cloudPlayer').hidden=true;
        setStatus('Cloud terminé','warn');
        setMessage('☁ Partie terminée : '+escapeHtml(s.reason||'fin de session')+'.','warn');
        if(/épuisées/.test(s.reason||'')) offerCloudSubscription('Tes heures de jeu cloud de ce mois sont utilisées.');
      }
    }catch(e){}
  },30000);
}
async function cloudShowHours(){
  const el=$('cloudHours'), base=cloudBase(), auth=cloudAuthHeaders();
  if(!base){ el.textContent='—'; return; }
  if(!auth){ el.textContent='Pas d’abonnement Kartouch Cloud sur cet appareil.'; return; }
  try{
    const r=await fetch(base+'/api/me',{headers:auth}); const j=await r.json();
    if(!r.ok){ el.textContent='❌ '+(j.error||('HTTP '+r.status)); return; }
    el.textContent=j.unlimited?'⏱ Accès illimité (clé).':`⏱ Il te reste ${fmtMinutes(j.remainingMinutes)} de jeu sur ${j.hours} h`+(j.renews?` (renouvelé le ${new Date(j.renews).toLocaleDateString('fr-FR')})`:' ce mois-ci')+'.';
  }catch(e){ el.textContent='Serveur injoignable.'; }
}

/* ---------- réglages ---------- */
function openCloudSettings(note){
  $('cloudUrl').value=cloudBase();
  $('cloudKey').value=cloudKey();
  $('cloudStatus').textContent=note||(cloudBase()?'Serveur configuré.':'Aucun serveur configuré.');
  openFeature('cloudModal');
  cloudShowHours();
}
async function cloudTest(){
  const base=$('cloudUrl').value.trim().replace(/\/+$/,'');
  const st=$('cloudStatus');
  if(!base){ st.textContent='Indique l’adresse du serveur.'; return; }
  st.textContent='Test…';
  try{
    const r=await fetch(base+'/api/health'); const j=await r.json();
    st.textContent=j.ok?`✅ Serveur joignable — ${Math.max(0,j.capacity-j.active)} place(s) libre(s) sur ${j.capacity}.`:'❌ Réponse inattendue.';
  }catch(e){ st.textContent='❌ Serveur injoignable : '+(e.message||e); }
}
async function cloudUploadBios(file){
  const st=$('cloudBiosStatus');
  if(!file) return;
  const base=cloudBase(), auth=cloudAuthHeaders();
  if(!base || !auth){ st.textContent='Configure d’abord le serveur (et ta clé ou Premium).'; return; }
  if(file.size>16*1024*1024){ st.textContent='❌ Ce fichier est trop gros pour être un BIOS.'; return; }
  st.textContent='Envoi…';
  try{
    const r=await fetch(base+'/api/bios?name='+encodeURIComponent(file.name),{method:'POST',headers:{...auth,'Content-Type':'application/octet-stream'},body:file});
    const j=await r.json().catch(()=>({}));
    st.textContent=r.ok?'✅ BIOS « '+file.name+' » enregistré dans ton espace.':'❌ '+(j.error||('HTTP '+r.status));
  }catch(e){ st.textContent='❌ '+(e.message||e); }
}

$('cloudBtn').onclick=()=>openCloudSettings();
// V122 — l'offre payante « Kartouch Cloud » n'apparaît que quand un serveur de streaming est en service
// (APP_CONFIG.cloudUrl ou adresse enregistrée) : jamais vendre une offre qui ne marche pas.
function syncCloudOffer(){ const c=$('cloudOffer'); if(c) c.style.display=cloudBase()?'':'none'; }
syncCloudOffer(); setInterval(syncCloudOffer,3000);
$('cloudSave').onclick=()=>{
  const u=$('cloudUrl').value.trim(), k=$('cloudKey').value.trim();
  try{ u?localStorage.setItem('jarvisCloudUrl',u):localStorage.removeItem('jarvisCloudUrl'); k?localStorage.setItem('jarvisCloudKey',k):localStorage.removeItem('jarvisCloudKey'); }catch(e){}
  $('cloudStatus').textContent='💾 Enregistré.';
  cloudShowHours();
};
$('cloudSubscribe').onclick=()=>{ $('cloudModal').classList.remove('open'); offerCloudSubscription('Kartouch Cloud : 20 h de jeu en streaming par mois.'); };
$('cloudTest').onclick=cloudTest;
$('cloudBiosBtn').onclick=()=>$('cloudBiosFile').click();
$('cloudBiosFile').addEventListener('change',e=>{ cloudUploadBios(e.target.files?.[0]); e.target.value=''; });
$('cloudQuit').onclick=cloudQuit;
$('cloudFull').onclick=()=>{ const el=$('cloudPlayer'); (document.fullscreenElement?document.exitFullscreen():el.requestFullscreen?.())?.catch?.(()=>{}); };
// La fenêtre ☁ est déclarée après library.js : on branche ici sa fermeture (✕ et clic à côté).
$('cloudModal').querySelector('[data-close-feature]').addEventListener('click',()=>$('cloudModal').classList.remove('open'));
$('cloudModal').addEventListener('click',e=>{ if(e.target.id==='cloudModal') $('cloudModal').classList.remove('open'); });
