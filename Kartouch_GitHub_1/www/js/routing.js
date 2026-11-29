/* Kartouch — routing.js (scripts classiques, portée globale partagée ; l'ordre de chargement compte) */
/* ===================================================================================
   V50 — ROUTAGE NATIF DE TOUS LES GROS JEUX
   - Identification par le CONTENU (ISO/BIN : PSP, PS1, PS2, GameCube, Wii, Xbox, 360 ;
     PBP : PSP ou PS1 ; CHD : CD, DVD ou GD-ROM) puis par l'extension, puis par le nom.
   - Toute console « lourde » part sur l'émulateur installé sur le PC via le Desktop Bridge.
   - PS1 : émulateur PC (DuckStation) dès 128 Mo s'il est installé, sinon navigateur.
   - Le jeu est copié UNE fois dans games\ (avec barre de progression) ; ensuite il se
     relance instantanément depuis la bibliothèque, sans retransfert.
   - Lots multi-fichiers (.cue + .bin, .gdi + pistes, .m3u) : sélection multiple.
   - Archives .zip / .7z lourdes : décompressées par le PC, jamais dans le navigateur.
   =================================================================================== */
const NATIVE_MIN_BYTES = 128*1024*1024;
// V78 — un jeu DS reste dans Kartouch jusqu'à 512 Mo (les plus gros jeux DS), même au-delà de 128 Mo
// (ex. Pokémon HeartGold / SoulSilver : 128 Mo pile). melonDS seulement si le joueur l'a choisi dans ⚙.
const DS_WEB_MAX = 512*1024*1024;
// V124 — 3DS et Wii U : jouables si le joueur a installé l'émulateur lui-même, mais Kartouch ne le propose pas.
const SELF_INSTALL=new Set(['azahar','cemu']);
const ANDROID_SUGGEST={ppsspp:'PPSSPP',pcsx2:'ARMSX2',duckstation:'DuckStation',dolphin:'Dolphin Emulator',flycast:'Flycast',vita3k:'Vita3K'};   // seuil « gros jeu » pour les systèmes aussi jouables dans le navigateur
const WEB_MAX_PS1_BYTES = 900*1024*1024;  // aucun CD PS1 n'est plus gros

const ENGINE_INFO = {
  ppsspp:{label:'PPSSPP',system:'PSP',url:'https://www.ppsspp.org/download'},
  pcsx2:{label:'PCSX2',system:'PlayStation 2',url:'https://pcsx2.net/downloads'},
  duckstation:{label:'DuckStation',system:'PlayStation 1',url:'https://www.duckstation.org'},
  dolphin:{label:'Dolphin',system:'GameCube / Wii',url:'https://dolphin-emu.org/download'},
  cemu:{label:'Cemu',system:'Wii U',url:'https://cemu.info'},
  rpcs3:{label:'RPCS3',system:'PlayStation 3',url:'https://rpcs3.net/download'},
  xemu:{label:'xemu',system:'Xbox',url:'https://xemu.app'},
  xenia:{label:'Xenia Canary',system:'Xbox 360',url:'https://xenia.jp'},
  vita3k:{label:'Vita3K',system:'PS Vita',url:'https://vita3k.org'},
  azahar:{label:'Azahar',system:'Nintendo 3DS',url:'https://azahar-emu.org'},
  flycast:{label:'Flycast',system:'Dreamcast',url:'https://github.com/flyinghead/flycast'},
  melonds:{label:'melonDS',system:'Nintendo DS',url:'https://melonds.kuribo64.net/downloads.php'},
  play:{label:'Play!',system:'PlayStation 2',url:'https://purei.org/downloads.php'},
  // V93 — Sega 8/16 bits sur PC (licences libres : GPL-3.0 / AGPL-3.0)
  gearsystem:{label:'Gearsystem',system:'Master System / Game Gear',url:'https://github.com/drhelius/Gearsystem/releases'},
  clownmdemu:{label:'ClownMDEmu',system:'Mega Drive',url:'https://github.com/Clownacy/clownmdemu-frontend/releases'}
};

/* ---------- petits utilitaires ---------- */
const extOf = n => (String(n||'').split('/').pop().match(/\.([^.]+)$/)||[,''])[1].toLowerCase();
const baseOf = n => String(n||'').split('/').pop();
const stemOf = n => baseOf(n).replace(/\.[^.]+$/,'');
const fmtSize = b => b>=1073741824 ? (b/1073741824).toFixed(2).replace('.',',')+' Go' : (b/1048576).toFixed(0)+' Mo';
// Nom de fichier/dossier accepté par Windows et par le bridge.
function safeSeg(s){
  let t=String(s||'jeu').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').trim();
  if(/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(t)) t='_'+t;
  return (t||'jeu').slice(0,150);
}
function asciiAt(bytes, start, len){
  let s=''; for(let i=start;i<start+len && i<bytes.length;i++) s+=String.fromCharCode(bytes[i]); return s;
}
function u32le(b,o){ return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0; }
function u32be(b,o){ return ((b[o]<<24)|(b[o+1]<<16)|(b[o+2]<<8)|b[o+3])>>>0; }
function u64be(b,o){ return u32be(b,o)*4294967296 + u32be(b,o+4); }
function indexOfAscii(bytes, needle){
  const n=needle.length;
  outer: for(let i=0;i+n<=bytes.length;i++){ for(let j=0;j<n;j++) if(bytes[i+j]!==needle.charCodeAt(j)) continue outer; return i; }
  return -1;
}

/* ---------- Android (app Play Store) ---------- */
const IS_ANDROID=!!(window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform?.()==='android');
const AndroidLauncher=()=>window.Capacitor?.Plugins?.JarvisLauncher;
const ANDROID_UNSUPPORTED=new Set(['xemu','xenia','rpcs3']); // pas d'émulateur Android utilisable
// Cœurs libretro intégrés à l'app (lecteur Kartouch), par moteur PC ou cœur web équivalent.
const EMBED_CORES={
  ppsspp:['ppsspp'], duckstation:['pcsx_rearmed','swanstation'], flycast:['flycast'], pcsx2:['armsx2'], dolphin:['dolphin'],
  pcsx_rearmed:['pcsx_rearmed','swanstation'], parallel_n64:['mupen64plus_next_gles3'], desmume:['melonds'], desmume2015:['melonds'], mgba:['mgba'],
  gambatte:['gambatte'], nestopia:['fceumm','nestopia'], snes9x:['bsnes','bsnes_hd_beta','mesen-s'],
  // V93 — nouvelles consoles
  gearsystem:['gearsystem'], clownmdemu:['clownmdemu'], mednafen_pce:['mednafen_pce_fast','mednafen_pce'], stella2014:['stella2014','stella'],
  prosystem:['prosystem'], mednafen_ngp:['mednafen_ngp'], mednafen_wswan:['mednafen_wswan'], beetle_vb:['mednafen_vb'], yabause:['yabause'],
  dosbox_pure:['dosbox_pure'], puae:['puae'], vice_x64sc:['vice_x64sc','vice_x64']
};
const CORE_SYSTEMS={ppsspp:'PSP',pcsx_rearmed:'PlayStation 1',swanstation:'PlayStation 1',mupen64plus_next_gles3:'Nintendo 64',melonds:'Nintendo DS',
  flycast:'Dreamcast',mgba:'Game Boy Advance',gambatte:'Game Boy / Color',fceumm:'NES',nestopia:'NES',bsnes:'Super Nintendo',bsnes_hd_beta:'Super Nintendo',
  'mesen-s':'Super Nintendo',armsx2:'PlayStation 2',dolphin:'GameCube / Wii',
  gearsystem:'Master System / Game Gear',clownmdemu:'Mega Drive',mednafen_pce_fast:'PC Engine',mednafen_pce:'PC Engine',stella2014:'Atari 2600',stella:'Atari 2600',
  prosystem:'Atari 7800',mednafen_ngp:'Neo Geo Pocket',mednafen_wswan:'WonderSwan',mednafen_vb:'Virtual Boy',beetle_vb:'Virtual Boy',yabause:'Sega Saturn',
  dosbox_pure:'DOS',puae:'Amiga',vice_x64sc:'Commodore 64',vice_x64:'Commodore 64'};
