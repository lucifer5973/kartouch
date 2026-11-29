// V94 — EmulatorJS dans l'APK, en version allégée (Kartouch Android 100 % hors ligne).
// Lancé par build-android.ps1 après « cap sync » : travaille sur la copie Android
// (android/app/src/main/assets/public/emulatorjs/data), jamais sur www/ (la version PC garde tout).
//
// Ce qui est retiré de la copie Android :
//   • les variantes « legacy » (vieux navigateurs) et « thread » (inutilisables dans l'appli) ;
//   • le cœur web d'une console qui a déjà son émulateur intégré (jniLibs) : il ne servirait jamais.
// Ce qui reste : loader, interface, et les cœurs web des consoles SANS émulateur intégré (secours hors ligne).
//
// Utilisation : node scripts/prune-android-ejs.js [--dry-run]
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = process.env.KARTOUCH_ANDROID_ASSETS || path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'public');
const JNI = process.env.KARTOUCH_JNI || path.join(ROOT, 'android', 'app', 'src', 'main', 'jniLibs', 'arm64-v8a');
const DRY = process.argv.includes('--dry-run');

// Correspondance cœur web → émulateurs intégrés possibles (lue dans routing.js : une seule source de vérité).
function embedCores() {
  const src = fs.readFileSync(path.join(ROOT, 'www', 'js', 'routing.js'), 'utf8');
  const m = src.match(/const EMBED_CORES\s*=\s*(\{[\s\S]*?\n\});/);
  if (!m) throw new Error('EMBED_CORES introuvable dans routing.js');
  return vm.runInNewContext('(' + m[1] + ')');
}

function nativePresent() {
  const have = new Set();
  if (fs.existsSync(JNI)) for (const f of fs.readdirSync(JNI)) {
    const m = f.match(/^lib(.+)_libretro_android\.so$/);
    if (m) have.add(m[1]);
  }
  return have;
}

function main() {
  const data = path.join(ASSETS, 'emulatorjs', 'data');
  if (!fs.existsSync(path.join(data, 'loader.js'))) {
    console.log('• EmulatorJS absent de la copie Android : rien à alléger (les secours passeront par Internet).');
    return { kept: [], removed: 0, bytes: 0 };
  }
  const EMBED = embedCores(), have = nativePresent();
  const covered = core => (EMBED[core] || []).some(n => have.has(n));
  const coresDir = path.join(data, 'cores');
  let removed = 0, bytes = 0; const kept = new Set();
  const drop = p => { bytes += fs.statSync(p).size; removed++; if (!DRY) fs.rmSync(p); };
  if (fs.existsSync(coresDir)) for (const f of fs.readdirSync(coresDir)) {
    const p = path.join(coresDir, f);
    if (fs.statSync(p).isDirectory()) {
      // rapports par cœur (reports/<cœur>.json) : on retire ceux des cœurs retirés
      if (f === 'reports') for (const r of fs.readdirSync(p)) { const c = r.replace(/\.json$/, ''); if (covered(c)) drop(path.join(p, r)); }
      continue;
    }
    const m = f.match(/^(.+?)-(?:thread-)?(?:legacy-)?wasm\.data$/);
    if (!m) continue;                                   // fichier inconnu : gardé par prudence
    const core = m[1];
    if (/-legacy-|-thread-/.test(f) || covered(core)) { drop(p); continue; }
    kept.add(core);
  }
  console.log(`✔ EmulatorJS allégé pour Android : ${removed} fichier(s) retiré(s) (${(bytes / 1048576).toFixed(0)} Mo).` +
    ` Secours hors ligne gardés : ${kept.size ? [...kept].sort().join(', ') : 'aucun (toutes les consoles ont leur émulateur intégré)'}.`);
  return { kept: [...kept], removed, bytes };
}

if (require.main === module) {
  try { main(); } catch (e) { console.error('✖ ' + e.message); process.exit(1); }
}
module.exports = { main, embedCores };
