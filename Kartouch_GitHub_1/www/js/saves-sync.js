/* Kartouch — saves-sync.js : sauvegardes des jeux joués DANS Kartouch (navigateur), copiées dans le dossier Kartouch
   (saves\jarvis-saves.json, via le Desktop Bridge). Kartouch sur un SSD externe = tes sauvegardes te suivent.
   Contenu : réglages et bibliothèque (localStorage), bases IndexedDB (sauvegardes en jeu, états, points de
   reprise). Exclus : cœurs et copies de ROM d'EmulatorJS (retéléchargeables), données des ROM de la bibliothèque
   (fichiers parfois énormes : la fiche du jeu est gardée, le fichier sera redemandé sur un autre PC). */
(function(){
  const SKIP_DB=/EmulatorJS-(core|roms|bios)/i;
  const SKIP_LS=new Set(['jarvisSavesSyncedAt','jarvisSavesFileMtime']);
  const bridgeOk=()=>!IS_ANDROID && !!window.JARVIS_BRIDGE_TOKEN;
  const b64=buf=>{ const u=new Uint8Array(buf); let s=''; for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
  const unb64=s=>{ const bin=atob(s), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return u.buffer; };

  // Valeurs IndexedDB → JSON (binaires en base64, avec leur type) et retour.
  async function enc(v){
    if(v===null || typeof v!=='object') return v;
    if(v instanceof ArrayBuffer) return {__b:b64(v),t:'ArrayBuffer'};
    if(ArrayBuffer.isView(v)) return {__b:b64(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength)),t:v.constructor.name};
    if(v instanceof Blob) return {__b:b64(await v.arrayBuffer()),t:'Blob',m:v.type};
    if(v instanceof Date) return {__d:v.getTime()};
    if(Array.isArray(v)){ const a=[]; for(const x of v) a.push(await enc(x)); return a; }
    const o={}; for(const [k,x] of Object.entries(v)) o[k]=await enc(x); return o;
  }
  function dec(v){
    if(v===null || typeof v!=='object') return v;
    if(Array.isArray(v)) return v.map(dec);
    if('__b' in v){ const buf=unb64(v.__b); if(v.t==='ArrayBuffer') return buf; if(v.t==='Blob') return new Blob([buf],{type:v.m||''}); const C=window[v.t]; return C?new C(buf):new Uint8Array(buf); }
    if('__d' in v) return new Date(v.__d);
    const o={}; for(const [k,x] of Object.entries(v)) o[k]=dec(x); return o;
  }
  const req=r=>new Promise((res,rej)=>{ r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
  function openDb(name, version, upgrade){
    return new Promise((res,rej)=>{ const r=version?indexedDB.open(name,version):indexedDB.open(name); if(upgrade) r.onupgradeneeded=()=>upgrade(r.result); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onblocked=()=>rej(new Error('base '+name+' occupée')); });
  }

  async function exportAll(){
    const out={format:'jarvis-saves',version:1,at:Date.now(),localStorage:{},dbs:[]};
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(!SKIP_LS.has(k)) out.localStorage[k]=localStorage.getItem(k); }
    const list=indexedDB.databases?await indexedDB.databases():[{name:JDB_NAME}];
    for(const info of list){
      if(!info.name || SKIP_DB.test(info.name)) continue;
      const db=await openDb(info.name);
      const meta={name:info.name,version:db.version,stores:[]};
      const names=[...db.objectStoreNames].filter(n=>!(info.name===JDB_NAME && n==='gameData'));
      if(names.length){
        const tx=db.transaction(names,'readonly');
        const raw=await Promise.all(names.map(n=>new Promise((res,rej)=>{
          const st=tx.objectStore(n), rows=[];
          const c=st.openCursor(); c.onsuccess=()=>{ const cur=c.result; if(cur){ rows.push([cur.primaryKey,cur.value]); cur.continue(); } else res({st,rows}); }; c.onerror=()=>rej(c.error);
        })));
        for(const {st,rows} of raw){
          const s={name:st.name,keyPath:st.keyPath,autoIncrement:st.autoIncrement,indexes:[...st.indexNames].map(n=>{ const ix=st.index(n); return {name:n,keyPath:ix.keyPath,unique:ix.unique,multiEntry:ix.multiEntry}; }),rows:[]};
          for(let [k,v] of rows){
            // Bibliothèque : on garde la fiche du jeu, pas le fichier ROM lui-même.
            if(info.name===JDB_NAME && st.name==='games' && v && typeof v==='object'){ v={...v}; delete v.data; delete v.blob; delete v.hasData; v.dataMissing=true; }
            s.rows.push([await enc(k),await enc(v)]);
          }
          meta.stores.push(s);
        }
      }
      db.close();
      out.dbs.push(meta);
    }
    return out;
  }
  async function importAll(data){
    if(data?.format!=='jarvis-saves') throw new Error('fichier de sauvegardes non reconnu');
    for(const [k,v] of Object.entries(data.localStorage||{})) try{ localStorage.setItem(k,v); }catch(e){}
    try{ if(typeof jdb!=='undefined' && jdb){ jdb.close(); jdb=null; } }catch(e){}
    for(const meta of data.dbs||[]){
      let db=await openDb(meta.name);
      const missing=meta.stores.filter(s=>!db.objectStoreNames.contains(s.name));
      if(missing.length){
        const v=Math.max(db.version+1,meta.version||1); db.close();
        db=await openDb(meta.name,v,up=>{ for(const s of missing){ if(up.objectStoreNames.contains(s.name)) continue; const os=up.createObjectStore(s.name,s.keyPath!=null?{keyPath:s.keyPath,autoIncrement:s.autoIncrement}:{autoIncrement:s.autoIncrement}); for(const ix of s.indexes||[]) try{ os.createIndex(ix.name,ix.keyPath,{unique:ix.unique,multiEntry:ix.multiEntry}); }catch(e){} } });
      }
      const names=meta.stores.map(s=>s.name);
      if(!names.length){ db.close(); continue; }
      const tx=db.transaction(names,'readwrite');
      for(const s of meta.stores){
        const st=tx.objectStore(s.name);
        // On ne remplace que les entrées sauvegardées : un jeu ajouté sur ce PC n'est pas effacé.
        for(const [k,v] of s.rows){
          let val=dec(v);
          if(meta.name===JDB_NAME && s.name==='games'){ const cur=await req(st.get(dec(k))).catch(()=>null); if(cur?.data) val={...val,data:cur.data,dataMissing:false}; else if(cur?.hasData) val={...val,hasData:true,dataMissing:false}; }
          if(st.keyPath!=null) st.put(val); else st.put(val,dec(k));
        }
      }
      await new Promise((res,rej)=>{ tx.oncomplete=res; tx.onerror=()=>rej(tx.error); tx.onabort=()=>rej(tx.error); });
      db.close();
    }
  }

  let busy=false, lastExport=0;
  async function exportToJarvis(reason){
    if(!bridgeOk() || busy) return null;
    busy=true;
    try{
      const data=await exportAll();
      const r=await bridgeFetch('/saves',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      lastExport=Date.now();
      try{ localStorage.setItem('jarvisSavesSyncedAt',String(lastExport)); localStorage.setItem('jarvisSavesFileMtime',String(r.mtime)); }catch(e){}
      if(reason!=='auto') logDiag('SAVES',`Sauvegardes copiées dans le dossier Kartouch (${fmtSize(r.size)})`,'ok');
      showState();
      return r;
    }catch(e){ logDiag('SAVES','Copie des sauvegardes impossible : '+e.message,'warn'); return null; }
    finally{ busy=false; }
  }
  async function importFromJarvis(){
    const data=await bridgeGet('/saves');
    await importAll(data);
    const info=await bridgeGet('/saves/info');
    try{ localStorage.setItem('jarvisSavesSyncedAt',String(Date.now())); localStorage.setItem('jarvisSavesFileMtime',String(info.mtime||0)); }catch(e){}
    return data;
  }
  async function showState(){
    const el=document.getElementById('savesState'); if(!el) return;
    if(!bridgeOk()){ el.textContent='Disponible sur PC (start-jarvis-pc.bat).'; return; }
    try{
      const i=await bridgeGet('/saves/info');
      el.textContent=i.exists?`Dernière copie dans le dossier Kartouch : ${new Date(i.mtime).toLocaleString('fr-FR')} (${fmtSize(i.size)}).`:'Aucune copie pour l’instant.';
    }catch(e){ el.textContent='—'; }
  }
  window.JARVIS_SAVES={exportAll,importAll,exportToJarvis,importFromJarvis};

  // Au démarrage : sauvegardes plus récentes dans le dossier Kartouch (autre PC) → reprise automatique si ce PC
  // n'a encore rien, sinon proposition.
  window.jarvisLoadSavesFromSsd=async function(){
    try{ setMessage('⏳ Chargement des sauvegardes du dossier Kartouch…','warn'); await importFromJarvis(); location.reload(); }
    catch(e){ setMessage('❌ Chargement des sauvegardes impossible : '+escapeHtml(e.message),'err'); }
  };
  window.jarvisKeepLocalSaves=()=>{ exportToJarvis('manual'); setMessage('✅ Sauvegardes de ce PC gardées et copiées dans le dossier Kartouch.','ok'); };
  async function startup(){
    if(!bridgeOk()) return;
    let info; try{ info=await bridgeGet('/saves/info'); }catch(e){ return; }
    const known=Number(localStorage.getItem('jarvisSavesFileMtime')||0), synced=localStorage.getItem('jarvisSavesSyncedAt');
    if(info.exists && info.mtime>known+2000){
      let local=0; try{ local=(await dbAll()).length; }catch(e){}
      if(!synced && !local){ logDiag('SAVES','Sauvegardes du dossier Kartouch chargées sur ce PC','ok'); await importFromJarvis(); location.reload(); return; }
      setMessage(`💾 Le dossier Kartouch contient des sauvegardes plus récentes (${new Date(info.mtime).toLocaleString('fr-FR')}), sans doute d’un autre PC.<br>`
        +`<button type="button" onclick="jarvisLoadSavesFromSsd()">📥 CHARGER CES SAUVEGARDES</button> <button type="button" onclick="jarvisKeepLocalSaves()">GARDER CELLES DE CE PC</button>`,'warn');
      return;
    }
    if(!info.exists) setTimeout(()=>exportToJarvis('auto'),3000);
  }
  // Copies automatiques : toutes les 5 minutes, quand on quitte la fenêtre, et après une sauvegarde d'état.
  setInterval(()=>{ if(Date.now()-lastExport>4*60000) exportToJarvis('auto'); },5*60000);
  window.addEventListener('blur',()=>{ if(Date.now()-lastExport>60000) exportToJarvis('auto'); });
  document.getElementById('savesExport')?.addEventListener('click',async()=>{ const r=await exportToJarvis('manual'); setMessage(r?'✅ Sauvegardes copiées dans le dossier Kartouch (saves\\).':'❌ Copie impossible : ouvre Kartouch avec start-jarvis-pc.bat.',r?'ok':'err'); });
  document.getElementById('savesImport')?.addEventListener('click',()=>window.jarvisLoadSavesFromSsd());
  document.getElementById('settingsBtn')?.addEventListener('click',showState);
  setTimeout(startup,1500);
})();