// Pour ces consoles, l'émulateur Android dédié reste meilleur que le cœur intégré s'il est installé.
const PREFER_EXTERNAL=new Set(['dolphin','pcsx2']);
// « Continuer » demandé pour le prochain lancement Android (lecteur intégré) — voir resume.js.
let resumeAndroidRequested=false;
function embeddedCoreFor(id){
  for(const k of [id.engine,id.web].filter(Boolean)) for(const c of (EMBED_CORES[k]||[])) if(bridgeState.cores?.[c]) return c;
  return null;
}
const b64ToBytes=b=>Uint8Array.from(atob(b||''),c=>c.charCodeAt(0));
// Fichier choisi avec le sélecteur Android : URI content:// + nom + taille, lisible par morceaux.
function makeAndroidFile(d){
  return {android:true,uri:d.uri,name:d.name||'jeu',size:Number(d.size)||0,
    async read(off,len){ const r=await AndroidLauncher().readBytes({uri:this.uri,offset:off,length:len}); return b64ToBytes(r.data); },
    async text(){ return asciiAt(await this.read(0,Math.min(this.size||1048576,1048576)),0,1048576); }};
}
// Copie en mémoire d'un PETIT jeu Android pour EmulatorJS (jamais pour un gros jeu).
// V82 — on lit jusqu'à la fin réelle du fichier : certains téléphones (ex. Xiaomi) ne donnent pas sa taille (0),
// et l'ancienne boucle ne lisait alors rien (zip « corrompu », jeu vide).
async function androidToBrowserFile(f){
  const chunks=[], step=4*1024*1024, known=f.size||0, MAX=NATIVE_MIN_BYTES*4;
  let off=0;
  for(;;){
    const b=await f.read(off,step);
    if(!b || !b.length) break;
    chunks.push(b); off+=b.length;
    setStatus(known?'Lecture '+Math.min(100,Math.floor(off*100/known))+' %':'Lecture '+fmtSize(off),'warn');
    if(off>MAX) throw new Error('Ce jeu est trop gros pour le navigateur intégré : décompresse-le avec l’app Fichiers, puis choisis le jeu extrait.');
    if(b.length<step) break;
  }
  if(!off) throw new Error('Le fichier '+f.name+' est vide ou illisible.');
  f.size=off;
  return new File(chunks,f.name,{type:'application/octet-stream'});
}

/* ---------- lecteurs : fichier local ou jeu déjà stocké sur le PC ---------- */
function fileReader(file){
  if(file && file.android) return { size:file.size, name:file.name, async read(off,len){
    if(off<0 || off>=file.size) return new Uint8Array(0);
    return file.read(off, Math.min(len, file.size-off));
  }};
  return { size:file.size, name:file.name, async read(off,len){
    if(off<0 || off>=file.size) return new Uint8Array(0);
    return new Uint8Array(await file.slice(off, Math.min(file.size, off+len)).arrayBuffer());
  }};
}
async function storedReader(rel){
  const first=await bridgeGet('/peek?path='+encodeURIComponent(rel)+'&offset=0&length=0');
  return { size:first.size, name:baseOf(rel), async read(off,len){
    if(off<0 || off>=first.size) return new Uint8Array(0);
    const r=await bridgeGet('/peek?path='+encodeURIComponent(rel)+'&offset='+off+'&length='+Math.min(len,65536));
    return Uint8Array.from(atob(r.data), c=>c.charCodeAt(0));
  }};
}

/* ---------- identification par le contenu ---------- */
// Image ISO-9660 (secteurs de 2048 octets) ou BIN brut (2352 octets, données à +16 ou +24).
async function sniffDisc(reader){
  // V93 — Sega Saturn : « SEGA SEGASATURN » au tout début des données du disque.
  for(const off of [0,16]){
    const head=await reader.read(off,16);
    if(head.length>=15 && asciiAt(head,0,15)==='SEGA SEGASATURN') return {web:'yabause',system:'Sega Saturn'};
  }
  const layouts=[[2048,0],[2352,24],[2352,16]];
  for(const [ss,off] of layouts){
    const sector=lba=>reader.read(lba*ss+off, 2048);
    const pvd=await sector(16);
    if(pvd.length<2048 || asciiAt(pvd,1,5)!=='CD001') continue;
    const sysId=asciiAt(pvd,8,32).trim().toUpperCase();
    const rootLba=u32le(pvd,158), rootSize=Math.min(u32le(pvd,166), 64*1024);
    const findFile=async wanted=>{
      for(let s=0; s*2048<rootSize; s++){
        const dir=await sector(rootLba+s);
        let o=0;
        while(o<dir.length){
          const len=dir[o]; if(!len) break;
          const name=asciiAt(dir,o+33,dir[o+32]).toUpperCase().replace(/;1$/,'');
          if(name===wanted){
            const lba=u32le(dir,o+2), size=Math.min(u32le(dir,o+10),16384);
            let out=''; for(let k=0;k*2048<size;k++){ out+=asciiAt(await sector(lba+k),0,2048); }
            return out.slice(0,size);
          }
          o+=len;
        }
      }
      return null;
    };
    if(sysId.startsWith('PSP GAME')){
      const umd=await findFile('UMD_DATA.BIN');
      return {engine:'ppsspp',system:'PSP',id:umd?umd.slice(0,10).replace(/[^A-Z0-9-]/gi,''):''};
    }
    const cnf=await findFile('SYSTEM.CNF');
    if(cnf){
      const m=cnf.match(/(S[CL][A-Z]{2})[_-]?(\d{3})\.?(\d{2})/i);
      const id=m?(m[1]+'-'+m[2]+m[3]).toUpperCase():'';
      if(/BOOT2\s*=/i.test(cnf)) return {engine:'pcsx2',system:'PlayStation 2',id};
      if(/BOOT\s*=/i.test(cnf)) return {engine:'duckstation',web:'pcsx_rearmed',system:'PlayStation 1',id};
    }
    if(sysId.startsWith('PLAYSTATION')) return {engine:'duckstation',web:'pcsx_rearmed',system:'PlayStation 1'};
  }
  return null;
}
async function sniffNintendoDisc(reader){
  const h=await reader.read(0,0x40);
  if(h.length<0x20) return null;
  if(u32be(h,0x18)===0x5D1C9EA3) return {engine:'dolphin',system:'Wii',id:asciiAt(h,0,6)};
  if(u32be(h,0x1C)===0xC2339F3D) return {engine:'dolphin',system:'GameCube',id:asciiAt(h,0,6)};
  return null;
}
// Xbox / Xbox 360 : « MICROSOFT*XBOX*MEDIA » au début de la partition de jeu.
async function sniffXbox(reader){
  const MAGIC='MICROSOFT*XBOX*MEDIA';
  const spots=[[0x10000,'xiso'],[0x18310000,'xbox'],[0xFDA0000,'x360'],[0x2090000,'x360']];
  for(const [o,kind] of spots){
    const b=await reader.read(o,28);
    if(asciiAt(b,0,20)!==MAGIC) continue;
    if(kind==='xbox') return {engine:'xemu',system:'Xbox'};
    if(kind==='x360') return {engine:'xenia',system:'Xbox 360'};
    const rootSector=u32le(b,20), rootSize=Math.min(u32le(b,24),65536);
    const dir=await reader.read((o-0x10000)+rootSector*2048, rootSize);
    const txt=asciiAt(dir,0,dir.length).toLowerCase();
    if(txt.includes('default.xex')) return {engine:'xenia',system:'Xbox 360'};
    return {engine:'xemu',system:'Xbox'};
  }
  return null;
}
// EBOOT.PBP : jeu PSP, ou jeu PS1 converti (« PSISOIMG » / « PSTITLEIMG » dans DATA.PSAR).
async function sniffPbp(reader){
  const h=await reader.read(0,0x28);
  if(asciiAt(h,1,3)!=='PBP') return null;
  const psar=await reader.read(u32le(h,0x24),16);
  const tag=asciiAt(psar,0,10);
  if(tag.startsWith('PSISOIMG')||tag.startsWith('PSTITLEIMG')) return {engine:'duckstation',system:'PlayStation 1'};
  return {engine:'ppsspp',system:'PSP'};
}
// CHD : on lit les métadonnées pour savoir s'il s'agit d'un CD, d'un DVD ou d'un GD-ROM.
async function sniffChd(reader){
  const h=await reader.read(0,124);
  if(asciiAt(h,0,8)!=='MComprHD') return null;
  const version=u32be(h,12);
  let meta=version>=5?u64be(h,48):u64be(h,36);
  const tags=new Set();
  for(let i=0;i<64 && meta>0 && meta<reader.size;i++){
    const e=await reader.read(meta,16);
    if(e.length<16) break;
    tags.add(asciiAt(e,0,4));
    meta=u64be(e,8);
  }
  if(tags.has('CHGD')||tags.has('CHGT')) return {kind:'gd'};
  if(tags.has('DVD ')) return {kind:'dvd'};
  if(tags.has('CHT2')||tags.has('CHTR')||tags.has('CHCD')) return {kind:'cd'};
  return {kind:'unknown'};
}

