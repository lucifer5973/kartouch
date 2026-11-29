/* Kartouch — compat.js : fenêtre « Ce que Kartouch peut faire ».
   Pour chaque console : où le jeu tourne (PC / téléphone), ce qu'il faut fournir, formats acceptés.
   Sur PC, une colonne « Ton PC » indique l'état réel (prêt, s'installera tout seul, BIOS manquant…). */
(function(){
  const $c=id=>document.getElementById(id);
  const modal=$c('compatModal'); if(!modal) return;

  // need : rien | bios | keys | firmware | system. web = tourne dans la fenêtre Kartouch sur PC.
  const CONSOLES=[
    {name:'Game Boy / Color / Advance', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.gb .gbc .gba (.zip)', web:true},
    {name:'NES', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.nes (.zip)', web:true},
    {name:'Super Nintendo', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.sfc .smc (.zip)', web:true},
    {name:'Nintendo 64', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.n64 .z64 .v64', web:true},
    {name:'Nintendo DS', pc:'Dans Kartouch (option : melonDS)', android:'Intégré', need:'rien', formats:'.nds', web:true, engine:'melonds'},
    {name:'PlayStation 1', pc:'Dans Kartouch (DuckStation si tu as le BIOS)', android:'Intégré', need:'rien', note:'Le BIOS PS1 est facultatif : il améliore la compatibilité.', formats:'.cue + .bin, .chd, .pbp, .iso', web:true, engine:'duckstation', bios:'duckstation', biosOptional:true},
    {name:'PSP', pc:'PPSSPP (installé tout seul)', android:'Intégré', need:'rien', formats:'.iso .cso .pbp .chd', engine:'ppsspp'},
    {name:'PlayStation 2', heavy:true, pc:'Sans BIOS : Play! · avec ton BIOS : PCSX2 (installés tout seuls)', android:'App ARMSX2 (Play Store)', need:'rien', note:'Sans BIOS, Play! fait tourner une partie des jeux. Pour la meilleure compatibilité (PCSX2) : le BIOS de <b>ta</b> PS2 (fichier .bin de 4 Mo), copié depuis ta console. Kartouch ne peut pas le fournir. <b>Sur téléphone (ARMSX2), ce BIOS est obligatoire.</b>', formats:'.iso .chd .cso', engine:'pcsx2', bios:'pcsx2', ps2:true},
    {name:'GameCube / Wii', heavy:true, pc:'Dolphin (installé tout seul)', android:'App Dolphin (Play Store)', need:'rien', formats:'.iso .rvz .gcz .wbfs .ciso', engine:'dolphin'},
    {name:'Dreamcast', pc:'Flycast (installé tout seul)', android:'Intégré', need:'rien', note:'Quelques jeux demandent le BIOS de ta Dreamcast.', formats:'.gdi .cdi .chd', engine:'flycast'},
    {name:'Nintendo 3DS', heavy:true, pc:'Azahar (installé tout seul)', android:'App Azahar (Play Store)', need:'keys', note:'Jeux déchiffrés directement ; jeux chiffrés : clés issues de <b>ta</b> 3DS.', formats:'.3ds .cci .cia', engine:'azahar'},
    {name:'Wii U', pc:'Cemu (installé tout seul)', android:'—', need:'keys', note:'Jeux déchiffrés (.rpx) directement ; images .wud/.wux : fichier keys.txt issu de <b>ta</b> console.', formats:'.wud .wux .wua .rpx', engine:'cemu'},
    {name:'PS Vita', pc:'Vita3K (installé tout seul)', android:'—', need:'firmware', note:'Firmware officiel de la Vita, téléchargeable gratuitement sur le site de Sony, à installer une fois dans Vita3K.', formats:'.vpk .zip', engine:'vita3k'},
    {name:'PlayStation 3', pc:'RPCS3 (installé tout seul)', android:'—', need:'firmware', note:'Firmware officiel PS3UPDAT.PUP, gratuit sur le site de Sony. PC puissant nécessaire.', formats:'dossier du jeu, .iso', engine:'rpcs3'},
    {name:'Xbox', pc:'xemu (installé tout seul)', android:'—', need:'system', note:'Fichiers système de <b>ta</b> Xbox : boot ROM, BIOS et disque dur.', formats:'.iso (xiso)', engine:'xemu'},
    {name:'Xbox 360', pc:'Xenia (installé tout seul)', android:'—', need:'rien', note:'Expérimental : une partie des jeux seulement, PC puissant conseillé.', formats:'.iso .xex', engine:'xenia'},
    // V93 — nouvelles consoles (émulateurs sous licence libre)
    {name:'Mega Drive / Genesis', pc:'ClownMDEmu (installé tout seul)', android:'Intégré', need:'rien', formats:'.md .gen .smd (.zip)', engine:'clownmdemu', core:'clownmdemu'},
    {name:'Master System / Game Gear', pc:'Gearsystem (installé tout seul)', android:'Intégré', need:'rien', formats:'.sms .gg .sg (.zip)', engine:'gearsystem', core:'gearsystem'},
    {name:'Sega Saturn', pc:'Dans Kartouch', android:'Intégré', need:'rien', heavy:true, note:'Fonctionne sans BIOS ; certains jeux tournent mieux avec le BIOS de ta Saturn.', formats:'.cue + .bin, .iso', web:true, core:'yabause'},
    {name:'PC Engine / TurboGrafx-16', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.pce (.zip)', web:true, core:'mednafen_pce_fast'},
    {name:'Atari 2600', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.a26 (.zip)', web:true, core:'stella2014'},
    {name:'Atari 7800', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.a78 (.zip)', web:true, core:'prosystem'},
    {name:'Neo Geo Pocket / Color', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.ngp .ngc (.zip)', web:true, core:'mednafen_ngp'},
    {name:'WonderSwan / Color', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.ws .wsc (.zip)', web:true, core:'mednafen_wswan'},
    {name:'Virtual Boy', pc:'Dans Kartouch', android:'Intégré', need:'rien', formats:'.vb .vboy (.zip)', web:true, core:'mednafen_vb'},
    {name:'DOS', pc:'Dans Kartouch', android:'Intégré', need:'rien', note:'Le jeu dans un .zip, tel quel. Clavier conseillé.', formats:'.zip (avec .exe), .dosz', web:true, core:'dosbox_pure'},
    {name:'Amiga', pc:'Dans Kartouch', android:'Intégré', need:'rien', note:'Marche sans Kickstart (remplacement libre AROS) ; le Kickstart de ton Amiga améliore la compatibilité.', formats:'.adf .hdf .lha', web:true, core:'puae'},
    {name:'Commodore 64', pc:'Dans Kartouch', android:'Intégré', need:'rien', note:'Clavier conseillé.', formats:'.d64 .t64 .prg .crt .tap', web:true, core:'vice_x64sc'}
  ];
  const NEED={
    rien:['ok','Rien : ton jeu suffit'],
    bios:['warn','Le BIOS de ta console'],
    keys:['warn','Parfois : les clés de ta console'],
    firmware:['warn','Le firmware officiel (gratuit)'],
    system:['warn','Les fichiers système de ta console'],
    none:['no','—']
  };

  async function pcState(c, setup){
    if(!c.engine) return c.web?['ok','✅ Prêt']:['no','—'];
    const e=setup?.engines?.[c.engine];
    // V70 — PS2 : sans BIOS, Play! prend le relais (si le bridge le connaît et que l'option est active).
    if(c.ps2 && !((setup?.bios?.pcsx2?.found)||[]).length){
      const p=setup?.engines?.play, on=(()=>{ try{ return localStorage.getItem('jarvisPs2Play')!=='0'; }catch(x){ return true; } })();
      if(p && on) return p.ok?['ok','✅ Prêt (Play!, sans BIOS)']:p.installable?['ok','⬇ Play! s’installera tout seul']:['warn','⚠ Émulateur à installer'];
    }
    if(c.bios && !c.biosOptional && !((setup?.bios?.[c.bios]?.found)||[]).length) return ['warn','🔑 BIOS à ajouter'];
    if(c.web) return ['ok','✅ Prêt'];
    if(e?.ok) return ['ok','✅ Prêt'];
    if(e?.installable) return ['ok','⬇ S’installera tout seul'];
    return ['warn','⚠ Émulateur à installer'];
  }

  // V92 — sur téléphone / tablette : état réel de l'appareil (intégré, appli installée ou à installer).
  function mobileState(c, apps){
    if(c.android==='Intégré'){
      // V93 — cœur absent de cette version de l'APK (fabriquée avant l'ajout de la console)
      if(c.core && bridgeState?.cores && Object.keys(bridgeState.cores).length && !bridgeState.cores[c.core] && !(c.web)) return ['warn','⬆ Mets l’appli à jour<small>Émulateur pas encore inclus</small>'];
      return ['ok','✅ Prêt'];
    }
    if(/^App /.test(c.android) && c.engine){
      const e=apps?.[c.engine];
      const name=c.android.replace(/^App\s+/,'').replace(/\s*\(Play Store\)/,'');
      if(e?.ok) return ['ok','✅ '+escapeHtml(e.label||name)+' installé'+(c.heavy?'<small>Appareil puissant conseillé</small>':'')];
      return ['warn',`<button type="button" class="compat-install" onclick="AndroidLauncher().openStore({engine:'${c.engine}'})">⬇ Installer ${escapeHtml(name)}</button><small>Gratuit, sur le Play Store${c.heavy?' · appareil puissant conseillé':''}</small>`];
    }
    if(c.pc==='Non disponible') return ['no','❌ Non disponible'];
    return ['no','❌ Pas sur téléphone<small>Joue-le sur PC</small>'];
  }

  async function render(){
    const body=$c('compatBody');
    let setup=null, apps=null;
    const pc=!IS_ANDROID && !!window.JARVIS_BRIDGE_TOKEN;
    if(pc){ try{ setup=await bridgeGet('/setup'); }catch(e){} }
    if(IS_ANDROID){ try{ apps=(await AndroidLauncher()?.listEmulators())?.engines||{}; }catch(e){ apps={}; } }
    const rows=[];
    for(const c of CONSOLES){
      const [cls,txt]=NEED[c.need];
      const state=pc?await pcState(c,setup):IS_ANDROID?mobileState(c,apps):null;
      rows.push(`<tr><td><b>${c.name}</b><small>${c.formats}</small></td><td>${escapeHtml(c.pc)}</td><td>${escapeHtml(c.android)}</td>`
        +`<td><span class="compat-${cls}">${txt}</span>${c.note?`<small>${c.note}</small>`:''}</td>`
        +(pc?`<td><span class="compat-${state[0]}">${state[1]}</span></td>`:IS_ANDROID?`<td class="compat-${state[0]}">${state[1]}</td>`:'')+`</tr>`);
    }
    body.innerHTML=`<p class="compat-intro">Tu fournis <b>tes propres jeux</b> (copiés depuis tes disques ou cartouches). Kartouch s'occupe du reste : il reconnaît la console, installe l'émulateur et lance le jeu. Il ne télécharge jamais de jeu ni de BIOS, ce sont des logiciels protégés.</p>`
      +`<div class="compat-scroll"><table class="compat-table"><thead><tr><th>Console</th><th>Sur PC</th><th>Sur téléphone</th><th>Ce qu'il te faut</th>${pc?'<th>Ton PC</th>':IS_ANDROID?'<th>Cet appareil</th>':''}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
      +`<p class="compat-foot">📋 <a href="#" onclick="document.getElementById('compatModal').classList.remove('open');openPlayable();return false">Voir la liste des jeux PS2 jouables</a> (base officielle de PCSX2).</p>`
      +`<p class="compat-foot">🎮 Manette : toute manette USB ou Bluetooth reconnue par le navigateur (appuie sur un bouton pour l'activer). 🔑 Un BIOS se copie depuis ta console avec un outil gratuit ; ensuite, Kartouch l'installe en un clic (assistant 🧭).</p>`;
  }

  window.openCompat=()=>{ modal.classList.add('open'); render(); };
  $c('compatBtn')?.addEventListener('click',window.openCompat);
  $c('setupCompat')?.addEventListener('click',()=>{ $c('closeSetup')?.click(); window.openCompat(); });
  modal.querySelector('[data-close-feature]')?.addEventListener('click',()=>modal.classList.remove('open'));
  modal.addEventListener('click',e=>{ if(e.target===modal) modal.classList.remove('open'); });
})();
