// Tests V77 : préparation du projet Android (scripts/patch-android.js) sur un faux projet Capacitor.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

module.exports = async function androidPatchTests(ok) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'retrova-android-'));
  try {
    for (const d of ['scripts', 'android-plugin', 'assets']) fs.cpSync(path.join(ROOT, d), path.join(T, d), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'capacitor.config.json'), path.join(T, 'capacitor.config.json'));
    const A = path.join(T, 'android'), main = path.join(A, 'app', 'src', 'main');
    fs.mkdirSync(path.join(main, 'res', 'values'), { recursive: true });
    fs.writeFileSync(path.join(main, 'AndroidManifest.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application android:label="x">\n        <activity android:name=".MainActivity" android:exported="true">\n            <intent-filter>\n                <action android:name="android.intent.action.MAIN" />\n                <category android:name="android.intent.category.LAUNCHER" />\n            </intent-filter>\n        </activity>\n    </application>\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n');
    fs.writeFileSync(path.join(main, 'res', 'values', 'ic_launcher_background.xml'), '<resources><color name="ic_launcher_background">#FFFFFF</color></resources>');
    fs.writeFileSync(path.join(A, 'app', 'build.gradle'), 'apply plugin: "com.android.application"\nandroid {\n    namespace "com.kartouch.arcade"\n}\ndependencies {\n    implementation fileTree(dir: "libs")\n}\n');
    fs.writeFileSync(path.join(A, 'build.gradle'), 'buildscript {\n}\nallprojects {\n    repositories {\n        google()\n        mavenCentral()\n    }\n}\n');
    const run = () => execFileSync(process.execPath, [path.join(T, 'scripts', 'patch-android.js')], { cwd: T, encoding: 'utf8' });
    run(); const second = run();
    const appId = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8')).appId;
    const pkg = path.join(main, 'java', ...appId.split('.'));
    const gradle = fs.readFileSync(path.join(A, 'app', 'build.gradle'), 'utf8');
    ok(appId === 'com.kartouch.arcade' && fs.existsSync(path.join(pkg, 'MainActivity.java')) && /^package com\.kartouch\.arcade;/m.test(fs.readFileSync(path.join(pkg, 'JarvisPlayerActivity.java'), 'utf8')),
      'Android : identifiant com.kartouch.arcade, plugins copiés dans le bon paquet');
    const man = fs.readFileSync(path.join(main, 'AndroidManifest.xml'), 'utf8');
    { // V129 — retour de la connexion Google/Facebook
      const act = (man.match(/<activity\b[^>]*\.MainActivity"[\s\S]*?<\/activity>/) || [''])[0];
      ok((man.match(/<!-- Kartouch auth -->/g) || []).length === 1 && /android:scheme="com\.kartouch\.arcade"/.test(act) && /android:host="auth"/.test(act) && /BROWSABLE/.test(act) && /launchMode="singleTask"/.test(act),
        'Android : lien de retour com.kartouch.arcade://auth sur l’activité principale, ajouté une seule fois (V129)', act.slice(0, 400));
    }
    ok((gradle.match(/LibretroDroid/g) || []).length === 1 && (gradle.match(/billingclient/g) || []).length === 1 && (fs.readFileSync(path.join(A, 'build.gradle'), 'utf8').match(/jitpack\.io/g) || []).length === 1 && (man.match(/<queries>/g) || []).length === 1,
      'Android : dépendances et dépôt JitPack ajoutés une seule fois (script relançable)', JSON.stringify({ lib: (gradle.match(/LibretroDroid/g) || []).length, bill: (gradle.match(/billing/g) || []).length, q: (man.match(/<queries>/g) || []).length, gradle }));
    { // V146 — Android TV + touche Retour gérée par Kartouch
      const ma = fs.readFileSync(path.join(pkg, 'MainActivity.java'), 'utf8');
      ok((man.match(/LEANBACK_LAUNCHER/g) || []).length === 1 && (man.match(/android\.software\.leanback" android:required="false"/g) || []).length === 1
        && /android\.hardware\.touchscreen" android:required="false"/.test(man) && (man.match(/android:banner="@drawable\/kt_tv_banner"/g) || []).length === 1
        && fs.readFileSync(path.join(main, 'res', 'drawable-xhdpi', 'kt_tv_banner.png')).readUInt32BE(16) === 320,
        'Android TV : lanceur TV, bannière 320×180, écran tactile facultatif, ajoutés une seule fois (V146)', man.slice(0, 900));
      const L2 = fs.readFileSync(path.join(ROOT, 'android-plugin', 'JarvisLauncherPlugin.java'), 'utf8');
      ok((man.match(/READ_EXTERNAL_STORAGE" android:maxSdkVersion="32"/g) || []).length === 1 && /alias = "storage"/.test(L2) && /public void usbVolumes\(PluginCall/.test(L2) && /public void scanPath\(PluginCall/.test(L2)
        && /frameworkpackagestubs/.test(L2) && /catch \(ActivityNotFoundException e\) \{ call\.resolve\(new JSObject\(\)\.put\("unsupported", true\)\)/.test(L2) && /"USB_EXTERNAL"/.test(L2),
        'Android : jeux sur clé USB lus directement sur les télés sans sélecteur de dossier (Fire TV), autorisation jusqu’à Android 12 (V147)');
      ok(/OnBackPressedCallback/.test(ma) && /KARTOUCH_BACK/.test(ma) && /moveTaskToBack\(true\)/.test(ma), 'Android : touche Retour (télécommande, téléphone) gérée par Kartouch avant de quitter (V146)');
    }
    ok((man.match(/android\.permission\.RECORD_AUDIO/g) || []).length === 1, 'Android : permission micro pour les appels vocaux, ajoutée une seule fois (V105)');
    const res = path.join(main, 'res');
    const sizes = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].every(d => ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'].every(f => fs.existsSync(path.join(res, 'mipmap-' + d, f))));
    const png = fs.readFileSync(path.join(res, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'));
    ok(sizes && png.readUInt32BE(16) === 432 && /#0B1222/.test(fs.readFileSync(path.join(res, 'values', 'ic_launcher_background.xml'), 'utf8')) && /adaptive-icon/.test(fs.readFileSync(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), 'utf8')),
      'Android : icône Kartouch dans toutes les tailles + icône adaptative (fond bleu nuit)');
    ok(fs.readFileSync(path.join(res, 'drawable-port-xxxhdpi', 'splash.png')).readUInt32BE(16) === 1280 && fs.existsSync(path.join(res, 'drawable', 'splash.png')), 'Android : écran de démarrage Kartouch (portrait et paysage)');
    // Corrections validées sur un vrai PC (LibretroDroid 0.13.2 / Billing 9.1.0, compilées avec succès).
    const player = fs.readFileSync(path.join(ROOT, 'android-plugin', 'JarvisPlayerActivity.java'), 'utf8');
    const bill = fs.readFileSync(path.join(ROOT, 'android-plugin', 'JarvisBillingPlugin.java'), 'utf8');
    ok(!/serialize(State|SRAM)\(\)|unserializeState\(b\)/.test(player) && (player.match(/serializeState\(true\)/g) || []).length === 3 && /serializeSRAM\(true\)/.test(player) && (player.match(/unserializeState\(b, true\)/g) || []).length === 2,
      'Android : lecteur compatible avec LibretroDroid 0.13.2 (sauvegardes)');
    ok(/REWIND_CORES[\s\S]*"mgba"/.test(player) && /unserializeState\(st, true\)/.test(player) && /KEYCODE_BUTTON_L2/.test(player) && /KEYCODE_BUTTON_R2/.test(player)
      && /rewindBuf\.size\(\) > 10/.test(player) && /ticker\.removeCallbacksAndMessages\(null\)/.test(player) && /Rembobiner 5 s/.test(player),
      'Android : rembobinage (10 s gardées, L2) et avance rapide (R2) sur les consoles légères (V111)');
    ok(/implements PurchasesUpdatedListener/.test(bill) && /new BillingClientStateListener\(\)/.test(bill) && !/BillingClient\.(PurchasesUpdatedListener|BillingClientStateListener)/.test(bill),
      'Android : achats compatibles avec Google Play Billing 9.1.0');
    const ps = fs.readFileSync(path.join(ROOT, 'scripts', 'build-android.ps1'), 'utf8');
    { const hs = player.slice(player.indexOf('private void hideSystemBars()'));
      ok(/getDecorView\(\)[\s\S]*getInsetsController/.test(hs.slice(0, 900)) && /catch \(Throwable/.test(hs.slice(0, 1200)) && /onWindowFocusChanged/.test(player),
        'Android : le lecteur ne plante plus au démarrage en cachant les barres système (V86, bug vu sur téléphone)'); }
    { const ds = player.slice(player.indexOf('if (ds) {'), player.indexOf('return pad;', player.indexOf('if (ds) {')));
      ok(/buildTouchPad\(isDsCore\(core\)\)/.test(player) && /Gravity\.TOP \| Gravity\.START/.test(ds) && /Gravity\.TOP \| Gravity\.END/.test(ds) && !/BOTTOM/.test(ds),
        'Android DS : aucune touche ne recouvre l’écran tactile du bas (SELECT/START en haut) (V87)'); }
    { const L = fs.readFileSync(path.join(ROOT, 'android-plugin', 'JarvisLauncherPlugin.java'), 'utf8');
      ok(/applyImmersive\(\);\s*\n\s*}/.test(L) && /handleOnResume\(\)[\s\S]{0,120}applyImmersive\(\)/.test(L) && /public void setImmersive\(PluginCall/.test(L) && /getBoolean\("immersive", true\)/.test(L) && /catch \(Throwable/.test(L.slice(L.indexOf('static void setImmersive'))),
        'Android : interface en plein écran sur téléphone et tablette, réappliqué au retour du jeu, réglable (V88)'); }
    { const i1 = player.indexOf('applyCoreVariables(data, core);'), i2 = player.indexOf('new GLRetroView(this, data)');
      ok(i1 > 0 && i1 < i2 && /\{ "melonds_touch_mode", "Touch" \}/.test(player) && /setVariables/.test(player),
        'Android DS : melonDS en mode tactile « Touch » (le doigt pilote le stylet), réglé avant le démarrage (V89)'); }
    { const ps1 = fs.readFileSync(path.join(ROOT, 'scripts', 'build-android.ps1'), 'utf8'), fc0 = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-cores.js'), 'utf8');
      ok(!/Coeurs deja presents \(supprime/.test(ps1) && /fetch-cores\.js'\)/.test(ps1) && /déjà présent/.test(fc0) && /'clownmdemu'/.test(fc0) && /'dosbox_pure'/.test(fc0),
        'Android : chaque fabrication ajoute les émulateurs manquants (nouvelles consoles) sans retélécharger les autres (V93)'); }
    { // V94 — EmulatorJS allégé dans l'APK : secours hors ligne uniquement pour les consoles sans émulateur intégré
      const T2 = fs.mkdtempSync(path.join(require('os').tmpdir(), 'retrova-ejs-'));
      const data = path.join(T2, 'public', 'emulatorjs', 'data'), cores = path.join(data, 'cores'), jni = path.join(T2, 'jni');
      fs.mkdirSync(path.join(cores, 'reports'), { recursive: true }); fs.mkdirSync(jni, { recursive: true });
      fs.writeFileSync(path.join(data, 'loader.js'), '//');
      for (const c of ['mgba', 'puae', 'mednafen_pce']) for (const v of ['-wasm.data', '-legacy-wasm.data', '-thread-wasm.data', '-thread-legacy-wasm.data']) fs.writeFileSync(path.join(cores, c + v), Buffer.alloc(1000));
      for (const c of ['mgba', 'puae', 'mednafen_pce']) fs.writeFileSync(path.join(cores, 'reports', c + '.json'), '{}');
      fs.writeFileSync(path.join(jni, 'libmgba_libretro_android.so'), 'x'); fs.writeFileSync(path.join(jni, 'libmednafen_pce_fast_libretro_android.so'), 'x');
      process.env.KARTOUCH_ANDROID_ASSETS = path.join(T2, 'public'); process.env.KARTOUCH_JNI = jni;
      delete require.cache[require.resolve('../scripts/prune-android-ejs.js')];
      const log = console.log; console.log = () => {};
      let r; try { r = require('../scripts/prune-android-ejs.js').main(); } finally { console.log = log; delete process.env.KARTOUCH_ANDROID_ASSETS; delete process.env.KARTOUCH_JNI; }
      const left = fs.readdirSync(cores).filter(f => f.endsWith('.data')).sort();
      ok(JSON.stringify(left) === '["puae-wasm.data"]' && fs.existsSync(path.join(data, 'loader.js')) && fs.existsSync(path.join(cores, 'reports', 'puae.json')) && !fs.existsSync(path.join(cores, 'reports', 'mgba.json')),
        'Android : EmulatorJS allégé dans l’APK (seulement les secours utiles, sans variantes inutiles) (V94)', JSON.stringify(left));
      fs.rmSync(T2, { recursive: true, force: true });
      const ps = fs.readFileSync(path.join(ROOT, 'scripts', 'build-android.ps1'), 'utf8');
      ok(/fetch-emulatorjs\.js/.test(ps) && ps.indexOf('prune-android-ejs.js') > ps.indexOf("'cap', 'sync'"), 'Android : la fabrication inclut EmulatorJS puis l’allège après la copie de l’interface (V94)');
    }
    const bat = fs.readFileSync(path.join(ROOT, 'build-android-pc-test.bat'), 'utf8');
    const fc = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-cores.js'), 'utf8');
    ok(/^\uFEFF?#[^\n]*\n(#[^\n]*\n)*param\(\[switch\]\$PcTest\)/.test(ps) && /-PcTest/.test(bat) && /\r\n/.test(bat) && /--abi=x86_64/.test(ps) && /'x86_64'/.test(fc) && /Kartouch-Android-PC-test\.apk/.test(ps) && /Remove-Item \$jniPc/.test(ps),
      'Android : version de test fluide pour le téléphone virtuel du PC (émulateurs x86_64), retirés de la version téléphone (V85)');
    ok(/Eclipse Adoptium\\jdk-2\*/.test(ps) && /\$m -eq 21/.test(ps), 'Android : la fabrication trouve Java 21 (Android Studio ou Temurin) et ignore un Java trop vieux');
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok).then(() => process.exit(f ? 1 : 0));
}