/* ---------- identification par le nom (secours) ---------- */
const PSP_NAME_RE=/(?:^|[^a-z])(?:psp|tekken[\s._-]*6)(?![a-z])|(?:^|[^a-z])(?:u[lc][aeujk][sm]|np[ehjuz][a-z])[\s._-]?\d{5}/i;
const PS2_NAME_RE=/(?:^|[^a-z])(?:ps2|playstation[\s._-]*2|pcsx2)(?![a-z])/i;
const PS1_NAME_RE=/(?:^|[^a-z])(?:ps1|psx|playstation[\s._-]*1?)(?![a-z0-9])/i;
const GCWII_NAME_RE=/(?:^|[^a-z])(?:wii|gamecube|ngc|gcn|dolphin)(?![a-z])/i;
const XBOX360_NAME_RE=/(?:^|[^a-z])(?:x360|xbox[\s._-]*360)(?![a-z0-9])/i;
const XBOX_NAME_RE=/(?:^|[^a-z])xbox(?![a-z0-9\s._-]*360)/i;
function guessByName(name){
  if(PSP_NAME_RE.test(name)) return {engine:'ppsspp',system:'PSP'};
  if(PS2_NAME_RE.test(name)) return {engine:'pcsx2',system:'PlayStation 2'};
  if(GCWII_NAME_RE.test(name)) return {engine:'dolphin',system:'GameCube / Wii'};
  if(XBOX360_NAME_RE.test(name)) return {engine:'xenia',system:'Xbox 360'};
  if(XBOX_NAME_RE.test(name)) return {engine:'xemu',system:'Xbox'};
  if(PS1_NAME_RE.test(name)) return {engine:'duckstation',web:'pcsx_rearmed',system:'PlayStation 1'};
  return null;
}
function askSystem(name, choices){
  const all={
    psp:{engine:'ppsspp',system:'PSP'}, ps1:{engine:'duckstation',web:'pcsx_rearmed',system:'PlayStation 1'},
    ps2:{engine:'pcsx2',system:'PlayStation 2'}, gc:{engine:'dolphin',system:'GameCube / Wii'},
    xbox:{engine:'xemu',system:'Xbox'}, x360:{engine:'xenia',system:'Xbox 360'}, dc:{engine:'flycast',system:'Dreamcast'}
  };
  const labels={psp:'PSP',ps1:'PlayStation 1',ps2:'PlayStation 2',gc:'GameCube / Wii',xbox:'Xbox',x360:'Xbox 360',dc:'Dreamcast'};
  const list=choices||['psp','ps1','ps2','gc','xbox','x360'];
  // V71 — ajout automatique depuis les téléchargements : aucune question ; un disque inconnu (.iso) n'est pas touché,
  // un .chd prend le choix le plus probable (DVD → PS2, CD → PS1).
  if(window.JARVIS_QUIET_IDENTIFY) return choices?all[choices[0]]:null;
  const txt=list.map((k,i)=>`${i+1} = ${labels[k]}`).join('\n');
  const c=window.prompt(`« ${name} » n'a pas pu être identifié automatiquement.\nChoisis le système :\n\n${txt}\n\nAnnuler pour abandonner`,'1');
  const k=list[Number(String(c||'').trim())-1];
  return k?all[k]:null;
}

const EXT_ENGINE={
  cso:{engine:'ppsspp',system:'PSP'},
  gcm:{engine:'dolphin',system:'GameCube'}, gcz:{engine:'dolphin',system:'GameCube / Wii'}, rvz:{engine:'dolphin',system:'GameCube / Wii'},
  wia:{engine:'dolphin',system:'GameCube / Wii'}, wbfs:{engine:'dolphin',system:'Wii'}, ciso:{engine:'dolphin',system:'GameCube / Wii'},
  wud:{engine:'cemu',system:'Wii U'}, wux:{engine:'cemu',system:'Wii U'}, wua:{engine:'cemu',system:'Wii U'}, rpx:{engine:'cemu',system:'Wii U'},
  xex:{engine:'xenia',system:'Xbox 360'},
  '3ds':{engine:'azahar',system:'Nintendo 3DS'}, cci:{engine:'azahar',system:'Nintendo 3DS'}, cxi:{engine:'azahar',system:'Nintendo 3DS'}, cia:{engine:'azahar',system:'Nintendo 3DS'},
  vpk:{engine:'vita3k',system:'PS Vita'},
  gdi:{engine:'flycast',system:'Dreamcast'}, cdi:{engine:'flycast',system:'Dreamcast'},
  m3u:{engine:'duckstation',system:'PlayStation 1 (multi-disques)'},
  // V93 — Sega : émulateur PC dédié + cœur Android ; dans le navigateur seulement si les cœurs non commerciaux sont autorisés.
  sms:{engine:'gearsystem',web:cores.sms,system:'Master System'}, sg:{engine:'gearsystem',system:'SG-1000'},
  gg:{engine:'gearsystem',web:cores.gg,system:'Game Gear'},
  md:{engine:'clownmdemu',web:cores.md,system:'Mega Drive'}, gen:{engine:'clownmdemu',web:cores.gen,system:'Mega Drive'},
  smd:{engine:'clownmdemu',system:'Mega Drive'}
};

// reader : fichier principal ; dataReader : fichier qui contient les données (le .bin d'un .cue).
async function identifyGame(reader, dataReader){
  const name=reader.name, ext=extOf(name);
  if(EXT_ENGINE[ext]) return {...EXT_ENGINE[ext]};
  if(ext==='pbp') return await sniffPbp(reader) || {engine:'ppsspp',system:'PSP'};
  if(ext==='iso'){
    return await sniffDisc(reader) || await sniffNintendoDisc(reader) || await sniffXbox(reader)
      || guessByName(name) || askSystem(name);
  }
  if(ext==='chd'){
    const c=await sniffChd(reader), g=guessByName(name);
    if(c?.kind==='gd') return {engine:'flycast',system:'Dreamcast'};
    if(g && g.engine!=='dolphin' && !g.engine.startsWith('xe')) return g;
    if(c?.kind==='dvd') return askSystem(name,['ps2','psp']);
    return askSystem(name,['ps1','ps2','dc']);
  }
  if(['cue','ccd','bin','img'].includes(ext)){
    const r=dataReader||reader;
    if(extOf(r.name)!=='cue' && extOf(r.name)!=='ccd'){ const s=await sniffDisc(r); if(s) return s; }
    return guessByName(name) || {engine:'duckstation',web:'pcsx_rearmed',system:'PlayStation 1'};
  }
  // DS : melonDS sur PC (son parfait, installé tout seul), sinon le cœur du navigateur.
  if(ext==='nds') return {engine:'melonds',web:cores.nds,system:'Nintendo DS'};
  if(cores[ext]) return {web:cores[ext],system:(typeof systemNames!=='undefined'&&systemNames[ext])||ext.toUpperCase()};
  return null;
}

/* ---------- lots multi-fichiers ---------- */
const MAIN_PRIORITY={zip:10,'7z':10,m3u:100,cue:90,gdi:88,ccd:85,cdi:84,chd:80,iso:75,cso:74,pbp:73,rvz:72,wbfs:72,gcz:72,wia:72,ciso:72,gcm:72,
  wud:70,wux:70,wua:70,rpx:69,xex:68,'3ds':66,cci:66,cxi:66,cia:66,vpk:65,sms:60,gg:60,sg:60,md:60,gen:60,smd:60,bin:40,img:39};
