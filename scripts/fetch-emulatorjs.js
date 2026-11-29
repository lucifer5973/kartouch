// Installe EmulatorJS (version figée) DANS l'app : www/emulatorjs/data/
// Avantages : l'app marche hors ligne, et une mise à jour du CDN ne peut plus la casser.
//
// Utilisation :  node scripts/fetch-emulatorjs.js              (version vendable : cœurs non commerciaux retirés)
//                node scripts/fetch-emulatorjs.js --keep-all   (usage personnel uniquement)
//
// Si le téléchargement automatique échoue : télécharge « 4.2.3.7z » depuis
// https://github.com/EmulatorJS/EmulatorJS/releases, décompresse-le avec 7-Zip, puis relance
// ce script avec :  node scripts/fetch-emulatorjs.js --from "C:\chemin\vers\le\dossier\décompressé"
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const cfg = fs.readFileSync(path.join(ROOT, 'www', 'js', 'config.js'), 'utf8');
const VERSION = (cfg.match(/emulatorjsVersion:\s*'([^']+)'/) || [])[1] || '4.2.3';
const DEST = path.join(ROOT, 'www', 'emulatorjs', 'data');
const KEEP_ALL = process.argv.includes('--keep-all');
const fromIdx = process.argv.indexOf('--from');
const FROM = fromIdx > 0 ? process.argv[fromIdx + 1] : null;

// Cœurs interdits dans un produit commercial (licences non commerciales, cf. docs.libretro.com/development/licenses).
const NON_COMMERCIAL = ['snes9x', 'genesis_plus_gx', 'picodrive', 'smsplus', 'mame', 'fbneo', 'fbalpha', 'opera', 'cap32'];
const ASSETS = [
  `https://github.com/EmulatorJS/EmulatorJS/releases/download/v${VERSION}/${VERSION}.7z`,
  `https://github.com/EmulatorJS/EmulatorJS/releases/download/${VERSION}/${VERSION}.7z`
];

function findData(dir, depth = 0) {
  if (fs.existsSync(path.join(dir, 'data', 'loader.js'))) return path.join(dir, 'data');
  if (depth > 3) return null;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { const r = findData(p, depth + 1); if (r) return r; }
  }
  return null;
}

function extract7z(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const [cmd, args] of [['tar', ['-xf', archive, '-C', dest]], ['7z', ['x', '-y', `-o${dest}`, archive]], ['7za', ['x', '-y', `-o${dest}`, archive]],
    ['C:\\Program Files\\7-Zip\\7z.exe', ['x', '-y', `-o${dest}`, archive]]]) {
    const r = spawnSync(cmd, args, { stdio: 'ignore' });
    if (r.status === 0 && findData(dest)) return true;
  }
  return false;
}

(async () => {
  let src = FROM ? findData(path.resolve(FROM)) : null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-ejs-'));
  if (!src) {
    for (const url of ASSETS) {
      process.stdout.write(`Téléchargement ${url}… `);
      const res = await fetch(url).catch(() => null);
      if (!res || !res.ok) { console.log('indisponible'); continue; }
      const file = path.join(tmp, 'ejs.7z');
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      console.log('OK');
      if (extract7z(file, path.join(tmp, 'x'))) { src = findData(path.join(tmp, 'x')); break; }
      console.log('  Décompression impossible (installe 7-Zip, ou utilise --from).');
    }
  }
  if (!src) { console.error(`✖ EmulatorJS ${VERSION} introuvable. Voir les instructions en tête de ce script.`); process.exit(1); }

  fs.rmSync(DEST, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(DEST), { recursive: true });
  fs.cpSync(src, DEST, { recursive: true });

  let removed = 0;
  const coresDir = path.join(DEST, 'cores');
  if (!KEEP_ALL && fs.existsSync(coresDir)) {
    const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { walk(p); continue; }
      if (NON_COMMERCIAL.some(n => f.toLowerCase().startsWith(n))) { fs.rmSync(p); removed++; } } };
    walk(coresDir);
  }
  fs.writeFileSync(path.join(path.dirname(DEST), 'VERSION.txt'), `EmulatorJS ${VERSION} (GPL-3.0) — https://github.com/EmulatorJS/EmulatorJS\n` +
    (KEEP_ALL ? 'Tous les cœurs conservés (usage personnel uniquement).\n' : `Cœurs non commerciaux retirés : ${NON_COMMERCIAL.join(', ')}\n`));
  fs.rmSync(tmp, { recursive: true, force: true });
  const size = (function du(d) { let t = 0; for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p); t += s.isDirectory() ? du(p) : s.size; } return t; })(DEST);
  console.log(`✔ EmulatorJS ${VERSION} installé dans www/emulatorjs/data (${(size / 1048576).toFixed(0)} Mo, ${removed} fichier(s) de cœurs non commerciaux retirés).`);
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
