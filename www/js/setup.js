/* Kartouch — setup.js : assistant de configuration (premier lancement, puis bouton 🧭 ASSISTANT).
   Fait le point console par console : émulateur, BIOS, et propose l'action qui débloque la situation.
   Kartouch ne fournit aucun BIOS : il vérifie seulement ceux que l'utilisateur a placés. */
(function(){
  const $s=id=>document.getElementById(id);
  const modal=$s('setupModal'); if(!modal) return;
  const body=$s('setupBody');
  const SEEN_KEY='jarvisSetupSeenV54';

  const PC_ROWS=[
    {name:'PSP',engine:'ppsspp'},
    {name:'PlayStation 1',engine:'duckstation',bios:'duckstation',webFallback:true},
    {name:'PlayStation 2',engine:'pcsx2',bios:'pcsx2'},
    {name:'GameCube / Wii',engine:'dolphin'},
    {name:'Dreamcast',engine:'flycast'},
    {name:'Nintendo DS',engine:'melonds',webFallback:true},
    {name:'Wii U',engine:'cemu',note:'Les images .wud/.wux chiffrées demandent le fichier keys.txt issu de ta console.'},
    {name:'Xbox',engine:'xemu',xemu:true},
    {name:'Xbox 360',engine:'xenia'},
    {name:'Nintendo 3DS',engine:'azahar'},
    {name:'PS Vita',engine:'vita3k',note:'Installe le firmware officiel depuis le menu File de Vita3K.'}
  ];
  const ICON={ok:'✅',warn:'⚠️',off:'○',no:'❌'};
  const btn=(label,attrs)=>`<button type="button" ${attrs}>${label}</button>`;
  const row=(state,title,detail,actions='')=>`<div class="setup-row setup-${state}"><div class="setup-icon">${ICON[state]}</div><div class="setup-text"><b>${escapeHtml(title)}</b><small>${detail}</small></div><div class="setup-actions">${actions}</div></div>`;

  async function renderPc(){
    let st;
    try{ st=await bridgeGet('/setup'); }
    catch(e){
      body.innerHTML=row('no','Desktop Bridge non connecté',escapeHtml(e.message)+'<br>Ferme cet onglet et lance <b>start-jarvis-pc.bat</b> : c’est lui qui fait le lien avec les émulateurs du PC.');
      return;
    }
    const rows=[];
    // V94 — la copie locale se télécharge toute seule au lancement du bridge.
    const dl=st.emulatorjsDownload||{};
    rows.push(st.emulatorjsLocal
      ? row('ok','Consoles rétro dans la fenêtre Kartouch','Moteur EmulatorJS installé dans Kartouch : fonctionne hors ligne.')
      : dl.state==='running'
        ? row('warn','Consoles rétro dans la fenêtre Kartouch','⏳ Téléchargement en cours (une seule fois). Tu peux déjà jouer : en attendant, le moteur passe par Internet.')
        : row('warn','Consoles rétro dans la fenêtre Kartouch','Moteur chargé depuis Internet pour l’instant.'+(dl.message?' <small>'+escapeHtml(dl.message)+'</small>':'')+' <button type="button" onclick="bridgePost(\'/setup/emulatorjs\',{}).then(()=>setTimeout(window.openSetupAssistant,800))">Télécharger maintenant</button>'));
    let ready=0;
    for(const c of PC_ROWS){
      const e=st.engines[c.engine]||{}, info=ENGINE_INFO[c.engine]||{label:c.engine,url:''};
      if(SELF_INSTALL.has(c.engine) && !e.ok) continue; // V124 — 3DS / Wii U : seulement si installés par le joueur
      const dl=e.installable
        ? btn('⬇ INSTALLER',`data-install="${c.engine}"`)
        : btn('⬇ TÉLÉCHARGER',`data-url="${info.url}"`)+btn('📁 DOSSIER ENGINES','data-folder="engines"');
      if(!e.ok){
        // Rien à faire : l'émulateur s'installe tout seul au premier jeu de cette console.
        rows.push(row('off',`${c.name} — ${info.label} pas encore installé`,
          e.installable
            ? `Rien à faire : il s'installera tout seul (site officiel ${escapeHtml(e.source?.home||'')}) au premier jeu ${escapeHtml(c.name)}. Ou clique ⬇ INSTALLER maintenant.`
            : (c.webFallback?'Facultatif : les jeux PS1 tournent aussi dans le navigateur. ':`Facultatif : pour jouer aux jeux ${escapeHtml(c.name)}, `)+`installe ${escapeHtml(info.label)}, ou décompresse-le dans <b>engines\\${c.engine}\\</b>, puis clique ↻ REVÉRIFIER.`,dl));
        continue;
      }
      const open=btn('▶ OUVRIR '+escapeHtml(info.label.toUpperCase()),`data-open="${c.engine}"`);
      if(c.bios){
        const b=st.bios[c.bios]||{found:[]};
        if(!b.found.length){
          rows.push(row('warn',`${c.name} — BIOS manquant`,`${escapeHtml(info.label)} est installé, mais aucun BIOS trouvé. Clique sur 💾 IMPORTER MON BIOS et choisis le BIOS copié depuis <b>ta</b> console : Kartouch le vérifie, l'installe et règle ${escapeHtml(info.label)}.`,
            btn('💾 IMPORTER MON BIOS',`data-import-bios="${c.engine}"`)+btn('📁 DOSSIER BIOS',`data-folder="bios" data-engine="${c.engine}"`)+open));
          continue;
        }
        rows.push(row('ok',`${c.name} — prêt`,`${escapeHtml(info.label)} · BIOS trouvé : ${escapeHtml(b.found.slice(0,3).join(', '))}`,open)); ready++; continue;
      }
      if(c.xemu && !st.xemu.configured){
        rows.push(row('warn',`${c.name} — fichiers système à configurer`,`xemu a besoin des fichiers de <b>ta</b> console (BIOS, EEPROM flash, disque dur) : ${escapeHtml(st.xemu.missing.join(', '))}. Ouvre xemu → Settings → System pour les indiquer.`,open));
        continue;
      }
      rows.push(row('ok',`${c.name} — prêt`,escapeHtml(info.label)+(c.note?' · '+escapeHtml(c.note):''),open)); ready++;
    }
    body.innerHTML=`<p class="setup-summary"><b>${ready}</b> console(s) « lourdes » prêtes sur ${PC_ROWS.length}. Les jeux sont copiés dans <b>${escapeHtml(st.gamesDir)}</b>.</p>`+rows.join('');
  }

  async function renderAndroid(){
    const st=await refreshBridge(true);
    if(!st.connected){ body.innerHTML=row('no','Plugin Android indisponible',escapeHtml(st.error)); return; }
    let files={system:[],ps2:[]};
    try{ files=await AndroidLauncher().listSystemFiles(); }catch(e){}
    const core=c=>!!st.cores?.[c], app=e=>!!st.engines?.[e]?.ok;
    const store=e=>btn('▶ PLAY STORE',`data-store="${e}"`), bios=btn('💾 IMPORTER UN BIOS','data-bios="1"');
    const rows=[];
    rows.push(row('ok','Consoles rétro (GB, GBA, NES, SNES, N64, DS)','Intégrées à Kartouch.'));
    rows.push(core('ppsspp')||app('ppsspp')?row('ok','PSP — prête',core('ppsspp')?'Intégrée à Kartouch.':'App PPSSPP.'):row('no','PSP',"Installe PPSSPP.",store('ppsspp')));
    rows.push(core('pcsx_rearmed')
      ? row(files.system.length?'ok':'ok','PlayStation 1 — prête','Intégrée à Kartouch'+(files.system.length?` · BIOS : ${escapeHtml(files.system.slice(0,2).join(', '))}`:' · BIOS facultatif (améliore la compatibilité).'),files.system.length?'':bios)
      : app('duckstation')?row('ok','PlayStation 1 — prête','App DuckStation.'):row('no','PlayStation 1','Aucun émulateur PS1.',store('duckstation')));
    if(core('armsx2')) rows.push(files.ps2.length?row('ok','PlayStation 2 — prête',`Intégrée · BIOS : ${escapeHtml(files.ps2[0])}`):row('warn','PlayStation 2 — BIOS manquant','Importe le BIOS de ta PS2.',bios));
    else rows.push(app('pcsx2')?row('ok','PlayStation 2 — prête','App '+escapeHtml(st.engines.pcsx2.label||'PS2')+' (configure son BIOS dans l’app).'):row('off','PlayStation 2','Facultatif : installe ARMSX2 (téléphone puissant conseillé).',store('pcsx2')));
    rows.push(app('dolphin')?row('ok','GameCube / Wii — prête','App Dolphin.'):row('off','GameCube / Wii','Facultatif : installe Dolphin.',store('dolphin')));
    rows.push(core('flycast')||app('flycast')?row('ok','Dreamcast — prête',core('flycast')?'Intégrée à Kartouch.':'App Flycast.'):row('off','Dreamcast','Facultatif : installe Flycast.',store('flycast')));
    if(app('azahar')) rows.push(row('ok','3DS — prête','App '+escapeHtml(st.engines.azahar.label||'Azahar')+' installée par toi.'));
    rows.push(row('off','Xbox, Xbox 360, PS3','Pas d’émulateur Android fiable : utilise Kartouch sur PC.'));
    body.innerHTML=rows.join('');
  }

  async function render(){
    body.innerHTML='<p>Analyse en cours…</p>';
    if(IS_ANDROID) await renderAndroid(); else await renderPc();
    body.querySelectorAll('[data-url]').forEach(b=>b.onclick=()=>window.open(b.dataset.url,'_blank','noopener'));
    body.querySelectorAll('[data-import-bios]').forEach(b=>b.onclick=async()=>{
      const r=await importBiosFile(b.dataset.importBios);
      if(r){ setStatus('Prêt','ok'); setMessage('✅ BIOS '+escapeHtml(r.file)+' installé et sélectionné.','ok'); }
      render();
    });
    body.querySelectorAll('[data-install]').forEach(b=>b.onclick=async()=>{
      b.disabled=true; b.textContent='⏳ INSTALLATION…';
      const ok=await autoInstallEngine(b.dataset.install);
      if(ok){ setStatus('Prêt','ok'); setMessage('✅ '+escapeHtml(ENGINE_INFO[b.dataset.install]?.label||b.dataset.install)+' installé.','ok'); }
      render();
    });
    body.querySelectorAll('[data-open]').forEach(b=>b.onclick=async()=>{ try{ await bridgePost('/open-engine',{engine:b.dataset.open}); b.textContent='✔ OUVERT'; }catch(e){ alert(e.message); } });
    body.querySelectorAll('[data-folder]').forEach(b=>b.onclick=async()=>{ try{ const r=await bridgePost('/open-folder',{what:b.dataset.folder,engine:b.dataset.engine}); b.title=r.path; b.textContent='✔ '+b.textContent.replace(/^📁 /,''); }catch(e){ alert(e.message); } });
    body.querySelectorAll('[data-store]').forEach(b=>b.onclick=()=>AndroidLauncher().openStore({engine:b.dataset.store}));
    body.querySelectorAll('[data-bios]').forEach(b=>b.onclick=async()=>{ try{ await AndroidLauncher().importBios(); render(); }catch(e){ alert(e.message); } });
  }

  window.openSetupAssistant=()=>{ modal.classList.add('open'); render(); };
  $s('setupRefresh').onclick=render;
  $s('closeSetup').onclick=()=>{ modal.classList.remove('open'); try{ localStorage.setItem(SEEN_KEY,'1'); }catch(e){} };
  for(const id of ['openSetup','homeSetup']) $s(id)?.addEventListener('click',window.openSetupAssistant);

  // Premier lancement : l'assistant s'ouvre tout seul (une seule fois).
  window.addEventListener('load',()=>{
    let seen=false; try{ seen=!!localStorage.getItem(SEEN_KEY); }catch(e){}
    if(!seen && (window.JARVIS_BRIDGE_TOKEN || IS_ANDROID)) setTimeout(window.openSetupAssistant,600);
  });
})();