function pickMain(names){
  const scored=names.filter(n=>MAIN_PRIORITY[extOf(n)]||cores[extOf(n)])
    .sort((a,b)=>(MAIN_PRIORITY[extOf(b)]||1)-(MAIN_PRIORITY[extOf(a)]||1) || a.split('/').length-b.split('/').length || a.localeCompare(b,undefined,{numeric:true}));
  return scored[0]||null;
}
// Fichiers cités par un .cue / .gdi / .m3u
function referencedFiles(text, ext){
  const out=[];
  if(ext==='cue'){ for(const m of text.matchAll(/^\s*FILE\s+(?:"([^"]+)"|(\S+))/gim)) out.push(baseOf((m[1]||m[2]).replace(/\\/g,'/'))); }
  else if(ext==='gdi'){ text.split(/\r?\n/).slice(1).forEach(l=>{ const m=l.match(/^\s*\d+\s+\d+\s+\d+\s+\d+\s+(?:"([^"]+)"|(\S+))/); if(m) out.push(baseOf(m[1]||m[2])); }); }
  else if(ext==='m3u'){ text.split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).forEach(l=>out.push(baseOf(l.replace(/\\/g,'/')))); }
  return out;
}

/* ---------- Desktop Bridge ---------- */
const BRIDGE_PORT='17839';
const BRIDGE_URL=(location.protocol==='http:' && location.port===BRIDGE_PORT) ? location.origin : 'http://127.0.0.1:'+BRIDGE_PORT;
const bridgeState={connected:false,engines:{},gamesDir:'',enginesJson:'',checkedAt:0,error:''};
async function bridgeFetch(path, opts={}){
  if(!window.JARVIS_BRIDGE_TOKEN) throw new Error('Interface non ouverte via le Desktop Bridge (lance start-jarvis-pc.bat)');
  let res;
  try{ res=await fetch(BRIDGE_URL+path,{cache:'no-store',...opts,headers:{'X-Jarvis-Token':window.JARVIS_BRIDGE_TOKEN,...(opts.headers||{})}}); }
  catch(e){ throw new Error('Desktop Bridge injoignable (start-jarvis-pc.bat lancé ?)'); }
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw Object.assign(new Error(data.error||('Erreur bridge '+res.status)),{code:data.code});
  return data;
}
const bridgeGet=p=>bridgeFetch(p);
const bridgePost=(p,obj)=>bridgeFetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj||{})});
async function refreshBridge(force){
  if(!force && Date.now()-bridgeState.checkedAt<15000) return bridgeState;
  if(IS_ANDROID){
    try{ const r=await AndroidLauncher().listEmulators(); const c=await AndroidLauncher().listCores().catch(()=>({cores:{}})); Object.assign(bridgeState,{connected:true,engines:r.engines||{},cores:c.cores||{},error:''}); }
    catch(e){ Object.assign(bridgeState,{connected:false,engines:{},error:'Plugin JarvisLauncher absent : '+(e.message||e)}); }
    bridgeState.checkedAt=Date.now();
    return bridgeState;
  }
  try{
    const d=await bridgeGet('/detect');
    Object.assign(bridgeState,{connected:true,engines:d.engines||{},gamesDir:d.gamesDir||'',enginesJson:d.enginesJson||'',error:''});
  }catch(e){ Object.assign(bridgeState,{connected:false,engines:{},error:e.message}); }
  bridgeState.checkedAt=Date.now();
  return bridgeState;
}
const engineReady=id=>!!(bridgeState.connected && bridgeState.engines[id]?.ok);

function uploadToBridge(file, rel, index, count){
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',BRIDGE_URL+'/upload?path='+encodeURIComponent(rel));
    xhr.setRequestHeader('X-Jarvis-Token',window.JARVIS_BRIDGE_TOKEN);
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    const t0=performance.now();
    xhr.upload.onprogress=e=>{
      if(!e.lengthComputable) return;
      const pct=Math.floor(e.loaded*100/e.total), secs=(performance.now()-t0)/1000;
      const speed=secs>0.5?' — '+(e.loaded/1048576/secs).toFixed(0)+' Mo/s':'';
      setStatus('Copie '+pct+' %','warn');
      setMessage(`📦 Copie unique vers ton PC${count>1?` (${index}/${count})`:''} : <b>${escapeHtml(file.name)}</b> — ${pct} % (${fmtSize(e.loaded)} / ${fmtSize(e.total)})${speed}<br><small>Les prochains lancements seront instantanés.</small>`,'warn');
    };
    xhr.onload=()=>{ let d={}; try{d=JSON.parse(xhr.responseText)}catch(e){}; xhr.status===200&&d.ok?resolve(d):reject(new Error(d.error||('Erreur '+xhr.status))); };
    xhr.onerror=()=>reject(new Error('Transfert interrompu (Desktop Bridge fermé ?)'));
    xhr.send(file);
  });
}
async function ensureStored(file, rel, index, count){
  const s=await bridgeGet('/stored?path='+encodeURIComponent(rel)+'&size='+file.size);
  if(s.exists){ logDiag('POWER ENGINE','Déjà présent sur le PC : '+rel,'ok'); return; }
  await uploadToBridge(file, rel, index, count);
}

// Installation automatique (bridge 4.0+) : l'émulateur manquant est téléchargé depuis son site officiel,
// décompressé dans engines\<id>\, puis le jeu se lance. Le joueur n'a rien à télécharger lui-même.
// Émulateurs PC en plein écran (réglage « Confort ») : le jeu prend tout l'écran, comme sur une console.
const nativeFullscreen=()=>{ try{ return localStorage.getItem('jarvisNativeFullscreen')!=='0'; }catch(e){ return true; } };
// V65 — BIOS : Kartouch ne le télécharge jamais (logiciel protégé de Sony), mais installe et règle en un clic
// celui que le joueur a extrait de SA console. Vérifié avant chaque lancement PS1/PS2 sur PC.
const BIOS_ENGINES={pcsx2:{console:'PS2',size:'4 Mo'},duckstation:{console:'PS1',size:'512 Ko'}};
async function biosMissing(engine){
  if(!BIOS_ENGINES[engine] || IS_ANDROID) return false;
  try{ const st=await bridgeGet('/setup'); return !((st.bios?.[engine]?.found)||[]).length; }catch(e){ return false; }
}
function pickFile(accept){
  return new Promise(resolve=>{ const i=document.createElement('input'); i.type='file'; if(accept) i.accept=accept; i.onchange=()=>resolve(i.files?.[0]||null); i.click(); });
}
async function importBiosFile(engine){
  const f=await pickFile('.bin,.rom,.bios'); if(!f) return false;
  try{
    const r=await bridgeFetch('/import-bios?engine='+encodeURIComponent(engine)+'&name='+encodeURIComponent(f.name),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f});
    logDiag('BIOS',`${BIOS_ENGINES[engine].console} : ${r.file} installé dans ${r.dir}`,'ok');
    return r;
  }catch(e){
    setStatus('BIOS refusé','err');
    setMessage('❌ '+escapeHtml(e.message)+(/introuvable|Not found/i.test(e.message)?' — relance start-jarvis-pc.bat pour mettre Kartouch à jour.':''),'err');
    return false;
  }
}
function showBiosNeeded(plan, gameName){
  const engine=plan.id.engine, b=BIOS_ENGINES[engine], label=ENGINE_INFO[engine]?.label||engine;
  window.__jarvisBiosPlan=plan;
  setStatus('BIOS requis','err');
  setMessage(`🔑 Pour jouer à <b>${escapeHtml(gameName)}</b>, ${escapeHtml(label)} a besoin du BIOS de ta ${b.console}.<br>`
    +`<button type="button" onclick="jarvisImportBiosAndPlay()">💾 CHOISIR LE BIOS DE MA ${b.console}</button> — Kartouch le vérifie, l'installe au bon endroit, règle ${escapeHtml(label)}, puis lance le jeu.`
    +`<br><small>Kartouch ne peut pas le télécharger pour toi : c'est un logiciel protégé de Sony. Il se copie depuis ta propre console (fichier .bin d'environ ${b.size}), une seule fois. <a href="#" onclick="openCompat();return false">Ce qu'il faut pour chaque console</a></small>`,'err');
}
window.jarvisImportBiosAndPlay=async function(){
  const plan=window.__jarvisBiosPlan; if(!plan?.id?.engine) return;
  if(!(await importBiosFile(plan.id.engine))) return;
  setStatus('Lancement…','warn'); setMessage('✅ BIOS installé. Lancement du jeu…','ok');
  window.__jarvisBiosPlan=null;
  return runNativePlan(plan);
};

