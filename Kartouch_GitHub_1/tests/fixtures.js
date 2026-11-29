// Fabrique de petites images de test SYNTHÉTIQUES (aucun jeu réel) : juste les en-têtes
// qui permettent à JARVIS d'identifier la console.
const fs = require('fs');
const path = require('path');

function dirRecord(name, lba, size, flags = 0) {
  const n = Buffer.from(name, 'latin1');
  let len = 33 + n.length; if (len % 2) len++;
  const r = Buffer.alloc(len);
  r[0] = len; r.writeUInt32LE(lba, 2); r.writeUInt32BE(lba, 6); r.writeUInt32LE(size, 10); r.writeUInt32BE(size, 14);
  r[25] = flags; r[32] = n.length; n.copy(r, 33);
  return r;
}

// Image ISO-9660 minimale : PVD (secteur 16), répertoire racine (secteur 18), fichiers à partir du secteur 20.
function iso9660(sysId, files) {
  const names = Object.keys(files);
  const img = Buffer.alloc(2048 * (21 + names.length));
  const pvd = img.subarray(16 * 2048, 17 * 2048);
  pvd[0] = 1; pvd.write('CD001', 1, 'latin1'); pvd[6] = 1;
  pvd.write(sysId.padEnd(32, ' '), 8, 'latin1');
  dirRecord('\x00', 18, 2048, 2).copy(pvd, 156, 0, 34);
  const root = img.subarray(18 * 2048, 19 * 2048);
  let o = 0;
  for (const r of [dirRecord('\x00', 18, 2048, 2), dirRecord('\x01', 18, 2048, 2), ...names.map((n, i) => dirRecord(n + ';1', 20 + i, files[n].length))]) { r.copy(root, o); o += r.length; }
  names.forEach((n, i) => files[n].copy(img, (20 + i) * 2048));
  return img;
}

// Même image en secteurs bruts de 2352 octets (format .bin des CD), mode 2.
function toRaw2352(iso) {
  const out = Buffer.alloc((iso.length / 2048) * 2352);
  for (let i = 0; i < iso.length / 2048; i++) iso.copy(out, i * 2352 + 24, i * 2048, (i + 1) * 2048);
  return out;
}

function make(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const w = (name, buf) => fs.writeFileSync(path.join(dir, name), buf);
  w('Tekken6_PSP.iso', iso9660('PSP GAME', { 'UMD_DATA.BIN': Buffer.from('ULUS-10466|0001|G') }));
  w('ps2.iso', iso9660('PLAYSTATION', { 'SYSTEM.CNF': Buffer.from('BOOT2 = cdrom0:\\SLUS_212.31;1\r\nVER = 1.00\r\n') }));
  w('ps1.iso', iso9660('PLAYSTATION', { 'SYSTEM.CNF': Buffer.from('BOOT = cdrom:\\SCES_003.44;1\r\n') }));
  w('Crash (Track 1).bin', toRaw2352(iso9660('PLAYSTATION', { 'SYSTEM.CNF': Buffer.from('BOOT = cdrom:\\SCES_003.44;1\r\n') })));
  w('Crash.cue', Buffer.from('FILE "Crash (Track 1).bin" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n'));
  const gc = Buffer.alloc(0x10000); gc.write('GTKE51', 0); gc.writeUInt32BE(0xC2339F3D, 0x1C); w('gc.iso', gc);
  const wii = Buffer.alloc(0x10000); wii.write('RMGE01', 0); wii.writeUInt32BE(0x5D1C9EA3, 0x18); w('wii.iso', wii);
  const x360 = Buffer.alloc(0x30000); x360.write('MICROSOFT*XBOX*MEDIA', 0x10000, 'latin1'); x360.writeUInt32LE(0x30, 0x10014); x360.writeUInt32LE(2048, 0x10018);
  x360.write('default.xex', 0x30 * 2048 + 14, 'latin1'); w('Halo3.iso', x360);
  const xbox = Buffer.from(x360); xbox.write('default.xbe', 0x30 * 2048 + 14, 'latin1'); w('HaloCE.iso', xbox);
  const pbp = Buffer.alloc(0x200); pbp.write('\x00PBP', 0, 'latin1'); pbp.writeUInt32LE(0x100, 0x24); pbp.write('PSISOIMG0000', 0x100, 'latin1'); w('FF7.pbp', pbp);
  const chd = Buffer.alloc(226); chd.write('MComprHD', 0, 'latin1'); chd.writeUInt32BE(5, 12); chd.writeBigUInt64BE(200n, 48);
  chd.write('CHGD', 200, 'latin1'); chd.writeUInt32BE(10, 204); chd.writeBigUInt64BE(0n, 208); w('SoulCalibur.chd', chd);
  w('junk.iso', Buffer.alloc(100000));
  w('homebrew.gba', Buffer.alloc(4096));
  w('Zelda.3ds', Buffer.alloc(1024));
  return dir;
}

module.exports = { make };
if (require.main === module) console.log(make(process.argv[2] || path.join(__dirname, 'out', 'roms')));