/* V54.1 : la touche Échap ferme toutes les fenêtres, pas seulement Cheats / Graphics / Premium. */
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  const open=[...document.querySelectorAll('.feature-modal.open,.premium-modal.open,.engine-modal.open,.cheat-modal.open,.graphics-modal.open,.auth-modal.open')];
  const top=open[open.length-1]; if(!top) return;
  if(top.id==='setupModal'){ document.getElementById('closeSetup')?.click(); return; }
  top.classList.remove('open'); top.setAttribute('aria-hidden','true');
});

/* V58 : émulateurs PC en plein écran (activé par défaut). */
(function(){
  const box=document.getElementById('nativeFullscreen'); if(!box) return;
  try{ box.checked=localStorage.getItem('jarvisNativeFullscreen')!=='0'; }catch(e){}
  box.addEventListener('change',()=>{ try{ localStorage.setItem('jarvisNativeFullscreen',box.checked?'1':'0'); }catch(e){} });
})();

/* V63 : jeux DS sur PC avec melonDS (désactivé par défaut : la DS reste dans Kartouch) ; mode fluide DS (activé). */
(function(){
  const fl=document.getElementById('dsSmooth');
  if(fl){
    try{ fl.checked=localStorage.getItem('jarvisDsSmooth')!=='0'; }catch(e){}
    fl.addEventListener('change',()=>{ try{ localStorage.setItem('jarvisDsSmooth',fl.checked?'1':'0'); }catch(e){} if(typeof applyDsTouch==='function') applyDsTouch(window.EJS_core); });
  }
  const box=document.getElementById('dsNative');
  if(box){
    try{ box.checked=localStorage.getItem('jarvisDsNative')==='1'; }catch(e){}
    box.addEventListener('change',()=>{ try{ localStorage.setItem('jarvisDsNative',box.checked?'1':'0'); }catch(e){} });
  }
  // V70 — PS2 sans BIOS : Play! (activé par défaut). Décoché → Kartouch demande le BIOS pour PCSX2.
  const p2=document.getElementById('ps2Play'); if(!p2) return;
  try{ p2.checked=localStorage.getItem('jarvisPs2Play')!=='0'; }catch(e){}
  p2.addEventListener('change',()=>{ try{ localStorage.setItem('jarvisPs2Play',p2.checked?'1':'0'); }catch(e){} });
})();