// V70 — PS2 sans BIOS : Play! (BIOS « HLE » intégré, aucun fichier Sony) au lieu de PCSX2.
// Dès que le joueur a importé le BIOS de sa PS2, PCSX2 (plus compatible) reprend la main, même depuis la bibliothèque.
const ps2PlayPref=()=>{ try{ return localStorage.getItem('jarvisPs2Play')!=='0'; }catch(e){ return true; } };
async function ps2Engine(){
  if(IS_ANDROID || !bridgeState.connected || !ps2PlayPref() || !bridgeState.engines?.play) return 'pcsx2';
  return (await biosMissing('pcsx2')) ? 'play' : 'pcsx2';
}
async function adaptPs2(id){
  if(!id || !['pcsx2','play'].includes(id.engine)) return id;
  const engine=await ps2Engine();
  if(engine===id.engine) return id;
  logDiag('POWER ENGINE',engine==='play'?'PS2 sans BIOS sur ce PC : jeu lancé avec Play!':'BIOS PS2 trouvé : jeu lancé avec PCSX2','info');
  return {...id,engine};
}
// V95 — Play! figé au démarrage d'un jeu trop lourd : le bridge le ferme au bout de 30 s sans réponse,
// et on explique au joueur que ce jeu demande le BIOS de sa PS2 (PCSX2), au lieu de le laisser devant
// une fenêtre « Ne répond pas ».
let lastLaunchId=null;
function watchEngineHang(r, gameName, id){
  lastLaunchId=r?.launchId||null;
  if(!lastLaunchId || id?.engine!=='play') return;
  const mine=lastLaunchId, every=window.JARVIS_HANG_UI_POLL_MS||3000, until=Date.now()+200000;
  const tick=async()=>{
    if(mine!==lastLaunchId || Date.now()>until) return;
    let st=null; try{ st=await bridgeGet('/launch-status?id='+encodeURIComponent(mine)); }catch(e){ return; }
    if(st.state==='running') return setTimeout(tick,every);
    if(st.state!=='hung') return;
    setStatus('Jeu non compatible sans BIOS','err');
    setMessage(`❌ <b>${escapeHtml(gameName)}</b> ne marche pas encore sans BIOS : Play! ne répondait plus, Kartouch l’a fermé.<br>Pour y jouer, importe le BIOS de <b>ta</b> PS2 : Kartouch lancera ce jeu avec PCSX2, bien plus compatible. Kartouch ne fournit aucun BIOS.<br><button type="button" onclick="jarvisImportPs2BiosAfterHang()">💾 IMPORTER LE BIOS DE MA PS2</button>`,'err');
    logDiag('POWER ENGINE',`${gameName} : Play! figé au démarrage, fermé après 30 s sans réponse`,'err');
  };
  setTimeout(tick,every);
}
window.jarvisImportPs2BiosAfterHang=async function(){
  const r=await importBiosFile('pcsx2');
  if(r){ setStatus('Prêt','ok'); setMessage('✅ BIOS '+escapeHtml(r.file)+' installé : relance ton jeu PS2, il démarrera avec PCSX2.','ok'); }
};
function engineNote(id){
  if(id?.engine==='pcsx2' && typeof window.ps2CompatNote==='function') return window.ps2CompatNote(id.id);
  if(id?.engine==='dolphin' && /Wii/.test(id.system||'') && !/Wii U/.test(id.system||'')) return `<br><small>🎮 Wii : stick gauche = Nunchuk, stick droit = pointeur. Si le jeu demande de retirer le Nunchuk (« Remove the extension controller »), appuie en même temps sur <b>Select (−)</b> et <b>clic du stick gauche</b> ; même geste pour le remettre.</small>`;
  if(id?.engine==='play') return `<br><small>🎮 Mode PS2 sans BIOS (Play!) : tous les jeux ne marchent pas encore. Si celui-ci plante ou reste sur un écran noir, importe le BIOS de ta PS2 (⚙ POWER ENGINES → 💾 IMPORTER MON BIOS) : Kartouch passera sur PCSX2, plus compatible. Pour quitter le jeu : Alt+F4.</small>`;
  return '';
}

// V63 : la DS reste dans Kartouch par défaut ; melonDS (fenêtre à part, son parfait) seulement si le joueur l'active.
const dsNativePref=()=>{ try{ return localStorage.getItem('jarvisDsNative')==='1'; }catch(e){ return false; } };
const canAutoInstall=engine=>!IS_ANDROID && bridgeState.connected && !!bridgeState.engines?.[engine]?.installable;
async function autoInstallEngine(engine, gameName){
  const label=ENGINE_INFO[engine]?.label||engine, home=bridgeState.engines?.[engine]?.source?.home||'site officiel';
  const head=`⬇ <b>${escapeHtml(label)}</b> n'est pas encore sur ce PC : Kartouch l'installe tout seul depuis son site officiel (<b>${escapeHtml(home)}</b>)`+(gameName?`, puis lance <b>${escapeHtml(gameName)}</b>.`:'.');
  const PHASE={resolving:'Recherche de la dernière version…',extracting:'Décompression…',runtime:'Installation des bibliothèques Microsoft Visual C++ (Windows peut te demander l’autorisation)…'};
  setStatus('Installation…','warn');
  logDiag('POWER ENGINE',`Installation automatique de ${label}`,'ok');
  try{
    let st=await bridgePost('/install-engine',{engine});
    for(let n=0; !['done','error'].includes(st.state); n++){
      const pct=st.total?Math.floor(st.received*100/st.total):null;
      const phase=st.state==='downloading'?`Téléchargement : ${fmtSize(st.received||0)}${st.total?' / '+fmtSize(st.total)+' ('+pct+' %)':''}`:(PHASE[st.state]||'…');
      setMessage(`${head}<br>${phase}<div class="install-bar"><div style="width:${pct==null?(st.state==='extracting'||st.state==='runtime'?100:5):pct}%"></div></div>`,'warn');
      if(n>2400) throw new Error('installation trop longue');
      await new Promise(r=>setTimeout(r,600));
      st=await bridgeGet('/install-status?engine='+encodeURIComponent(engine));
    }
    if(st.state==='error') throw new Error(st.error||'erreur inconnue');
    await refreshBridge(true);
    if(st.warning) logDiag('POWER ENGINE',st.warning,'warn');
    if(!engineReady(engine)) throw new Error('installé, mais introuvable ensuite');
    logDiag('POWER ENGINE',`${label} installé : ${st.path||''}`,'ok');
    return true;
  }catch(e){
    setStatus('Installation impossible','err');
    const url=ENGINE_INFO[engine]?.url||'';
    setMessage(`❌ L'installation automatique de <b>${escapeHtml(label)}</b> n'a pas abouti : ${escapeHtml(e.message||String(e))}<br>Vérifie ta connexion Internet et relance le jeu.`+(url?` Tu peux aussi l'installer toi-même : <a href="${url}" target="_blank" rel="noopener">${escapeHtml(url)}</a>`:''),'err');
    logDiag('POWER ENGINE',`Installation de ${label} impossible : ${e.message}`,'err');
    return false;
  }
}

