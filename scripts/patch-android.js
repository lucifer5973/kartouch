// Intègre les plugins Kartouch au projet Android généré par Capacitor.
// À lancer après « npx cap add android » (setup-android.ps1 le fait automatiquement).
// Idempotent : on peut le relancer sans risque.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ANDROID = path.join(ROOT, 'android');
// Paquet Java = appId de capacitor.config.json (suit un éventuel renommage via set-app-name.js).
const APP_ID = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8')).appId;
const PKG_DIR = path.join(ANDROID, 'app', 'src', 'main', 'java', ...APP_ID.split('.'));
const MANIFEST = path.join(ANDROID, 'app', 'src', 'main', 'AndroidManifest.xml');
const GRADLE = path.join(ANDROID, 'app', 'build.gradle');
const BILLING = 'com.android.billingclient:billing:9.1.0';
const LIBRETRODROID = 'com.github.Swordfish90:LibretroDroid:0.13.2'; // JitPack : nom exact du dépôt GitHub
const ROOT_GRADLE = path.join(ANDROID, 'build.gradle');

// Émulateurs dont Kartouch doit pouvoir détecter la présence (visibilité des paquets, Android 11+).
// Pas de QUERY_ALL_PACKAGES : Google Play le refuse pour ce type d'app.
const PACKAGES = [
  'org.ppsspp.ppsspp', 'org.ppsspp.ppssppgold', 'xyz.aethersx2.android', 'com.github.stenzek.duckstation',
  'org.dolphinemu.dolphinemu', 'io.github.lime3ds.android'
];

function fail(msg) { console.error('✖ ' + msg); process.exit(1); }
if (!fs.existsSync(ANDROID)) fail('Dossier android/ absent : lance d’abord « npx cap add android ».');

// 1. Plugins Java
fs.mkdirSync(PKG_DIR, { recursive: true });
for (const f of ['JarvisBillingPlugin.java', 'JarvisLauncherPlugin.java', 'JarvisPlayerActivity.java', 'KartouchUnzip.java']) {
  const src = fs.readFileSync(path.join(ROOT, 'android-plugin', f), 'utf8').replace(/^package [\w.]+;/m, `package ${APP_ID};`);
  fs.writeFileSync(path.join(PKG_DIR, f), src);
  console.log('✔ ' + f + ' copié');
}

// 2. MainActivity : enregistrement des plugins locaux
fs.writeFileSync(path.join(PKG_DIR, 'MainActivity.java'),
`package ${APP_ID};

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(JarvisBillingPlugin.class);
        registerPlugin(JarvisLauncherPlugin.class);
        super.onCreate(savedInstanceState);
        // V146 — touche Retour (téléphone, tablette, télécommande Android TV) : Kartouch la gère d'abord
        // (fermer une fenêtre, ouvrir le menu pause en jeu…). Sinon l'appli passe en arrière-plan.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) { moveTaskToBack(true); return; }
                getBridge().getWebView().evaluateJavascript(
                    "(window.KARTOUCH_BACK && window.KARTOUCH_BACK()) ? '1' : '0'",
                    v -> { if (v == null || !v.contains("1")) moveTaskToBack(true); });
            }
        });
    }
}
`);
console.log('✔ MainActivity.java : plugins enregistrés');

// 3. Manifest : <queries>
let manifest = fs.readFileSync(MANIFEST, 'utf8');
manifest = manifest.replace(/\s*<!-- Kartouch queries -->[\s\S]*?<!-- \/Kartouch queries -->/, '');
const queries = `
    <!-- Kartouch queries -->
    <queries>
${PACKAGES.map(p => `        <package android:name="${p}" />`).join('\n')}
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="*/*" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="content" />
        </intent>
    </queries>
    <!-- /Kartouch queries -->`;