/* V64 — manettes : détection en direct et message clair.
   Les navigateurs ne montrent une manette à la page qu'après l'appui d'un bouton, fenêtre Kartouch active. */
(function(){
  const sig=()=>[...(navigator.getGamepads?navigator.getGamepads():[])].filter(Boolean).map(p=>p.index+':'+p.id).join('|');
  let last=null, timer=null;
  function poll(){
    const modal=document.getElementById('controllerModal');
    if(!modal?.classList.contains('open')){ clearInterval(timer); timer=null; last=null; return; }
    const s=sig(); if(s!==last){ last=s; if(typeof scanGamepads==='function') scanGamepads(); hint(); }
  }
  function hint(){
    const st=document.getElementById('controllerStatus');
    if(!st || sig()) return;
    st.innerHTML='Aucune manette détectée. <b>Clique dans la fenêtre Kartouch, puis appuie sur le bouton A</b> de ta manette (le navigateur ne la montre qu’après un appui).'
      +'<br><small>Toujours rien ? Ferme Steam (il peut garder la manette pour lui), rebranche-la en USB, puis vérifie-la sur un testeur de manette en ligne dans ce même navigateur : si le testeur ne la voit pas non plus, le problème vient de Windows ou du navigateur, pas de Kartouch.</small>';
  }
  document.getElementById('controllerBtn')?.addEventListener('click',()=>{ if(!timer) timer=setInterval(poll,500); setTimeout(hint,50); });
  window.addEventListener('gamepadconnected',e=>{
    const name=(e.gamepad?.id||'manette').replace(/\s*\(.*$/,'');
    if(typeof logDiag==='function') logDiag('INPUT','Manette connectée : '+name,'ok');
    if(typeof setMessage==='function' && typeof escapeHtml==='function') setMessage('🎮 Manette connectée : <b>'+escapeHtml(name)+'</b> — elle commande le joueur 1.','ok');
  });
})();
