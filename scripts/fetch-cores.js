// Télécharge les cœurs libretro intégrés à Kartouch Android (arm64-v8a) depuis le buildbot libretro,
// et les place dans android/app/src/main/jniLibs/arm64-v8a/ sous le nom lib<cœur>_libretro_android.so.
// Les cœurs sont ainsi DANS l'APK : Google Play interdit de télécharger du code natif après l'installation.
//
// Seuls des cœurs dont la licence autorise la vente sont listés (pas de Snes9x, Genesis Plus GX,
// PicoDrive, MAME 2003… ni DuckStation, sous licence CC BY-NC-ND).
//
// Utilisation :  node scripts/fetch-cores.js            (cœurs de base)
//                node scripts/fetch-cores.js --with-ps2 (ajoute ARMSX2 : PS2, expérimental, BIOS requis)
//                node scripts/fetch-cores.js --abi=x86_64 (cœurs pour le téléphone virtuel d'Android Studio sur PC :
//                                                          pleine vitesse au lieu de la « traduction » ARM, très lente)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ABI = (process.argv.find(a => a.startsWith('--abi=')) || '--abi=arm64-v8a').slice(6);
if (!['arm64-v8a', 'x86_64'].includes(ABI)) { console.error('✖ --abi doit valoir arm64-v8a ou x86_64'); process.exit(1); }
const JNI = path.join(ROOT, 'android', 'app', 'src', 'main', 'jniLibs', ABI);
const ASSETS = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'system');
const BUILDBOT = `https://buildbot.libretro.com/nightly/android/latest/${ABI}/`;

// [système, cœurs candidats par ordre de préférence, licence]
const CORES = [
  ['PSP', ['ppsspp'], 'GPL-2.0+'],
  ['PlayStation 1', ['pcsx_rearmed'], 'GPL-2.0'],
  ['Nintendo 64', ['mupen64plus_next_gles3'], 'GPL-2.0'],
  ['Nintendo DS', ['melonds'], 'GPL-3.0'],
  ['Dreamcast', ['flycast'], 'GPL-2.0'],
  ['Game Boy Advance', ['mgba'], 'MPL-2.0'],
  ['Game Boy / Color', ['gambatte'], 'GPL-2.0'],
  ['NES', ['fceumm', 'nestopia'], 'GPL-2.0'],
  ['Super Nintendo', ['bsnes', 'bsnes_hd_beta', 'mesen-s'], 'GPL-3.0'],
  // V93 — nouvelles consoles (licences libres, usage commercial autorisé)
  ['Mega Drive', ['clownmdemu'], 'AGPL-3.0'],
  ['Master System / Game Gear', ['gearsystem'], 'GPL-3.0'],
  ['PC Engine', ['mednafen_pce_fast', 'mednafen_pce'], 'GPL-2.0'],
  ['Atari 2600', ['stella2014', 'stella'], 'GPL-2.0'],
  ['Atari 7800', ['prosystem'], 'GPL-2.0'],
  ['Neo Geo Pocket', ['mednafen_ngp'], 'GPL-2.0'],
  ['WonderSwan', ['mednafen_wswan'], 'GPL-2.0'],
  ['Virtual Boy', ['mednafen_vb'], 'GPL-2.0'],
  ['Sega Saturn', ['yabause'], 'GPL-2.0'],
  ['DOS', ['dosbox_pure'], 'GPL-2.0'],
  ['Amiga', ['puae'], 'GPL-2.0'],
  ['Commodore 64', ['vice_x64sc', 'vice_x64'], 'GPL-2.0']
];
const FORCE = process.argv.includes('--force'); // --force : tout retélécharger
const OPTIONAL = {
  '--with-ps2': ['PlayStation 2 (expérimental)', ['armsx2'], 'GPL-3.0'],
  '--with-dolphin': ['GameCube / Wii (expérimental)', ['dolphin'], 'GPL-2.0+']
};
for (const flag of Object.keys(OPTIONAL)) if (process.argv.includes(flag)) CORES.push(OPTIONAL[flag]);

if (!fs.existsSync(path.join(ROOT, 'android'))) { console.error('✖ Dossier android/ absent : lance d’abord « npx cap add android ».'); process.exit(1); }
fs.mkdirSync(JNI, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cores-'));

function unzip(zip, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const [cmd, args] of [['tar', ['-xf', zip, '-C', dest]], ['unzip', ['-o', '-q', zip, '-d', dest]]]) {
    const r = spawnSync(cmd, args, { stdio: 'ignore' });
    if (r.status === 0) return true;
  }
  return false;
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) return false;
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return true;
}

(async () => {
  const notice = ['# Cœurs libretro inclus dans Kartouch Android', '', '| Système | Cœur | Licence |', '|---|---|---|'];
  let ok = 0;
  for (const [system, candidates, license] of CORES) {
    let got = null;
    for (const core of candidates) {
      // V93 — déjà présent : rien à retélécharger (seules les nouvelles consoles sont ajoutées).
      if (!FORCE && fs.existsSync(path.join(JNI, `lib${core}_libretro_android.so`))) { console.log(`• ${system} : ${core}… déjà présent`); got = core; break; }
      const zip = path.join(tmp, core + '.zip');
      process.stdout.write(`• ${system} : ${core}… `);
      if (!(await download(`${BUILDBOT}${core}_libretro_android.so.zip`, zip))) { console.log('indisponible'); continue; }
      const out = path.join(tmp, core);
      if (!unzip(zip, out)) { console.log('décompression impossible'); continue; }
      const so = fs.readdirSync(out).find(f => f.endsWith('.so'));
      if (!so) { console.log('aucun .so dans l’archive'); continue; }
      // Android n'extrait que les bibliothèques nommées lib*.so.
      fs.copyFileSync(path.join(out, so), path.join(JNI, `lib${core}_libretro_android.so`));
      console.log('OK');
      got = core;
      break;
    }
    if (got) { ok++; notice.push(`| ${system} | ${got} | ${license} |`); }
    else console.log(`  ⚠ Aucun cœur trouvé pour ${system}.`);
  }

  // Fichiers système de PPSSPP (polices, etc.), libres, nécessaires au cœur PSP.
  if (ABI === 'arm64-v8a') {
  process.stdout.write('• Fichiers système PPSSPP… ');
  const pz = path.join(tmp, 'PPSSPP.zip');
  if (await download('https://buildbot.libretro.com/assets/system/PPSSPP.zip', pz) && unzip(pz, ASSETS)) console.log('OK');
  else console.log('indisponible (les menus PSP pourront manquer de polices)');
  }

  notice.push('', 'Code source des cœurs : https://github.com/libretro', 'Lecteur : LibretroDroid (GPL-3.0), https://github.com/Swordfish90/LibretroDroid');
  if (ABI === 'arm64-v8a') fs.writeFileSync(path.join(ROOT, 'NOTICE-CORES.md'), notice.join('\n') + '\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${ok} cœur(s) installé(s) dans ${JNI}. Liste et licences : NOTICE-CORES.md`);
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