if (!/<application[\s>]/.test(manifest)) fail('AndroidManifest.xml inattendu (balise <application> introuvable).');
manifest = manifest.replace(/(\s*<application[\s>])/, queries + '$1');
// V105 — appels vocaux entre amis : micro (Capacitor demande l'autorisation au joueur au premier appel).
manifest = manifest.replace(/\s*<!-- Kartouch voice -->[\s\S]*?<!-- \/Kartouch voice -->/, '');
const voicePerms = `
    <!-- Kartouch voice -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <!-- V147 : lire les jeux d'une clé USB sur les télés (Fire TV, Android TV) — inutile à partir d'Android 13 -->
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <!-- /Kartouch voice -->`;
manifest = manifest.replace(/(\s*<application[\s>])/, voicePerms + '$1');
// Activité du lecteur intégré (plein écran, paysage)
manifest = manifest.replace(/\s*<!-- Kartouch player -->[\s\S]*?<!-- \/Kartouch player -->/, '');
const player = `
        <!-- Kartouch player -->
        <activity android:name=".JarvisPlayerActivity" android:exported="false"
            android:screenOrientation="sensorLandscape"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|keyboard|navigation|uiMode"
            android:theme="@style/AppTheme.NoActionBar" />
        <!-- /Kartouch player -->`;
manifest = manifest.replace(/(\s*<\/application>)/, player + '$1');
fs.writeFileSync(MANIFEST, manifest);
// V129 — retour de la connexion Google/Facebook : com.kartouch.arcade://auth rouvre Kartouch.
manifest = manifest.replace(/\s*<!-- Kartouch auth -->[\s\S]*?<!-- \/Kartouch auth -->/, '');
const authFilter = `
            <!-- Kartouch auth -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="com.kartouch.arcade" android:host="auth" />
                <data android:scheme="com.kartouch.arcade" android:host="ami" />
            </intent-filter>
            <!-- /Kartouch auth -->`;
{
  const m = manifest.match(/<activity\b[^>]*android:name="(?:\.|[\w.]*\.)MainActivity"[^>]*?(?:\/>|>[\s\S]*?<\/activity>)/);
  if (!m) fail('AndroidManifest.xml : activité MainActivity introuvable (retour de connexion Google/Facebook).');
  let act = m[0];
  if (/\/>$/.test(act)) act = act.replace(/\s*\/>$/, '>' + authFilter + '\n        </activity>');
  else if (/<\/intent-filter>/.test(act)) act = act.replace(/(<\/intent-filter>)(?![\s\S]*<\/intent-filter>)/, '$1' + authFilter);
  else act = act.replace(/(\s*<\/activity>)$/, authFilter + '$1');
  if (!/android:launchMode=/.test(act)) act = act.replace(/<activity/, '<activity android:launchMode="singleTask"');
  manifest = manifest.replace(m[0], act);
  fs.writeFileSync(MANIFEST, manifest);
}
console.log('✔ AndroidManifest.xml : <queries> ajouté');
// V146 — Android TV : visible dans le lanceur de la télé (bannière), écran tactile non obligatoire.
manifest = fs.readFileSync(MANIFEST, 'utf8');
manifest = manifest.replace(/\s*<!-- Kartouch tv -->[\s\S]*?<!-- \/Kartouch tv -->/, '');
manifest = manifest.replace(/(\s*<application[\s>])/, `
    <!-- Kartouch tv -->
    <uses-feature android:name="android.software.leanback" android:required="false" />
    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.hardware.gamepad" android:required="false" />
    <!-- /Kartouch tv -->$1`);
if (!/android:banner=/.test(manifest)) manifest = manifest.replace(/<application\b/, '<application android:banner="@drawable/kt_tv_banner"');
if (!/android\.intent\.category\.LEANBACK_LAUNCHER/.test(manifest)) {
  manifest = manifest.replace(/(<category android:name="android\.intent\.category\.LAUNCHER"\s*\/>)/, '$1\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />');
}
if (!/LEANBACK_LAUNCHER/.test(manifest)) fail('AndroidManifest.xml : lanceur principal introuvable (Android TV).');
fs.writeFileSync(MANIFEST, manifest);
{
  const dir = path.join(ANDROID, 'app', 'src', 'main', 'res', 'drawable-xhdpi');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'assets', 'brand', 'tv-banner-320x180.png'), path.join(dir, 'kt_tv_banner.png'));
}
console.log('✔ Android TV : bannière, lanceur TV, écran tactile facultatif');


