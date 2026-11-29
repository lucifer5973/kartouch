/* Kartouch — playable.js : « 📋 JEUX JOUABLES ».
   Liste réelle des jeux PS2 qui fonctionnent, d'après la base officielle de PCSX2 (GameIndex.yaml : environ
   11 000 versions de jeux, chacune notée de « ne démarre pas » à « parfait »). Recherche, filtre, et état de
   TES jeux PS2 (numéro de série lu sur le disque). Ailleurs, Kartouch affiche cette note avant le lancement. */
(function(){
  const $p=id=>document.getElementById(id);
  const modal=$p('playableModal'); if(!modal) return;
  const URL_GI='https://raw.githubusercontent.com/PCSX2/pcsx2/master/bin/resources/GameIndex.yaml';
  const LEVELS=[
    {k:6,label:'Parfait',cls:'ok',desc:'aucun défaut connu'},
    {k:5,label:'Jouable',cls:'ok',desc:'du début à la fin'},
    {k:4,label:'En jeu',cls:'warn',desc:'démarre, mais gros défauts'},
    {k:3,label:'Menus',cls:'no',desc:'ne dépasse pas les menus'},
    {k:2,label:'Intro',cls:'no',desc:'ne dépasse pas l’introduction'},
    {k:1,label:'Ne démarre pas',cls:'no',desc:''},
    {k:0,label:'Non testé',cls:'no',desc:''}
  ];
  const LV=Object.fromEntries(LEVELS.map(l=>[l.k,l]));
  let data=null;

  function parseGameIndex(text){
    const out=[]; let cur=null;
    const unq=v=>v.trim().replace(/^(["'])(.*)\1$/,'$2').replace(/\\"/g,'"');
    for(const line of text.split(/\r?\n/)){
      let m=line.match(/^([A-Z]{4}-\d{5}):/);
      if(m){ cur=[m[1],'','',0]; out.push(cur); continue; }
      if(!cur || !line.startsWith('  ') || line.startsWith('   ')) continue;
      if((m=line.match(/^ {2}name:\s*(.+)$/))) cur[1]=unq(m[1]);
      else if((m=line.match(/^ {2}region:\s*(.+)$/))) cur[2]=unq(m[1]);
      else if((m=line.match(/^ {2}compat:\s*(\d)/))) cur[3]=Number(m[1]);
    }
    return out.filter(g=>g[1]);
  }
  async function load(force){
    if(data && !force) return data;
    try{
      const c=JSON.parse(localStorage.getItem('jarvisPs2Compat')||'null');
      if(c && !force && Date.now()-c.at<7*864e5 && c.games?.length){ data=c; return data; }
    }catch(e){}
    let d;
    if(!IS_ANDROID && window.JARVIS_BRIDGE_TOKEN) d=await bridgeGet('/compat/ps2');
    else{
      const r=await fetch(URL_GI,{cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status);
      d={source:'dépôt officiel de PCSX2',updated:new Date().toISOString(),games:parseGameIndex(await r.text())};
    }
    data={at:Date.now(),source:d.source,updated:d.updated,games:d.games};
    try{ localStorage.setItem('jarvisPs2Compat',JSON.stringify(data)); }catch(e){}
    return data;
  }
  // Note de compatibilité d'un jeu (numéro de série « SLUS-20062 »), sans réseau : cache seulement.
  window.ps2CompatOf=function(serial){
    if(!serial) return null;
    let d=data; if(!d){ try{ d=JSON.parse(localStorage.getItem('jarvisPs2Compat')||'null'); data=d; }catch(e){} }
    const g=d?.games?.find(x=>x[0]===serial); return g?{serial,name:g[1],region:g[2],level:LV[g[3]]||LV[0]}:null;
  };
  window.ps2CompatWarm=()=>{ load(false).catch(()=>{}); };
  // Tes jeux PS2 : numéro de série mémorisé au lancement (routing.js).
  window.rememberPs2Serial=function(name, serial){
    if(!serial) return;
    try{ const m=JSON.parse(localStorage.getItem('jarvisPs2Serials')||'{}'); m[name]=serial; localStorage.setItem('jarvisPs2Serials',JSON.stringify(m)); }catch(e){}
  };
  window.ps2CompatNote=function(serial){
    const c=window.ps2CompatOf(serial); if(!c) return '';
    const l=c.level;
    const advice=l.k>=5?'':l.k===4?' Il démarre, mais des défauts importants sont connus.':l.k===0?' Ce jeu n’a pas encore été testé par l’équipe de PCSX2.':' Ce jeu ne fonctionne pas encore correctement avec PCSX2.';
    return `<br><small>📋 Compatibilité PCSX2 (${escapeHtml(c.serial)}) : <span class="compat-${l.cls}">${l.label}</span>.${advice}</small>`;
  };

  function badge(k){ const l=LV[k]||LV[0]; return `<span class="compat-${l.cls}">${l.label}</span>`; }
  function render(){
    const body=$p('playableList'), q=$p('playableSearch').value.trim().toLowerCase(), f=$p('playableFilter').value;
    if(!data){ body.innerHTML='<p>Chargement de la liste…</p>'; return; }
    const games=data.games;
    const counts={}; for(const g of games) counts[g[3]]=(counts[g[3]]||0)+1;
    const tested=games.filter(g=>g[3]>0).length, ok=games.filter(g=>g[3]>=5).length;
    $p('playableSummary').innerHTML=`<b>${ok.toLocaleString('fr-FR')}</b> versions de jeux <span class="compat-ok">jouables ou parfaites</span> sur ${tested.toLocaleString('fr-FR')} testées`
      +` (${tested?Math.round(ok*100/tested):0} %). ${games.length.toLocaleString('fr-FR')} jeux référencés. <small>Source : base officielle de PCSX2 (${escapeHtml(data.source)}). Valable avec PCSX2 et le BIOS de ta PS2. Sans BIOS (Play!), moins de jeux fonctionnent : <a href="https://github.com/jpd002/Play-Compatibility/issues" target="_blank" rel="noopener">liste de Play!</a>.</small>`;
    let mine='';
    try{
      const m=JSON.parse(localStorage.getItem('jarvisPs2Serials')||'{}');
      const rows=Object.entries(m).map(([name,serial])=>{ const g=games.find(x=>x[0]===serial); return `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(serial)}</td><td>${g?badge(g[3]):badge(0)}</td></tr>`; });
      if(rows.length) mine=`<h3 class="playable-h">TES JEUX PS2</h3><table class="compat-table"><tbody>${rows.join('')}</tbody></table>`;
    }catch(e){}
    let list=games;
    if(f==='ok') list=list.filter(g=>g[3]>=5); else if(f==='issues') list=list.filter(g=>g[3]>=1&&g[3]<=4); else if(f!=='all') list=list.filter(g=>String(g[3])===f);
    if(q) list=list.filter(g=>g[1].toLowerCase().includes(q)||g[0].toLowerCase().includes(q));
    list=[...list].sort((a,b)=>a[1].localeCompare(b[1],'fr'));
    const shown=list.slice(0,300);
    body.innerHTML=mine+`<h3 class="playable-h">${list.length.toLocaleString('fr-FR')} RÉSULTAT(S)${list.length>300?' — 300 premiers affichés, précise ta recherche':''}</h3>`
      +`<table class="compat-table"><thead><tr><th>Jeu</th><th>Région</th><th>Série</th><th>État</th></tr></thead><tbody>`
      +shown.map(g=>`<tr><td>${escapeHtml(g[1])}</td><td>${escapeHtml(g[2])}</td><td>${g[0]}</td><td>${badge(g[3])}</td></tr>`).join('')+`</tbody></table>`;
  }
  async function open(){
    modal.classList.add('open');
    render();
    try{ await load(false); render(); }
    catch(e){ $p('playableList').innerHTML=`<p>❌ Liste indisponible : ${escapeHtml(e.message||String(e))}. Vérifie ta connexion Internet et réessaie.</p>`; }
  }
  window.openPlayable=open;
  $p('playableBtn')?.addEventListener('click',open);
  $p('playableSearch').addEventListener('input',()=>render());
  $p('playableFilter').addEventListener('change',()=>render());
  $p('playableRefresh').addEventListener('click',async()=>{ $p('playableList').innerHTML='<p>Mise à jour…</p>'; try{ await load(true); }catch(e){} render(); });
  modal.querySelector('[data-close-feature]')?.addEventListener('click',()=>modal.classList.remove('open'));
  modal.addEventListener('click',e=>{ if(e.target===modal) modal.classList.remove('open'); });
})();