function showEngineMissing(id, gameName, files){
  const info=ENGINE_INFO[id.engine]||{label:id.engine,url:''};
  setStatus('Émulateur requis','err');
  const cloud=typeof cloudOfferHtml==='function'?cloudOfferHtml(id, files):'';
  const say=(html,level)=>setMessage(html+cloud,level); // + bouton « Jouer en cloud » si possible
  if(IS_ANDROID){
    if(id.engine==='gearsystem'||id.engine==='clownmdemu'){
      say(`❌ <b>${escapeHtml(gameName)}</b> (${escapeHtml(id.system)}) : l'émulateur n'est pas inclus dans cette version de Kartouch Android. Mets l'appli à jour, ou joue-le sur PC.`,'err');
    }else if(ANDROID_UNSUPPORTED.has(id.engine)){
      say(`❌ <b>${escapeHtml(gameName)}</b> est un jeu <b>${escapeHtml(id.system)}</b>. Il n'existe pas encore d'émulateur Android assez fiable pour cette console : joue-le sur PC avec Kartouch pour Windows.`,'err');
    }else if(SELF_INSTALL.has(id.engine)){
      say(`❌ <b>${escapeHtml(gameName)}</b> est un jeu <b>${escapeHtml(id.system)}</b>. Kartouch ne fournit pas d'émulateur ${escapeHtml(id.system)} : si tu en installes un toi-même sur ton téléphone, Kartouch le trouvera et lancera le jeu avec.`,'err');
    }else{
      say(`❌ Pour jouer à <b>${escapeHtml(gameName)}</b> (${escapeHtml(id.system)}), installe un émulateur ${escapeHtml(id.system)} sur ton téléphone, par exemple <b>${escapeHtml(ANDROID_SUGGEST[id.engine]||info.label)}</b>, puis relance le jeu.<br><button type="button" onclick="AndroidLauncher().openStore({engine:'${id.engine}'})">▶ OUVRIR LE PLAY STORE</button>`,'err');
    }
    logDiag('POWER ENGINE',`${info.label} manquant (Android) pour ${gameName}`,'err');
    return;
  }
  if(!bridgeState.connected){
    say(`❌ <b>${escapeHtml(gameName)}</b> (${escapeHtml(id.system)}) doit tourner sur ton PC avec <b>${escapeHtml(info.label)}</b>, mais le Desktop Bridge n'est pas connecté.<br>Ferme cet onglet et lance <b>start-jarvis-pc.bat</b>.<br><small>${escapeHtml(bridgeState.error||'')}</small>`,'err');
  }else if(SELF_INSTALL.has(id.engine)){
    say(`❌ <b>${escapeHtml(gameName)}</b> est un jeu <b>${escapeHtml(id.system)}</b>. Kartouch n'installe pas d'émulateur ${escapeHtml(id.system)} : si tu installes <b>${escapeHtml(info.label)}</b> toi-même, Kartouch le trouvera tout seul et lancera le jeu avec.`,'err');
  }else{
    say(`❌ <b>${escapeHtml(info.label)}</b> (${escapeHtml(id.system)}) n'est pas installé ou introuvable.<br>1. Télécharge-le : <a href="${info.url}" target="_blank" rel="noopener">${escapeHtml(info.url)}</a><br>2. Installe-le, ou décompresse-le dans <b>engines\\${escapeHtml(id.engine)}\\</b> à côté de Kartouch, ou indique le chemin de son .exe dans <b>engines.json</b>.<br>3. Relance le jeu (bouton ⚙ POWER ENGINES pour vérifier).`,'err');
  }
  logDiag('POWER ENGINE',`${info.label} manquant pour ${gameName}`,'err');
}

/* ---------- plan de lancement ---------- */
async function planLaunch(files){
  await refreshBridge();
  const byName=new Map(files.map(f=>[f.name,f]));
  const mainName=pickMain(files.map(f=>f.name));
  if(!mainName){ setStatus('Format inconnu','err'); setMessage('❌ Aucun fichier de jeu reconnu dans la sélection.','err'); return null; }
  const main=byName.get(mainName), ext=extOf(mainName);
  const total=files.reduce((a,f)=>a+f.size,0);

  if((ext==='zip'||ext==='7z') && IS_ANDROID){
    // V80 — le téléphone décompresse lui-même le .zip (sans Internet), puis le jeu part dans le lecteur intégré.
    let out=null;
    if(ext==='zip' && main.android && typeof AndroidLauncher()?.unzip==='function'){
      try{
        setStatus('Décompression…','warn'); setMessage(`⏳ Décompression de <b>${escapeHtml(mainName)}</b> sur ton téléphone…`,'warn');
        // V90 — pourcentage en direct (les gros jeux DS/PSP prennent du temps : on voit que ça avance).
        let sub=null;
        try{ sub=await AndroidLauncher().addListener?.('unzipProgress',d=>{ if(d&&d.percent>=0){ setStatus('Décompression '+d.percent+' %','warn'); setMessage(`⏳ Décompression de <b>${escapeHtml(mainName)}</b> : ${d.percent} % <small>(une seule fois par jeu, l’écran reste allumé)</small>`,'warn'); } }); }catch(e){}
        try{ out=await AndroidLauncher().unzip({uri:main.uri,name:main.name}); }
        finally{ try{ sub?.remove?.(); }catch(e){} }
      }catch(e){
        // Ancien APK sans décompression : Capacitor répond « not implemented » → chemin de secours plus bas.
        if(!(e?.code==='UNIMPLEMENTED' || /not implemented|unimplemented/i.test(e?.message||''))){
          setStatus('Erreur ZIP','err'); setMessage('❌ '+escapeHtml(e.message||String(e))+'<br><small>Tu peux aussi décompresser le zip avec l’app Fichiers du téléphone, puis choisir le jeu extrait.</small>','err'); return null;
        }
      }
    }
    if(out){
      const inner=(out?.files||[]).map(makeAndroidFile).filter(f=>!/\.(zip|7z)$/i.test(f.name)); // pas d'archive dans l'archive
      // V93 — jeu DOS (programme .exe / .com / .bat, aucune ROM de console) : DOSBox Pure ouvre le .zip d'origine.
      if(!pickMain(inner.map(f=>f.name)) && inner.some(f=>/\.(exe|com|bat)$/i.test(f.name))){
        const id={web:'dosbox_pure',system:'DOS'};
        const core=embeddedCoreFor(id);
        return core?{mode:'embedded',core,id,main,files:[main],total}:{mode:'web',main};
      }
      if(!pickMain(inner.map(f=>f.name))){ setStatus('Format inconnu','err'); setMessage('❌ Aucun jeu reconnu dans <b>'+escapeHtml(mainName)+'</b>.','err'); return null; }
      const plan=await planLaunch(inner);
      if(plan && plan.mode!=='embedded'){
        // Une app d'émulation externe ne peut pas lire les fichiers internes de Kartouch.
        setStatus('Archive','err'); setMessage('❌ Décompresse d’abord <b>'+escapeHtml(mainName)+'</b> avec l’app Fichiers de ton téléphone, puis choisis le jeu extrait.','err'); return null;
      }
      return plan;
    }
    if(total>=NATIVE_MIN_BYTES || ext==='7z'){ setStatus('Archive','err'); setMessage('❌ Décompresse d’abord <b>'+escapeHtml(mainName)+'</b> avec l’app Fichiers de ton téléphone, puis choisis le jeu extrait.','err'); return null; }
    return {mode:'web',main};
  }
  if(ext==='zip'||ext==='7z'){
    if(bridgeState.connected && (total>=NATIVE_MIN_BYTES || ext==='7z')) return {mode:'native',archive:true,main,files:[main],total};
    if(ext==='7z'){ setStatus('Bridge requis','err'); setMessage('❌ Les archives .7z sont décompressées par ton PC : lance <b>start-jarvis-pc.bat</b>.','err'); return null; }
    return {mode:'web',main};
  }

  // Vérifie que toutes les pistes d'un .cue / .gdi / .m3u ont été sélectionnées.
  let dataFile=null;
  let missing=[];
  if(['cue','gdi','m3u'].includes(ext) && main.size<1048576){
    const refs=referencedFiles(await main.text(), ext);
    const have=new Set(files.map(f=>f.name.toLowerCase()));
    missing=refs.filter(r=>!have.has(r.toLowerCase()));
    // Sur Android, un émulateur externe retrouve parfois seul les pistes : on ne bloque que plus loin.
    if(missing.length && !IS_ANDROID){
      setStatus('Fichiers manquants','err');
      setMessage(`❌ <b>${escapeHtml(mainName)}</b> a besoin de ${missing.length} autre(s) fichier(s) : <b>${missing.slice(0,6).map(escapeHtml).join(', ')}</b>${missing.length>6?'…':''}<br>Clique sur LOAD ROM et sélectionne <b>tous</b> les fichiers du jeu ensemble (Ctrl + clic, ou Ctrl + A dans le dossier).`,'err');
      return null;
    }
    if(ext==='cue' && refs[0]) dataFile=byName.get(files.find(f=>f.name.toLowerCase()===refs[0].toLowerCase())?.name);
  }

  let id=await identifyGame(fileReader(main), dataFile?fileReader(dataFile):null);
  // V67 : jeux PS2 — numéro de série mémorisé (liste « Jeux jouables ») et note de compatibilité préparée.
  if(id?.engine==='pcsx2' && id.id && typeof window.rememberPs2Serial==='function'){ window.rememberPs2Serial(main.name, id.id); window.ps2CompatWarm(); }
  if(!id){ setStatus('Format inconnu','err'); setMessage('❌ Format non pris en charge : <b>.'+escapeHtml(ext)+'</b>','err'); return null; }
  if(id.id) logDiag('ROM',`${id.system} identifié (${id.id})`,'ok');
  id=await adaptPs2(id);

  if(IS_ANDROID){
    const core=embeddedCoreFor(id);
    if(core && !(PREFER_EXTERNAL.has(id.engine) && engineReady(id.engine))){
      if(missing.length){
        setStatus('Fichiers manquants','err');
        setMessage(`❌ <b>${escapeHtml(mainName)}</b> a besoin de : <b>${missing.slice(0,6).map(escapeHtml).join(', ')}</b>${missing.length>6?'…':''}<br>Sélectionne tous les fichiers du jeu ensemble, ou ajoute le dossier du jeu dans ⚙ POWER ENGINES.`,'err');
        return null;
      }
      return {mode:'embedded',core,id,main,files,total};
    }
  }

  const preferNative=id.engine==='melonds' && !IS_ANDROID && bridgeState.connected && dsNativePref();
  const dsWeb=id.engine==='melonds' && !preferNative && total<=DS_WEB_MAX;
  const tooBigForWeb=total>=NATIVE_MIN_BYTES && !dsWeb;
  // V66 : PS1 sans BIOS sur ce PC → dans Kartouch (le cœur du navigateur n'en a pas besoin), pas DuckStation.
  if(id.engine==='duckstation' && id.web && !IS_ANDROID && bridgeState.connected && total<=WEB_MAX_PS1_BYTES && await biosMissing('duckstation')){
    logDiag('POWER ENGINE','PS1 sans BIOS sur ce PC : jeu lancé dans Kartouch','info');
    return {mode:'web',main,webCore:id.web,extraFiles:files.filter(f=>f!==main),id};
  }
  if(id.engine && !engineReady(id.engine) && canAutoInstall(id.engine) && (!id.web || tooBigForWeb || preferNative || (id.web==='pcsx_rearmed' && total>WEB_MAX_PS1_BYTES))){
    // Si l'installation échoue pour un jeu DS, on joue quand même dans le navigateur.
    if(!(await autoInstallEngine(id.engine, mainName)) && !preferNative) return null;
  }
  if(id.engine && engineReady(id.engine) && (!id.web || tooBigForWeb || preferNative)) return {mode:'native',id,main,files,total};
  if(id.web){
    if(id.web==='pcsx_rearmed' && total>WEB_MAX_PS1_BYTES){ showEngineMissing(id, mainName, files); return null; }
    if(id.engine && tooBigForWeb) logDiag('POWER ENGINE',`${ENGINE_INFO[id.engine]?.label} absent : ${mainName} lancé dans le navigateur`,'warn');
    return {mode:'web',main,webCore:id.web,extraFiles:files.filter(f=>f!==main),id};
  }
  showEngineMissing(id, mainName, files);
  return null;
}

