// Télécharge le texte officiel de la GNU GPL v3 dans le fichier LICENSE (obligatoire avant publication).
const fs = require('fs');
const path = require('path');
(async () => {
  const res = await fetch('https://www.gnu.org/licenses/gpl-3.0.txt');
  if (!res.ok) throw new Error('téléchargement impossible (' + res.status + ')');
  const text = await res.text();
  if (!text.includes('GNU GENERAL PUBLIC LICENSE') || !text.includes('Version 3')) throw new Error('contenu inattendu');
  fs.writeFileSync(path.resolve(__dirname, '..', 'LICENSE'), text);
  console.log('✔ LICENSE écrit (GNU GPL v3).');
})().catch(e => { console.error('✖ ' + e.message + ' — copie le texte depuis https://www.gnu.org/licenses/gpl-3.0.txt dans LICENSE.'); process.exit(1); });
