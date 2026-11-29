/* Kartouch — premium.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* ===== KARTOUCH PREMIUM / BILLING READY V17 ===== */
const PREMIUM_PRODUCTS={
  monthly:'jarvis_premium_monthly',
  yearly:'jarvis_premium_yearly',
  lifetime:'jarvis_premium_lifetime',
  cloud:'jarvis_cloud_monthly'   // abonnement séparé : jeu en streaming (heures incluses chaque mois)
};
// Abonnement Kartouch Cloud, indépendant de Premium. Le jeton est vérifié par le serveur cloud à chaque partie.
const cloudSub={active:false,product:null,token:null};
try{ Object.assign(cloudSub, JSON.parse(localStorage.getItem('jarvisCloudSub')||'null')||{}); }catch(e){}
function setCloudSubscription(active,product,token){
  cloudSub.active=!!active; cloudSub.product=active?product:null; cloudSub.token=active?(token||null):null;
  try{ localStorage.setItem('jarvisCloudSub',JSON.stringify(cloudSub)); }catch(e){}
  updatePremiumUI();
}
// Range un achat Google Play au bon endroit (Premium ou Cloud).
function applyPurchase(result){
  const id=result.productId||'';
  if(id===PREMIUM_PRODUCTS.cloud) setCloudSubscription(true,id,result.purchaseToken);
  else window.JARVIS.setPremiumEntitlement(true,'google-play',id||'restored',result.purchaseToken);
}
const premiumState={active:false,source:null,product:null,token:null};
function updatePremiumUI(){
  const st=document.getElementById('premiumStatus');
  if(!st)return;
  const cloud=cloudSub.active?' — ☁ CLOUD ACTIF':'';
  if(premiumState.active){
    st.textContent='STATUT : PREMIUM ACTIF'+(premiumState.source?' — '+premiumState.source.toUpperCase():'')+' — '+(premiumState.product||'')+cloud;
    st.classList.add('ok');
  }else{
    st.textContent=cloudSub.active?'STATUT : ☁ KARTOUCH CLOUD ACTIF':'STATUT : FREE — Choisissez une offre. Les paiements passent par Google Play.';
    st.classList.toggle('ok',cloudSub.active);
  }
}
function openPremium(){document.getElementById('premiumModal').classList.add('open');updatePremiumUI()}
function closePremium(){document.getElementById('premiumModal').classList.remove('open')}

