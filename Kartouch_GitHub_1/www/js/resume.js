/* Kartouch — resume.js : « Continuer » en un clic.
   - Pendant une partie dans le navigateur, un point de reprise est enregistré en silence toutes les minutes,
     quand l'app passe en arrière-plan et avant de changer de jeu (emplacement dédié n° 9).
   - « JOUER » démarre toujours normalement (choix de la V36 pour éviter les blocages de progression) ;
     seul « CONTINUER », choisi explicitement, recharge le point de reprise.
   - Sur Android (lecteur intégré), la reprise est gérée par le lecteur ; ailleurs (émulateur PC ou app
     externe), « Continuer » relance simplement le jeu. */
const RESUME_SLOT = 9;
let resumeRequestId = null;     // jeu à reprendre au prochain démarrage (navigateur)
let resumeSaving = false;

function resumeKey(){ return `${stateBaseKey()}.slot${RESUME_SLOT}.state`; }

async function saveResumePoint(reason){
  const emu = window.EJS_emulator, gm = emu?.gameManager;
  if(resumeSaving || !emulatorStarted || !currentGameId || typeof gm?.getState !== 'function' || !emu.storage?.states?.put) return false;
  resumeSaving = true;
  try{
    const state = await Promise.resolve(gm.getState());
    if(!state) return false;
    await emu.storage.states.put(resumeKey(), state);
    tagStateCore(resumeKey());
    const g = await dbGet(currentGameId);
    if(g){ g.resumeAt = Date.now(); await dbPut(g); libraryGames = await dbAll(); }
    logDiag('REPRISE', 'Point de reprise enregistré (' + reason + ')', 'ok');
    return true;
  }catch(e){ logDiag('REPRISE', e.message || String(e), 'warn'); return false; }
  finally{ resumeSaving = false; }
}

// V115 — Quitter instantané : la partie est figée tout de suite (quelques millisecondes, pendant que le jeu tourne
// encore), puis rangée en arrière-plan pendant que le joueur voit déjà l'accueil.
async function grabResumeState(){
  const emu = window.EJS_emulator, gm = emu?.gameManager;
  if(!emulatorStarted || !currentGameId || typeof gm?.getState !== 'function' || !emu.storage?.states?.put) return null;
  try{
    const state = await Promise.resolve(gm.getState());
    return state ? { state, key: resumeKey(), core: window.EJS_core || '', gameId: currentGameId, storage: emu.storage } : null;
  }catch(e){ return null; }
}
async function storeResumeState(snap){
  if(!snap) return false;
  try{
    await snap.storage.states.put(snap.key, snap.state);
    try{ localStorage.setItem('jarvisStateCore:' + snap.key, snap.core); }catch(e){}
    const g = await dbGet(snap.gameId); if(g){ g.resumeAt = Date.now(); await dbPut(g); }
    logDiag('REPRISE', 'Point de reprise enregistré (quit)', 'ok');
    return true;
  }catch(e){ logDiag('REPRISE', e.message || String(e), 'warn'); return false; }
}

async function loadResumePoint(){
  const emu = window.EJS_emulator, gm = emu?.gameManager;
  if(typeof gm?.loadState !== 'function' || !emu.storage?.states?.get) return false;
  if(!stateCoreOk(resumeKey())) return 'incompatible';
  const state = await emu.storage.states.get(resumeKey());
  if(!state) return false;
  await Promise.resolve(gm.loadState(state));
  return true;
}

// Enregistrements automatiques
// V60 : une capture d'état bloque le jeu un instant (coupure du son), surtout pour les gros états (DS, PS1).
// On l'évite donc pendant que le joueur joue : toutes les 5 minutes seulement, et surtout quand il quitte
// la fenêtre, change de jeu ou ferme Kartouch.
setInterval(() => { saveResumePoint('auto'); }, 5 * 60000);
let lastBlurSave = 0;
window.addEventListener('blur', () => { if(Date.now() - lastBlurSave > 60000){ lastBlurSave = Date.now(); saveResumePoint('fenêtre quittée'); } });
window.addEventListener('pagehide', () => { saveResumePoint('fermeture'); });
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') saveResumePoint('arrière-plan'); });
{
  const stopBefore = stopOldEmulator;
  stopOldEmulator = async function(){ await saveResumePoint('changement de jeu'); return stopBefore.apply(this, arguments); };
}

