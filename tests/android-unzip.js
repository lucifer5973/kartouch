'use strict';
// V80 — décompression des jeux .zip sur Android : compile et teste KartouchUnzip.java avec javac (si présent).
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
module.exports = async (ok, skip) => {
  try { execFileSync('javac', ['-version'], { stdio: 'ignore' }); }
  catch (e) { return skip ? skip('décompression Android (Java)', 'javac absent') : undefined; }
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'retrova-unzip-'));
  try {
    execFileSync('javac', ['-encoding', 'UTF-8', '-d', T, path.join(ROOT, 'android-plugin', 'KartouchUnzip.java'), path.join(__dirname, 'java', 'UnzipTest.java')], { stdio: 'pipe' });
    let out = '', code = 0;
    try { out = execFileSync('java', ['-cp', T, 'com.jarvis.retroarcade.UnzipTest'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch (e) { out = e.stdout || ''; code = e.status; }
    ok(code === 0 && (out.match(/^OK /gm) || []).length === 5, 'Android : jeux .zip décompressés sur le téléphone (protégé contre les archives piégées)', out.trim());
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (n, w) => console.log('  - ' + n + ' ignoré : ' + w)).then(() => process.exit(f ? 1 : 0));
}