// Native billing bridge. The Android/iOS wrapper should expose this function and call
// window.JARVIS.setPremiumEntitlement(true, source, productId) after verified purchase.
window.JARVIS=window.JARVIS||{};
window.JARVIS.setPremiumEntitlement=function(active,source,product,token){
  premiumState.active=!!active; premiumState.source=source||'store'; premiumState.product=product||'unknown';
  premiumState.token=active?(token||null):null; // jeton d'achat Google Play : vérifié par le serveur cloud
  try{localStorage.setItem('jarvisPremiumState',JSON.stringify(premiumState))}catch(e){}
  updatePremiumUI();
};
window.JARVIS.getPremiumEntitlement=()=>({...premiumState});
// Vérification serveur (backend/server.js) si APP_CONFIG.purchaseVerifyUrl est renseigné.
// Sans serveur, on fait confiance à la réponse de Google Play sur l'appareil.
async function verifyPurchase(result, fallbackProduct){
  if(!result?.active) return false;
  const productId=result.productId||fallbackProduct;
  if(!APP_CONFIG.purchaseVerifyUrl || !result.purchaseToken) return true;
  try{
    const r=await fetch(APP_CONFIG.purchaseVerifyUrl.replace(/\/$/,'')+'/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId,purchaseToken:result.purchaseToken})});
    const v=await r.json();
    if(!r.ok) throw new Error(v.error||('HTTP '+r.status));
    return !!v.active;
  }catch(e){
    // Serveur injoignable : on ne bloque pas un client qui a payé, on garde la réponse de Google Play.
    console.warn('Vérification serveur indisponible :',e.message);
    return true;
  }
}
window.JARVIS.purchase=async function(productId){
  try{
    if(window.Capacitor?.Plugins?.JarvisBilling?.purchase){
      const result=await window.Capacitor.Plugins.JarvisBilling.purchase({productId});
      if(await verifyPurchase(result,productId)) applyPurchase({...result,productId:result.productId||productId});
      else if(result?.pending) alert('Paiement en attente de validation par Google Play. Premium sera activé dès sa confirmation (ou via « Restaurer mes achats »).');
      return result;
    }
    alert('Sur PC, les achats ne sont pas disponibles : Premium s’achète dans l’app Android (Google Play).');
  }catch(err){
    console.error('Kartouch billing error',err);
    alert('Achat annulé ou indisponible : '+(err?.message||'erreur de facturation'));
  }
};
window.JARVIS.restorePurchases=async function(){
  try{
    if(window.Capacitor?.Plugins?.JarvisBilling?.restore){
      const result=await window.Capacitor.Plugins.JarvisBilling.restore();
      // Le plugin renvoie tous les achats actifs (Premium et Cloud peuvent coexister).
      const list=Array.isArray(result?.purchases)?result.purchases:(result?.active?[result]:[]);
      let premium=false, cloud=false;
      for(const p of list){
        if(!(await verifyPurchase({...p,active:true},p.productId))) continue;
        applyPurchase(p);
        if(p.productId===PREMIUM_PRODUCTS.cloud) cloud=true; else premium=true;
      }
      if(!premium) window.JARVIS.setPremiumEntitlement(false,'store',null);
      if(!cloud) setCloudSubscription(false);
      alert(premium||cloud?'Achats restaurés : '+[premium&&'Premium',cloud&&'Kartouch Cloud'].filter(Boolean).join(' + ')+'.':'Aucun achat actif trouvé sur ce compte Google.');
      return result;
    }
    alert('La restauration des achats se fait dans l’app Android (Google Play).');
  }catch(err){
    console.error('Kartouch restore error',err);
    alert('Impossible de restaurer les achats : '+(err?.message||'erreur'));
  }
};
try{
  const saved=JSON.parse(localStorage.getItem('jarvisPremiumState')||'null');
  if(saved && saved.active) Object.assign(premiumState,saved);
}catch(e){}

document.getElementById('premiumBtn').onclick=openPremium;
document.getElementById('closePremium').onclick=closePremium;
document.getElementById('restorePremium')?.addEventListener('click',()=>window.JARVIS.restorePurchases());
document.getElementById('premiumModal').addEventListener('click',e=>{if(e.target.id==='premiumModal')closePremium()});
document.querySelectorAll('[data-buy]').forEach(btn=>btn.addEventListener('click',()=>window.JARVIS.purchase(btn.dataset.buy)));


/* ===== V53 : fonctions réellement réservées à Premium ===== */
// Graphics Core et thèmes de couleur du HUD. (L'app étant open source, ce n'est pas une protection
// technique : c'est l'offre commerciale. Les fonctions serveur, elles, se vérifient côté serveur.)
function askPremium(reason){
  openPremium();
  const st=document.getElementById('premiumStatus');
  if(st && !premiumState.active) st.textContent='⭐ '+reason+' — STATUT : GRATUIT';
}
(function(){
  const theme=document.getElementById('themeColor');
  if(!theme) return;
  const free=theme.options[0]?.value;
  // Écouteur ajouté AVANT celui des réglages : on annule le changement si l'utilisateur n'est pas Premium.
  theme.addEventListener('change',()=>{
    if(premiumState.active || theme.value===free) return;
    theme.value=free;
    askPremium('Les thèmes de couleur du HUD sont inclus dans Premium.');
  });
  window.addEventListener('load',()=>{
    // Thème enregistré avant la fin d'un abonnement, ou commande vocale « rouge » : retour au thème gratuit.
    if(typeof applySettings==='function'){
      const original=applySettings;
      applySettings=function(){ if(!premiumState.active && theme.value!==free) theme.value=free; return original.apply(this,arguments); };
      if(!premiumState.active && theme.value!==free){ theme.value=free; applySettings(); }
    }
  });
})();