// 4. Dépendance Google Play Billing
let gradle = fs.readFileSync(GRADLE, 'utf8');
if (!gradle.includes('com.android.billingclient:billing')) {
  gradle = gradle.replace(/dependencies\s*\{/, m => `${m}\n    implementation "${BILLING}"`);
  fs.writeFileSync(GRADLE, gradle);
  console.log('✔ build.gradle : ' + BILLING + ' ajouté');
} else {
  console.log('• build.gradle : Billing déjà présent');
}
gradle = fs.readFileSync(GRADLE, 'utf8');
gradle = gradle.replace(/\n\s*implementation "com\.github\.swordfish90:libretrodroid:[^"]*"/, ""); // ancienne écriture (minuscules)
if (!gradle.includes(LIBRETRODROID)) {
  gradle = gradle.replace(/dependencies\s*\{/, m => `${m}\n    implementation "${LIBRETRODROID}"`);
  console.log('✔ build.gradle : ' + LIBRETRODROID + ' ajouté');
}
// Les cœurs doivent être extraits sur le disque pour être chargés par chemin.
if (!gradle.includes('useLegacyPackaging')) {
  gradle = gradle.replace(/android\s*\{/, m => `${m}\n    packagingOptions { jniLibs { useLegacyPackaging true } }`);
  console.log('✔ build.gradle : extraction des bibliothèques natives activée');
}
fs.writeFileSync(GRADLE, gradle);

// Dépôt JitPack (LibretroDroid y est publié). Selon la version de Capacitor, les dépôts sont déclarés dans
// build.gradle (allprojects) ou dans settings.gradle (dependencyResolutionManagement) : on gère les deux.
const SETTINGS = path.join(ANDROID, 'settings.gradle');
if (fs.existsSync(SETTINGS)) {
  let st = fs.readFileSync(SETTINGS, 'utf8');
  if (!st.includes('jitpack.io') && /dependencyResolutionManagement\s*\{[\s\S]*?repositories\s*\{/.test(st)) {
    st = st.replace(/(dependencyResolutionManagement\s*\{[\s\S]*?repositories\s*\{)/, `$1\n        maven { url 'https://jitpack.io' }`);
    fs.writeFileSync(SETTINGS, st);
    console.log('✔ settings.gradle : dépôt JitPack ajouté');
  }
}
// Dépôt JitPack (LibretroDroid y est publié)
if (fs.existsSync(ROOT_GRADLE)) {
  let rg = fs.readFileSync(ROOT_GRADLE, 'utf8');
  if (!rg.includes('jitpack.io')) {
    rg = rg.replace(/allprojects\s*\{\s*repositories\s*\{/, m => `${m}\n        maven { url 'https://jitpack.io' }`);
    fs.writeFileSync(ROOT_GRADLE, rg);
    console.log(rg.includes('jitpack.io') ? '✔ build.gradle (racine) : dépôt JitPack ajouté' : '⚠ Ajoute « maven { url \'https://jitpack.io\' } » aux dépôts du projet.');
  }
}
// V77 — icône Kartouch (toutes densités + icône adaptative) et écran de démarrage, depuis assets/android/res
// (fabriqués par scripts/make-brand.js). Remplace les images par défaut de Capacitor.
const BRAND_RES = path.join(ROOT, 'assets', 'android', 'res');
const APP_RES = path.join(ANDROID, 'app', 'src', 'main', 'res');
if (fs.existsSync(BRAND_RES) && fs.existsSync(path.join(ANDROID, 'app'))) {
  let n = 0;
  const copy = (src, dst) => {
    for (const f of fs.readdirSync(src)) {
      const a = path.join(src, f), b = path.join(dst, f);
      if (fs.statSync(a).isDirectory()) { fs.mkdirSync(b, { recursive: true }); copy(a, b); }
      else { fs.copyFileSync(a, b); n++; }
    }
  };
  copy(BRAND_RES, APP_RES);
  const any = path.join(APP_RES, 'mipmap-anydpi-v26');
  fs.mkdirSync(any, { recursive: true });
  const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
  for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(path.join(any, f), adaptive);
  console.log(`✔ Icône et écran de démarrage Kartouch installés (${n} images)`);
}
console.log('\nTerminé. Lance « node scripts/fetch-cores.js », puis « npx cap sync android », puis ouvre le projet dans Android Studio.');