async function runNativePlan(plan){
  if(IS_ANDROID) return await runAndroidPlan(plan);
  const folder=safeSeg(stemOf(plan.main.name));
  let id=plan.id, launchRel;
  try{
    if(plan.archive){
      const arcRel=folder+'/'+safeSeg(plan.main.name);
      let res=await bridgeGet('/extracted?path='+encodeURIComponent(arcRel)+'&size='+plan.main.size);
      if(!res.done){
        await ensureStored(plan.main, arcRel, 1, 1);
        setStatus('Décompression…','warn');
        setMessage('🗜 Décompression de <b>'+escapeHtml(plan.main.name)+'</b> sur ton PC…','warn');
        res=await bridgePost('/extract',{path:arcRel,size:plan.main.size});
      }
      launchRel=pickMain([].concat(res.files||[]));
      if(!launchRel) throw new Error('Aucun jeu reconnu dans l’archive.');
      const reader=await storedReader(launchRel);
      let dataReader=null;
      if(extOf(launchRel)==='cue'){
        const cueTxt=asciiAt(await reader.read(0,65536),0,65536);
        const first=referencedFiles(cueTxt,'cue')[0];
        const dir=launchRel.split('/').slice(0,-1).join('/');
        if(first) dataReader=await storedReader((dir?dir+'/':'')+first).catch(()=>null);
      }
      id=await identifyGame(reader, dataReader);
      if(!id) throw new Error('Format non pris en charge : '+baseOf(launchRel));
      if(!id.engine){ throw new Error(`${baseOf(launchRel)} (${id.system}) est un petit jeu : décompresse l’archive et charge-le directement.`); }
      id=await adaptPs2(id);
      if(!engineReady(id.engine) && !(canAutoInstall(id.engine) && await autoInstallEngine(id.engine, baseOf(launchRel)))){ if(!canAutoInstall(id.engine)) showEngineMissing(id, baseOf(launchRel)); return null; }
    }else{
      for(let i=0;i<plan.files.length;i++) await ensureStored(plan.files[i], folder+'/'+safeSeg(plan.files[i].name), i+1, plan.files.length);
      launchRel=folder+'/'+safeSeg(plan.main.name);
    }
    if(await biosMissing(id.engine)){ showBiosNeeded({...plan,id}, baseOf(launchRel)); return null; }
    setStatus('Lancement…','warn');
    setMessage(`⏳ Lancement de <b>${escapeHtml(baseOf(launchRel))}</b> dans <b>${escapeHtml(ENGINE_INFO[id.engine]?.label||id.engine)}</b>… (vérification que l’émulateur démarre bien)`,'warn');
    const launched=await bridgePost('/launch-stored',{engine:id.engine,path:launchRel,fullscreen:nativeFullscreen(),hd:window.jarvisNativeHd?.()||1});
    const info=ENGINE_INFO[id.engine];
    setStatus('En jeu — '+info.label,'ok');
    setMessage(`✅ <b>${escapeHtml(baseOf(launchRel))}</b> lancé dans <b>${escapeHtml(info.label)}</b> (${escapeHtml(id.system)}). Le jeu est gardé sur ton PC : relance-le depuis la bibliothèque, sans recopie.`+engineNote(id),'ok');
    watchEngineHang(launched, baseOf(launchRel), id);
    return {native:true,name:plan.main.name,size:plan.total,system:id.system,engine:id.engine,path:launchRel,ext:extOf(launchRel)};
  }catch(e){
    if(e.code==='NO_ENGINE'){ await refreshBridge(true); showEngineMissing(id||{engine:'?',system:'?'}, plan.main.name, plan.files); return null; }
    setStatus('Erreur moteur natif','err');
    setMessage('❌ '+escapeHtml(e.message||String(e)),'err');
    logDiag('POWER ENGINE',e.message||String(e),'err');
    return null;
  }
}

// Lecteur intégré : le cœur libretro tourne dans Kartouch (aucune app à installer).
async function runEmbeddedPlan(plan){
  const id=plan.id;
  try{
    const files=plan.files.map(f=>({uri:f.uri,name:f.name}));
    const gameId=safeSeg(stemOf(plan.main.name)).replace(/[^A-Za-z0-9_-]/g,'_')+'_'+plan.main.size;
    setStatus('Lancement…','warn');
    const resume=resumeAndroidRequested; resumeAndroidRequested=false;
    await AndroidLauncher().play({core:plan.core,files,mainIndex:plan.files.indexOf(plan.main),gameId,title:stemOf(plan.main.name),resume});
    setStatus('En jeu — '+(CORE_SYSTEMS[plan.core]||plan.core),'ok');
    setMessage(`✅ <b>${escapeHtml(plan.main.name)}</b> lancé dans le lecteur Kartouch (${escapeHtml(id.system)}).`,'ok');
    return {native:true,android:true,embedded:true,name:plan.main.name,size:plan.total,system:id.system,engine:'core:'+plan.core,path:plan.main.uri,ext:extOf(plan.main.name),
      androidFile:{uri:plan.main.uri,name:plan.main.name,size:plan.main.size},siblings:plan.files.filter(f=>f!==plan.main).map(f=>({uri:f.uri,name:f.name,size:f.size}))};
  }catch(e){ setStatus('Erreur','err'); setMessage('❌ '+escapeHtml(e.message||String(e)),'err'); return null; }
}