// Après le démarrage du jeu demandé avec « Continuer », on recharge le point de reprise.
setInterval(async () => {
  if(!resumeRequestId || !emulatorStarted || resumeRequestId !== currentGameId) return;
  const id = resumeRequestId; resumeRequestId = null;
  await new Promise(r => setTimeout(r, 800)); // laisse le cœur finir son initialisation
  try{
    // V119 — partie plus récente sur un autre appareil (compte Kartouch) : reprise de celle-là.
    const cloud = window.KARTOUCH_CLOUD ? await window.KARTOUCH_CLOUD.takePending(id) : null;
    if(cloud?.ok){ setMessage(cloud.msg, 'ok'); logDiag('REPRISE', 'Reprise depuis un autre appareil pour ' + id, 'ok'); return; }
    const ok = await loadResumePoint();
    if(ok === 'incompatible') setMessage('▶ Le point de reprise vient d’une ancienne version de l’émulateur (il donnerait un écran blanc) : le jeu démarre normalement. Tes sauvegardes faites dans le jeu ne sont pas touchées.', 'warn');
    else setMessage(ok ? '↺ Partie reprise là où tu t’étais arrêté.' : '▶ Aucun point de reprise pour ce jeu : nouvelle partie.', ok ? 'ok' : 'warn');
  }catch(e){ setMessage('▶ Point de reprise illisible : nouvelle partie.', 'warn'); logDiag('REPRISE', e.message || String(e), 'warn'); }
  if(id) logDiag('REPRISE', 'Reprise demandée pour ' + id, 'info');
}, 500);

// Lance un jeu de la bibliothèque, en mode « Continuer » si demandé.
async function playLibraryGame(g, resume){
  if(!g) return;
  // Navigateur : currentGameId n'est changé qu'APRÈS l'arrêt du jeu en cours, pour que son point de
  // reprise soit bien rattaché à lui (et pas au nouveau jeu).
  if(g.androidFile){
    currentGameId = g.id;
    resumeAndroidRequested = !!resume;
    const mf = makeAndroidFile(g.androidFile);
    await startRom(mf, [mf, ...(g.siblings || []).map(makeAndroidFile)]);
    return;
  }
  if(g.native){ currentGameId = g.id; await launchStoredGame(g); return; }
  const f = await gameFile(g);
  if(!f){ alert('Cette sauvegarde de bibliothèque est invalide. Recharge la ROM depuis le bouton LOAD ROM.'); return; }
  resumeRequestId = resume ? g.id : null;
  setHomeMode(false);
  await startRom(f);
  currentGameId = g.id;
  if(resume) resumeRequestId = g.id;
}

function timeAgo(t){
  const m = Math.round((Date.now() - t) / 60000);
  if(m < 1) return 'à l’instant';
  if(m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if(h < 24) return `il y a ${h} h`;
  return 'le ' + new Date(t).toLocaleDateString('fr-FR');
}

// Grande tuile « Continuer » en haut de l'accueil.
function renderContinue(){
  const box = $('homeContinue'); if(!box) return;
  const g = [...libraryGames].filter(x => x.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed)[0];
  if(!g){ box.innerHTML = ''; return; }
  const where = g.native ? (g.native.android ? (String(g.native.engine).startsWith('core:') ? 'Lecteur Kartouch' : 'App externe') : 'Émulateur PC') : 'Navigateur';
  const detail = g.resumeAt ? `Point de reprise ${timeAgo(g.resumeAt)}` : (g.native && !g.native.android ? 'Relance directe dans l’émulateur PC' : `Dernière partie ${timeAgo(g.lastPlayed)}`);
  box.innerHTML = `<div class="home-continue"><div class="hc-text"><div class="hc-kicker">CONTINUER</div><h3 title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</h3><p>${escapeHtml(g.system || '')} · ${escapeHtml(where)} · ${escapeHtml(detail)}</p></div><button type="button" id="homeContinueBtn">▶ CONTINUER</button></div>`;
  $('homeContinueBtn').onclick = () => playLibraryGame(g, true);
}
{
  const renderHomeBefore = renderHome;
  renderHome = function(){ const r = renderHomeBefore.apply(this, arguments); renderContinue(); return r; };
}
renderContinue();
