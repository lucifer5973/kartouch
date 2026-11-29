// Renomme l'app partout (nom affiché + identifiant Android) le jour où tu as choisi ton nom.
// Utilisation :  node scripts/set-app-name.js "Mon Arcade" com.monstudio.monarcade
// Ne touche qu'aux textes visibles : les identifiants internes du code (window.JARVIS…) ne changent pas.
const fs = require('fs');
const path = require('path');
const [name, appId] = process.argv.slice(2);
if (!name || !appId || !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(appId)) {
  console.error('Utilisation : node scripts/set-app-name.js "Nom affiché" com.exemple.app'); process.exit(1);
}
const ROOT = path.resolve(__dirname, '..');
const OLD = 'J.A.R.V.I.S.';
const files = [path.join(ROOT, 'www', 'index.html'), ...fs.readdirSync(path.join(ROOT, 'www', 'js')).map(f => path.join(ROOT, 'www', 'js', f))];
let count = 0;
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const n = s.split(OLD).length - 1;
  if (n) { fs.writeFileSync(f, s.split(OLD).join(name)); count += n; }
}
const cfgPath = path.join(ROOT, 'www', 'js', 'config.js');
fs.writeFileSync(cfgPath, fs.readFileSync(cfgPath, 'utf8').replace(/appName: '[^']*'/, `appName: '${name.replace(/'/g, "\\'")}'`));
const capPath = path.join(ROOT, 'capacitor.config.json');
const cap = JSON.parse(fs.readFileSync(capPath, 'utf8'));
cap.appName = name; cap.appId = appId;
fs.writeFileSync(capPath, JSON.stringify(cap, null, 2) + '\n');
// Le serveur cloud et la vérification des achats doivent connaître le nouvel identifiant (API Google Play).
const composePath = path.join(ROOT, 'cloud', 'docker-compose.yml');
if (fs.existsSync(composePath)) fs.writeFileSync(composePath, fs.readFileSync(composePath, 'utf8').replace(/PACKAGE_NAME: [\w.]+/g, 'PACKAGE_NAME: ' + appId));
console.log(`✔ ${count} mention(s) de « ${OLD} » remplacée(s) par « ${name} », appId = ${appId}.`);
console.log('Si le dossier android/ existe déjà, supprime-le puis relance scripts/setup-android.ps1 (l’identifiant Android change).');