async function runAndroidPlan(plan){
  const id=plan.id, info=ENGINE_INFO[id.engine]||{label:id.engine};
  try{
    setStatus('Lancement…','warn');
    const r=await AndroidLauncher().launch({engine:id.engine,uri:plan.main.uri});
    setStatus('En jeu — '+(r.label||info.label),'ok');
    const tip=extOf(plan.main.name)==='cue'?'<br><small>Si l’émulateur ne trouve pas les pistes .bin, convertis le jeu en .chd (un seul fichier).</small>':'';
    setMessage(`✅ <b>${escapeHtml(plan.main.name)}</b> lancé dans <b>${escapeHtml(r.label||info.label)}</b> (${escapeHtml(id.system)}).${tip}`+engineNote(id),'ok');
    return {native:true,android:true,name:plan.main.name,size:plan.total,system:id.system,engine:id.engine,path:plan.main.uri,ext:extOf(plan.main.name),
      androidFile:plan.main.uri?{uri:plan.main.uri,name:plan.main.name,size:plan.main.size}:null,siblings:(plan.files||[]).filter(f=>f!==plan.main).map(f=>({uri:f.uri,name:f.name,size:f.size}))};
  }catch(e){
    if(e.code==='NO_ENGINE'||/NO_ENGINE|Aucun émulateur/.test(e.message||'')){ await refreshBridge(true); showEngineMissing(id, plan.main.name, plan.files); return null; }
    setStatus('Erreur','err'); setMessage('❌ '+escapeHtml(e.message||String(e)),'err'); return null;
  }
}

// Relance depuis la bibliothèque d'un jeu déjà stocké sur le PC.
async function launchStoredGame(g){
  if(g.native?.android){
    await refreshBridge(true);
    if(!engineReady(g.native.engine)){ showEngineMissing({engine:g.native.engine,system:g.system}, g.name, [{android:true,uri:g.native.path,name:g.name,size:g.size}]); return false; }
    const r=await runAndroidPlan({id:{engine:g.native.engine,system:g.system},main:{name:g.name,uri:g.native.path},total:g.size});
    if(r){ g.lastPlayed=Date.now(); await dbPut(g); libraryGames=await dbAll(); renderLibrary(); renderStats(); updateGameCenter(); }
    return !!r;
  }
  await refreshBridge(true);
  const id=await adaptPs2({engine:g.native.engine,system:g.system});
  if(id.engine!==g.native.engine){ g.native.engine=id.engine; await dbPut(g); }
  // V78 — jeu DS gardé sur le PC (ancien lancement avec melonDS) : joué dans Kartouch, sauf si melonDS est choisi
  // dans ⚙. L'entrée de la bibliothèque devient une entrée « dans Kartouch » (temps de jeu et favori gardés).
  if(id.engine==='melonds' && !dsNativePref() && (g.size||0)<=DS_WEB_MAX && typeof window.jarvisRawStored==='function'){
    try{
      setStatus('Chargement…','warn'); setMessage(`⏳ Chargement de <b>${escapeHtml(g.name)}</b> dans Kartouch…`,'warn');
      const file=new File([await window.jarvisRawStored(g.native.path)], baseOf(g.native.path), {type:'application/octet-stream'});
      const r=await startRom(file);
      if(r){
        const fresh=(await dbAll()).find(x=>x.id!==g.id && !x.native && x.name===file.name && x.size===file.size);
        if(fresh){ fresh.totalTime=(fresh.totalTime||0)+(g.totalTime||0); fresh.favorite=fresh.favorite||g.favorite; await dbPut(fresh); await dbDelete(g.id); currentGameId=fresh.id; }
        libraryGames=await dbAll(); renderLibrary(); renderStats(); updateGameCenter();
      }
      return !!r;
    }catch(e){ setStatus('Erreur','err'); setMessage('❌ '+escapeHtml(e.message||String(e)),'err'); return false; }
  }
  // V71 — jeu PS1 sans BIOS sur ce PC : joué dans Kartouch (le cœur du navigateur n'a pas besoin de BIOS).
  if(id.engine==='duckstation' && (g.size||0)<=WEB_MAX_PS1_BYTES && await biosMissing('duckstation')){
    try{
      setStatus('Chargement…','warn'); setMessage(`⏳ Chargement de <b>${escapeHtml(g.name)}</b> dans Kartouch…`,'warn');
      const dir=g.native.path.split('/').slice(0,-1).join('/'), pre=dir?dir+'/':'';
      const mk=async rel=>new File([await window.jarvisRawStored(rel)], baseOf(rel), {type:'application/octet-stream'});
      const main=await mk(g.native.path), all=[main];
      if(['cue','m3u','ccd'].includes(extOf(g.name))){
        const txt=asciiAt(new Uint8Array(await main.slice(0,65536).arrayBuffer()),0,65536);
        for(const f of referencedFiles(txt, extOf(g.name)==='ccd'?'cue':extOf(g.name))) all.push(await mk(pre+f));
      }
      currentGameId=g.id; g.lastPlayed=Date.now(); await dbPut(g);
      const r=await startRom(main, all);
      libraryGames=await dbAll(); renderLibrary(); renderStats(); updateGameCenter();
      return !!r;
    }catch(e){ setStatus('Erreur','err'); setMessage('❌ '+escapeHtml(e.message||String(e)),'err'); return false; }
  }
  if(!engineReady(id.engine) && canAutoInstall(id.engine) && !(await autoInstallEngine(id.engine, g.name))) return false;
  if(!engineReady(id.engine)){ showEngineMissing(id, g.name); return false; }
  try{
    setStatus('Lancement…','warn');
    setMessage(`⏳ Lancement de <b>${escapeHtml(g.name)}</b> dans <b>${escapeHtml(ENGINE_INFO[id.engine]?.label||id.engine)}</b>… (vérification que l’émulateur démarre bien)`,'warn');
    const launched=await bridgePost('/launch-stored',{engine:id.engine,path:g.native.path,fullscreen:nativeFullscreen(),hd:window.jarvisNativeHd?.()||1});
    setStatus('En jeu — '+ENGINE_INFO[id.engine].label,'ok');
    setMessage(`✅ <b>${escapeHtml(g.name)}</b> relancé dans <b>${escapeHtml(ENGINE_INFO[id.engine].label)}</b>.`+(['play','dolphin'].includes(id.engine)?engineNote(id):''),'ok');
    watchEngineHang(launched, g.name, id);
    g.lastPlayed=Date.now(); await dbPut(g); libraryGames=await dbAll(); renderLibrary(); renderStats(); updateGameCenter();
    return true;
  }catch(e){
    setStatus('Jeu introuvable','err');
    setMessage(e.code==='NOT_STORED'
      ? `❌ La copie de <b>${escapeHtml(g.name)}</b> n'est plus dans le dossier games\\ de Kartouch. Recharge le jeu avec LOAD ROM.`
      : '❌ '+escapeHtml(e.message),'err');
    return false;
  }
}


// V83 — rapport du dernier plantage (Android) : affiché au lancement suivant, pour pouvoir l'envoyer.
function crashSummary(t){
  const lines=String(t||'').split('\n').map(l=>l.trim()).filter(Boolean);
  const caused=lines.filter(l=>/^Caused by:/.test(l)).pop();
  return (caused||lines.slice(1).find(l=>!/^at /.test(l))||lines[0]||'').replace(/^Caused by:\s*/,'');
}
if(IS_ANDROID && typeof window.setTimeout==="function") window.setTimeout(async()=>{
  try{
    const r=await AndroidLauncher()?.lastCrash?.(); const t=(r?.text||'').trim(); if(!t) return;
    setStatus('Plantage précédent','err');
    setMessage('⚠ Kartouch s’est fermé la dernière fois. Cause : <b>'+escapeHtml(crashSummary(t).slice(0,300))+'</b><br><small>Fais une capture de ce message et envoie-la. Détails :</small><pre style="white-space:pre-wrap;font-size:10px;max-height:180px;overflow:auto">'+escapeHtml(t.slice(0,3000))+'</pre>','err');
    try{ document.getElementById('msg')?.scrollIntoView({block:'center'}); }catch(e){}
  }catch(e){ /* ancien APK sans rapport */ }
},1200);

// V88 — réglage « Plein écran sur téléphone et tablette » (Android ; ancien APK sans la méthode : réglage caché).
if(IS_ANDROID && typeof window.setTimeout==="function") window.setTimeout(async()=>{
  try{
    const L=AndroidLauncher(); if(!L) return;
    const r=await L.getImmersive(); const row=document.getElementById('immersiveRow'), t=document.getElementById('immersiveToggle');
    if(!row||!t) return;
    row.hidden=false; t.checked=!!r?.on;
    t.onchange=async()=>{ try{ await L.setImmersive({on:t.checked}); }catch(e){ t.checked=!t.checked; } };
  }catch(e){ /* ancien APK */ }
},800);
