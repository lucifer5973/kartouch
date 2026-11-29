// Tests V72 : une seule manette pour tous les émulateurs (pad-config.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Pads, iniGet, EXTENSION_TOGGLE, SIDEWAYS_PROFILE } = require('../pad-config');

module.exports = async function padTests(ok) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-pads-'));
  const app = path.join(T, 'JARVIS'), home = path.join(T, 'home');
  const exe = { pcsx2: path.join(app, 'engines', 'pcsx2', 'pcsx2-qt.exe'), dolphin: path.join(app, 'engines', 'dolphin', 'Dolphin-x64', 'Dolphin.exe'),
    duckstation: path.join(home, 'Programmes', 'DuckStation', 'duckstation-qt-x64-ReleaseLTCG.exe') };
  for (const f of Object.values(exe)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'exe'); }
  const pcsx2Ini = path.join(path.dirname(exe.pcsx2), 'inis', 'PCSX2.ini');
  const cfg = path.join(path.dirname(exe.dolphin), 'User', 'Config');
  const duckIni = path.join(home, 'Documents', 'DuckStation', 'settings.ini');
  fs.mkdirSync(path.dirname(pcsx2Ini), { recursive: true }); fs.mkdirSync(cfg, { recursive: true });
  fs.writeFileSync(pcsx2Ini, '[UI]\r\nSetupWizardIncomplete = false\r\n\r\n[Filenames]\r\nBIOS = scph39001.bin\r\n\r\n[Pad1]\r\nType = DualShock2\r\nCross = Keyboard/X\r\n');
  fs.writeFileSync(path.join(cfg, 'Dolphin.ini'), '[General]\nISOPath0 = E:\\Jeux\n[Core]\nCPUThread = True\n');
  const mk = () => new Pads({ appRoot: app, findExe: e => exe[e] || null, inJarvis: f => f.startsWith(path.join(app, 'engines')), env: { home, localAppData: '', appData: '' } });
  try {
    // DuckStation : le joueur avait déjà branché sa manette lui-même avant la V72 → gardée.
    fs.mkdirSync(path.dirname(duckIni), { recursive: true }); fs.writeFileSync(duckIni, '[Pad1]\nType = AnalogController\nCross = SDL-0/FaceEast\n');
    ok(mk().beforeLaunch('duckstation') === 'kept' && iniGet(duckIni, 'Pad1', 'Cross') === 'SDL-0/FaceEast', 'manette : une manette déjà réglée par le joueur avant JARVIS est gardée');
    fs.rmSync(path.join(app, 'jarvis-pads.json'), { force: true });
    let p = mk();
    let st = p.status();
    ok(st.engines.pcsx2.state === 'pending' && st.engines.dolphin.state === 'pending' && st.engines.ppsspp.state === 'automatic' && st.engines.cemu.state === 'manual' && !st.engines.cemu.installed,
      'manette : chaque émulateur a son état (à régler, automatique, à régler soi-même)', JSON.stringify(st.engines.pcsx2));
    ok(p.beforeLaunch('pcsx2') === 'set' && iniGet(pcsx2Ini, 'Pad1', 'Cross') === 'SDL-0/FaceSouth' && iniGet(pcsx2Ini, 'Pad1', 'LUp') === 'SDL-0/-LeftY' && iniGet(pcsx2Ini, 'Filenames', 'BIOS') === 'scph39001.bin' && iniGet(pcsx2Ini, 'InputSources', 'SDL') === 'true',
      'manette : PS2 (PCSX2) réglée toute seule au premier lancement, BIOS et autres réglages gardés');
    st = p.setAll(2);
    ok(iniGet(pcsx2Ini, 'Pad2', 'Type') === 'DualShock2' && iniGet(pcsx2Ini, 'Pad2', 'Cross') === 'SDL-1/FaceSouth' && iniGet(duckIni, 'Pad2', 'Cross') === 'SDL-1/FaceSouth' && iniGet(duckIni, 'Pad1', 'Type') === 'AnalogController',
      'manette : 2 joueurs → manettes 1 et 2 en PS1 (DuckStation installé hors JARVIS, réglages dans Documents) et PS2');
    ok(iniGet(path.join(cfg, 'GCPadNew.ini'), 'GCPad2', 'Device') === 'XInput/1/Gamepad' && iniGet(path.join(cfg, 'GCPadNew.ini'), 'GCPad1', 'Buttons/A') === '`Button A`' &&
      iniGet(path.join(cfg, 'Dolphin.ini'), 'Core', 'SIDevice1') === '6' && iniGet(path.join(cfg, 'Dolphin.ini'), 'Core', 'SIDevice2') === '0' && iniGet(path.join(cfg, 'Dolphin.ini'), 'General', 'ISOPath0') === 'E:\\Jeux' && iniGet(path.join(cfg, 'Dolphin.ini'), 'Core', 'CPUThread') === 'True',
      'manette : GameCube (Dolphin) → 2 manettes branchées, les autres ports vides, réglages de Dolphin gardés');
    ok(iniGet(path.join(cfg, 'WiimoteNew.ini'), 'Wiimote2', 'Source') === '1' && iniGet(path.join(cfg, 'WiimoteNew.ini'), 'Wiimote3', 'Source') === '0' && iniGet(path.join(cfg, 'WiimoteNew.ini'), 'Wiimote1', 'Extension') === EXTENSION_TOGGLE && iniGet(path.join(cfg, 'WiimoteNew.ini'), 'Wiimote1', 'IR/Up') === '`Right Y+`',
      'manette : Wii → Wiimote + Nunchuk pour 2 joueurs (stick droit = pointeur), Nunchuk retirable en jeu (V95)');
    ok(st.engines.pcsx2.state === 'jarvis' && st.engines.pcsx2.players === 2, 'manette : état « Réglée par JARVIS (2 joueurs) »', JSON.stringify(st.engines.pcsx2));
    // Dolphin réécrit ses fichiers en quittant (même valeurs, autre présentation) : ce n'est pas un réglage perso.
    fs.writeFileSync(path.join(cfg, 'GCPadNew.ini'), fs.readFileSync(path.join(cfg, 'GCPadNew.ini'), 'utf8').replace(/\r\n/g, '\n').replace(/ = /g, '='));
    ok(mk().status().engines.dolphin.state === 'jarvis', 'manette : fichier réécrit par l’émulateur → toujours « réglée par JARVIS »');
    // Le joueur refait sa manette à la main dans PCSX2 : JARVIS ne l'écrase plus tout seul.
    fs.writeFileSync(pcsx2Ini, fs.readFileSync(pcsx2Ini, 'utf8').replace('Cross = SDL-0/FaceSouth', 'Cross = SDL-0/FaceEast'));
    p = mk(); p.state.players = 3;
    ok(p.status().engines.pcsx2.state === 'custom' && p.beforeLaunch('pcsx2') === 'kept' && iniGet(pcsx2Ini, 'Pad1', 'Cross') === 'SDL-0/FaceEast', 'manette : réglages faits à la main gardés au lancement');
    ok(p.beforeLaunch('dolphin') === 'set' && iniGet(path.join(cfg, 'WiimoteNew.ini'), 'Wiimote3', 'Source') === '1', 'manette : nombre de joueurs changé → réappliqué tout seul là où rien n’a été modifié à la main');
    { const r = p.setAll(2, false); // V118 — manette branchée : réglage automatique, sans écraser le réglage fait à la main
      ok(r.done.pcsx2 === 'kept' && iniGet(pcsx2Ini, 'Pad1', 'Cross') === 'SDL-0/FaceEast', 'manette branchée : réglée toute seule, mais réglages faits à la main gardés (V118)', JSON.stringify(r.done)); }
    p.setAll(1);
    ok(iniGet(pcsx2Ini, 'Pad1', 'Cross') === 'SDL-0/FaceSouth' && iniGet(pcsx2Ini, 'Pad2', 'Type') === 'None' && iniGet(path.join(cfg, 'Dolphin.ini'), 'Core', 'SIDevice1') === '0', 'manette : bouton « RÉGLER PARTOUT » → tout remis, 1 joueur (manette 2 débranchée)');
    // V95 — Dolphin réglé par une ancienne version (Nunchuk fixe, sans « rev ») : mis à jour au lancement suivant.
    const wii = path.join(cfg, 'WiimoteNew.ini');
    fs.writeFileSync(wii, fs.readFileSync(wii, 'utf8').split(EXTENSION_TOGGLE).join('Nunchuk'));
    p = mk(); delete p.state.applied.dolphin.rev; p.save();
    ok(mk().beforeLaunch('dolphin') === 'set' && iniGet(wii, 'Wiimote1', 'Extension') === EXTENSION_TOGGLE && mk().beforeLaunch('dolphin') === 'kept',
      'manette : ancien réglage Wii (Nunchuk fixe) mis à jour une seule fois → Nunchuk retirable (V95)');
    ok(/^1 - toggle\(Back & `Thumb L`\)$/.test(EXTENSION_TOGGLE), 'manette : − (Select) + clic du stick gauche branche ou retire le Nunchuk (expression Dolphin)');
    { // V123 — jeux à Wiimote seule tenue à l'horizontale (PokéPark…) : profil « Wiimote couchée » associé au jeu.
      const gs = path.join(cfg, '..', 'GameSettings'), prof = path.join(cfg, 'Profiles', 'Wiimote', SIDEWAYS_PROFILE + '.ini');
      fs.mkdirSync(gs, { recursive: true }); fs.writeFileSync(path.join(gs, 'SUK.ini'), '[Controls]\nWiimoteProfile1 = Mon profil\n');
      p = mk(); p.state.applied.dolphin.rev = 2; p.save();
      const r = mk().beforeLaunch('dolphin');
      ok(r === 'set' && iniGet(path.join(gs, 'R8A.ini'), 'Controls', 'WiimoteProfile1') === SIDEWAYS_PROFILE && iniGet(prof, 'Profile', 'Extension') === 'None'
        && iniGet(prof, 'Profile', 'Buttons/2') === '`Button A`' && iniGet(prof, 'Profile', 'Options/Sideways Wiimote') === 'True'
        && iniGet(path.join(gs, 'SUK.ini'), 'Controls', 'WiimoteProfile1') === 'Mon profil' && iniGet(wii, 'Wiimote1', 'Extension') === EXTENSION_TOGGLE,
        'manette Wii : PokéPark & co. → Wiimote couchée sans Nunchuk, A = 2 ; profil choisi par le joueur gardé ; autres jeux inchangés (V123)', r);
    }
    // V113 — jeux 3D en HD : résolution interne des émulateurs PC.
    p = mk();
    ok(p.graphics('dolphin', 3) === 'set' && iniGet(path.join(cfg, 'GFX.ini'), 'Settings', 'InternalResolution') === '3' && iniGet(path.join(cfg, 'Dolphin.ini'), 'General', 'ISOPath0') === 'E:\\Jeux',
      'HD : Dolphin (GameCube/Wii) → résolution ×3 dans GFX.ini, autres réglages gardés (V113)');
    ok(p.graphics('pcsx2', 2) === 'set' && iniGet(pcsx2Ini, 'EmuCore/GS', 'upscale_multiplier') === '2' && iniGet(pcsx2Ini, 'Filenames', 'BIOS') === 'scph39001.bin'
      && p.graphics('duckstation', 2) === 'set' && iniGet(duckIni, 'GPU', 'ResolutionScale') === '2', 'HD : PS2 (PCSX2) et PS1 (DuckStation) → résolution ×2 (V113)');
    fs.writeFileSync(path.join(cfg, 'GFX.ini'), '[Settings]\nInternalResolution = 5\n');
    ok(mk().graphics('dolphin', 3) === 'kept' && iniGet(path.join(cfg, 'GFX.ini'), 'Settings', 'InternalResolution') === '5' && mk().graphics('dolphin', 1) === 'set' && iniGet(path.join(cfg, 'GFX.ini'), 'Settings', 'InternalResolution') === '1',
      'HD : un réglage fait à la main n’est réécrit que si le joueur change le niveau dans Kartouch (V113)');
    ok(mk().graphics('ppsspp', 2) === 'absent' && mk().graphics('cemu', 2) === 'absent', 'HD : émulateur absent → rien n’est écrit (V113)');
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};

if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok).then(() => process.exit(f ? 1 : 0));
}
