// Kartouch — V72 : une seule manette pour tous les émulateurs (utilisé par desktop-bridge.js).
// Kartouch écrit lui-même la configuration manette (disposition Xbox / XInput, qui couvre aussi la plupart des
// manettes PC) dans les fichiers de réglages de chaque émulateur, pour 1 à 4 joueurs.
// Appliqué tout seul au premier lancement de chaque émulateur, puis à chaque clic sur « RÉGLER MA MANETTE PARTOUT ».
// Si le joueur a refait ses réglages à la main dans l'émulateur, Kartouch ne les écrase plus sans qu'il le demande.
const fs = require('fs');
const path = require('path');

// ---------- lecture / écriture d'un fichier .ini, sans toucher aux autres réglages ----------
function iniSetMany(file, section, pairs) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/); } catch (e) { }
  let start = lines.findIndex(l => l.trim() === `[${section}]`);
  if (start < 0) {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    if (lines.length) lines.push('');
    lines.push(`[${section}]`); start = lines.length - 1;
  }
  for (const [key, value] of Object.entries(pairs)) {
    let end = lines.findIndex((l, i) => i > start && /^\[.*\]$/.test(l.trim())); if (end < 0) end = lines.length;
    const i = lines.findIndex((l, j) => j > start && j < end && l.split('=')[0].trim() === key);
    if (i >= 0) lines[i] = `${key} = ${value}`;
    else { let at = end; while (at > start + 1 && lines[at - 1] === '') at--; lines.splice(at, 0, `${key} = ${value}`); }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\r\n') + (lines[lines.length - 1] === '' ? '' : '\r\n'));
}

// ---------- dispositions ----------
// PCSX2 et DuckStation partagent le même format (manette SDL n° n).
function sonyPad(n) {
  const d = `SDL-${n}`;
  return {
    Up: `${d}/DPadUp`, Right: `${d}/DPadRight`, Down: `${d}/DPadDown`, Left: `${d}/DPadLeft`,
    Triangle: `${d}/FaceNorth`, Circle: `${d}/FaceEast`, Cross: `${d}/FaceSouth`, Square: `${d}/FaceWest`,
    Select: `${d}/Back`, Start: `${d}/Start`,
    L1: `${d}/LeftShoulder`, R1: `${d}/RightShoulder`, L2: `${d}/+LeftTrigger`, R2: `${d}/+RightTrigger`,
    L3: `${d}/LeftStick`, R3: `${d}/RightStick`,
    LUp: `${d}/-LeftY`, LRight: `${d}/+LeftX`, LDown: `${d}/+LeftY`, LLeft: `${d}/-LeftX`,
    RUp: `${d}/-RightY`, RRight: `${d}/+RightX`, RDown: `${d}/+RightY`, RLeft: `${d}/-RightX`,
    Analog: `${d}/Guide`, LargeMotor: `${d}/LargeMotor`, SmallMotor: `${d}/SmallMotor`
  };
}
// Dolphin : manette XInput n° n. Les noms à plusieurs mots sont entre accents graves (format de Dolphin).
const dpad = { 'D-Pad/Up': '`Pad N`', 'D-Pad/Down': '`Pad S`', 'D-Pad/Left': '`Pad W`', 'D-Pad/Right': '`Pad E`' };
function gcPad(n) {
  return {
    Device: `XInput/${n}/Gamepad`,
    'Buttons/A': '`Button A`', 'Buttons/B': '`Button B`', 'Buttons/X': '`Button X`', 'Buttons/Y': '`Button Y`',
    'Buttons/Z': '`Shoulder R`', 'Buttons/Start': 'Start',
    'Main Stick/Up': '`Left Y+`', 'Main Stick/Down': '`Left Y-`', 'Main Stick/Left': '`Left X-`', 'Main Stick/Right': '`Left X+`',
    'C-Stick/Up': '`Right Y+`', 'C-Stick/Down': '`Right Y-`', 'C-Stick/Left': '`Right X-`', 'C-Stick/Right': '`Right X+`',
    'Triggers/L': '`Trigger L`', 'Triggers/R': '`Trigger R`', 'Triggers/L-Analog': '`Trigger L`', 'Triggers/R-Analog': '`Trigger R`',
    ...dpad, 'Rumble/Motor': '`Motor L` | `Motor R`'
  };
}
// Wiimote + Nunchuk (ce que demandent la plupart des jeux Wii) : stick gauche = Nunchuk, stick droit = pointeur.
// V95 — certains jeux (ex. Mario & Sonic aux JO, Kirby's Return to Dreamland) demandent de RETIRER le Nunchuk.
// Dolphin accepte une expression à la place du nom de l'extension (0 = aucune, 1 = Nunchuk) : − (Select/Back)
// + clic du stick gauche branche ou retire le Nunchuk, en pleine partie.
const EXTENSION_TOGGLE = '1 - toggle(Back & `Thumb L`)';
function wiimote(n) {
  return {
    Device: `XInput/${n}/Gamepad`, Extension: EXTENSION_TOGGLE,
    'Buttons/A': '`Button A`', 'Buttons/B': '`Trigger R`', 'Buttons/1': '`Button X`', 'Buttons/2': '`Button Y`',
    'Buttons/-': 'Back', 'Buttons/+': 'Start', 'Buttons/Home': 'Guide | `Thumb R`',
    ...dpad,
    'IR/Up': '`Right Y+`', 'IR/Down': '`Right Y-`', 'IR/Left': '`Right X-`', 'IR/Right': '`Right X+`',
    'Shake/X': '`Shoulder R`', 'Shake/Y': '`Shoulder R`', 'Shake/Z': '`Shoulder R`',
    'Nunchuk/Buttons/C': '`Shoulder L`', 'Nunchuk/Buttons/Z': '`Trigger L`',
    'Nunchuk/Stick/Up': '`Left Y+`', 'Nunchuk/Stick/Down': '`Left Y-`', 'Nunchuk/Stick/Left': '`Left X-`', 'Nunchuk/Stick/Right': '`Left X+`',
    'Nunchuk/Shake/X': '`Thumb L`', 'Nunchuk/Shake/Y': '`Thumb L`', 'Nunchuk/Shake/Z': '`Thumb L`',
    'Rumble/Motor': '`Motor L` | `Motor R`'
  };
}

// V123 — jeux Wii qui se jouent avec la Wiimote SEULE tenue à l'horizontale (sans Nunchuk) : avec le Nunchuk branché
// par défaut, ils attendent « 2 » sur l'écran titre sans jamais réagir. Pour eux, Kartouch range un profil
// « Wiimote couchée » et l'associe au jeu (Dolphin : GameSettings/<3 premières lettres de l'ID>.ini, toutes régions).
//   Manette : croix ET stick gauche = croix de la Wiimote couchée, A = 2 (sauter / valider), X ou B = 1, Y = A, RT = B.
const SIDEWAYS_PROFILE = 'Kartouch Wiimote couchee';
const SIDEWAYS_GAMES = {
  R8A: 'PokéPark Wii : La Grande Aventure de Pikachu',
  SMN: 'New Super Mario Bros. Wii',
  SUK: "Kirby's Adventure Wii"
};
function wiimoteSideways(n) {
  return {
    Device: `XInput/${n}/Gamepad`, Extension: 'None',
    'Options/Sideways Wiimote': 'True', 'Options/Upright Wiimote': 'False',
    'Buttons/2': '`Button A`', 'Buttons/1': '`Button X` | `Button B`', 'Buttons/A': '`Button Y`', 'Buttons/B': '`Trigger R`',
    'Buttons/-': 'Back', 'Buttons/+': 'Start', 'Buttons/Home': 'Guide | `Thumb R`',
    'D-Pad/Up': '`Pad N` | `Left Y+`', 'D-Pad/Down': '`Pad S` | `Left Y-`', 'D-Pad/Left': '`Pad W` | `Left X-`', 'D-Pad/Right': '`Pad E` | `Left X+`',
    'IR/Up': '`Right Y+`', 'IR/Down': '`Right Y-`', 'IR/Left': '`Right X-`', 'IR/Right': '`Right X+`',
    'Shake/X': '`Shoulder R`', 'Shake/Y': '`Shoulder R`', 'Shake/Z': '`Shoulder R`',
    'Rumble/Motor': '`Motor L` | `Motor R`'
  };
}
function applySidewaysGames(configDir) {
  const prof = path.join(configDir, 'Profiles', 'Wiimote', SIDEWAYS_PROFILE + '.ini');
  iniSetMany(prof, 'Profile', wiimoteSideways(0));
  const gs = path.join(configDir, '..', 'GameSettings');
  for (const id of Object.keys(SIDEWAYS_GAMES)) {
    const f = path.join(gs, id + '.ini');
    const cur = iniGet(f, 'Controls', 'WiimoteProfile1');
    if (cur && cur !== SIDEWAYS_PROFILE) continue; // profil choisi par le joueur pour ce jeu : on n'y touche pas
    iniSetMany(f, 'Controls', { WiimoteProfile1: SIDEWAYS_PROFILE });
  }
}

// ---------- où chaque émulateur range ses réglages ----------
// exeDir : dossier de l'émulateur ; portable : installé par Kartouch (réglages à côté de l'émulateur, sur le SSD).
function configPaths(engine, exeDir, portable, env) {
  const docs = [path.join(env.home, 'Documents'), path.join(env.home, 'OneDrive', 'Documents')];
  const pick = list => list.find(f => fs.existsSync(f)) || list[0];
  if (engine === 'pcsx2') return { ini: portable ? path.join(exeDir, 'inis', 'PCSX2.ini') : pick(docs.map(d => path.join(d, 'PCSX2', 'inis', 'PCSX2.ini'))) };
  if (engine === 'duckstation') return { ini: portable ? path.join(exeDir, 'settings.ini') : pick([...docs.map(d => path.join(d, 'DuckStation', 'settings.ini')), env.localAppData && path.join(env.localAppData, 'DuckStation', 'settings.ini')].filter(Boolean)) };
  if (engine === 'dolphin') {
    const dir = portable ? path.join(exeDir, 'User', 'Config') : path.dirname(pick([env.appData && path.join(env.appData, 'Dolphin Emulator', 'Config', 'Dolphin.ini'), ...docs.map(d => path.join(d, 'Dolphin Emulator', 'Config', 'Dolphin.ini'))].filter(Boolean)));
    return { dolphin: path.join(dir, 'Dolphin.ini'), gc: path.join(dir, 'GCPadNew.ini'), wii: path.join(dir, 'WiimoteNew.ini') };
  }
  return null;
}

// Émulateurs que Kartouch règle lui-même, et ceux qui reconnaissent déjà une manette Xbox tout seuls.
const PAD_REV = { dolphin: 3 }; // version des réglages écrits par Kartouch (3 = jeux à Wiimote couchée, V123)
const CONFIGURED = { pcsx2: 'PCSX2 (PS2)', duckstation: 'DuckStation (PS1)', dolphin: 'Dolphin (GameCube / Wii)' };
const AUTOMATIC = { ppsspp: 'PPSSPP (PSP)', play: 'Play! (PS2 sans BIOS)', flycast: 'Flycast (Dreamcast)', vita3k: 'Vita3K (PS Vita)', xemu: 'xemu (Xbox)', melonds: 'melonDS (DS)' };
const MANUAL = { cemu: 'Cemu (Wii U)', azahar: 'Azahar (3DS)', rpcs3: 'RPCS3 (PS3)', xenia: 'Xenia (Xbox 360)' };

function applyPads(engine, exeDir, portable, players, env) {
  const p = configPaths(engine, exeDir, portable, env);
  if (!p) return false;
  players = Math.max(1, Math.min(4, Number(players) || 1));
  if (engine === 'pcsx2' || engine === 'duckstation') {
    // Consoles Sony : 2 manettes (au-delà, il faudrait un multitap).
    iniSetMany(p.ini, 'InputSources', { SDL: 'true' });
    for (let i = 0; i < 2; i++) {
      if (i < players) iniSetMany(p.ini, `Pad${i + 1}`, { Type: engine === 'pcsx2' ? 'DualShock2' : 'AnalogController', ...sonyPad(i) });
      else if (i > 0) iniSetMany(p.ini, `Pad${i + 1}`, { Type: 'None' });
    }
  } else if (engine === 'dolphin') {
    const core = {}, wii = {};
    for (let i = 0; i < 4; i++) {
      core[`SIDevice${i}`] = i < players ? '6' : '0'; // 6 = manette GameCube standard, 0 = rien de branché
      iniSetMany(p.gc, `GCPad${i + 1}`, gcPad(i));
      iniSetMany(p.wii, `Wiimote${i + 1}`, { Source: i < players ? '1' : '0', ...wiimote(i) });
    }
    iniSetMany(p.dolphin, 'Core', core);
    applySidewaysGames(path.dirname(p.wii));
  }
  return true;
}

function iniGet(file, section, key) {
  let lines; try { lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/); } catch (e) { return null; }
  const start = lines.findIndex(l => l.trim() === `[${section}]`); if (start < 0) return null;
  for (let i = start + 1; i < lines.length && !/^\[.*\]$/.test(lines[i].trim()); i++) {
    const k = lines[i].split('=')[0].trim(); if (k === key) return lines[i].slice(lines[i].indexOf('=') + 1).trim();
  }
  return null;
}
// Le joueur a-t-il refait ses réglages à la main ? (on compare quelques touches clés avec ce que Kartouch a écrit ;
// les émulateurs réécrivent leurs fichiers en quittant, donc la date du fichier ne suffit pas.)
function customized(engine, exeDir, portable, env) {
  const p = configPaths(engine, exeDir, portable, env); if (!p) return false;
  const want = [];
  if (engine === 'pcsx2' || engine === 'duckstation') { const sp = sonyPad(0); want.push([p.ini, 'Pad1', 'Cross', sp.Cross], [p.ini, 'Pad1', 'Start', sp.Start], [p.ini, 'Pad1', 'LUp', sp.LUp]); }
  if (engine === 'dolphin') { const g = gcPad(0), w = wiimote(0); want.push([p.gc, 'GCPad1', 'Device', g.Device], [p.gc, 'GCPad1', 'Buttons/A', g['Buttons/A']], [p.wii, 'Wiimote1', 'Buttons/A', w['Buttons/A']], [p.wii, 'Wiimote1', 'Device', w.Device]); }
  return want.some(([f, s, k, v]) => { const cur = iniGet(f, s, k); return cur !== null && cur.replace(/\s+/g, ' ') !== v; });
}

function hadOwnPad(engine, exeDir, portable, env) {
  const p = configPaths(engine, exeDir, portable, env); if (!p) return false;
  const cur = engine === 'dolphin' ? iniGet(p.gc, 'GCPad1', 'Device') : iniGet(p.ini, 'Pad1', 'Cross');
  return !!cur && /SDL|XInput|DInput\/\d+\/(?!Keyboard)/i.test(cur) && customized(engine, exeDir, portable, env);
}

class Pads {
  // opts : { appRoot, findExe(engine), inJarvis(exe), env:{home, localAppData, appData} }
  constructor(opts) {
    this.o = opts; this.file = path.join(opts.appRoot, 'jarvis-pads.json');
    try { this.state = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { this.state = {}; }
    this.state.players = this.state.players || 1; this.state.applied = this.state.applied || {};
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.state, null, 1)); } catch (e) { } }
  where(engine) { const exe = this.o.findExe(engine); return exe ? { exeDir: path.dirname(exe), portable: this.o.inJarvis(exe) } : null; }
  apply(engine, force) {
    const w = this.where(engine);
    if (!w || !CONFIGURED[engine]) return null;
    const prev = this.state.applied[engine];
    // V95 — réglages Kartouch plus anciens (ex. Nunchuk fixe sur Dolphin) : mis à jour, sauf s'ils ont été retouchés à la main.
    const stale = !!prev && !prev.own && (prev.rev || 1) < (PAD_REV[engine] || 1);
    if (!force && stale && customized(engine, w.exeDir, w.portable, this.o.env)) return 'kept';
    // Première fois : si le joueur avait déjà branché une manette lui-même dans cet émulateur, on la garde.
    if (!force && !prev && hadOwnPad(engine, w.exeDir, w.portable, this.o.env)) { this.state.applied[engine] = { players: this.state.players, own: true, at: Date.now() }; this.save(); return 'kept'; }
    if (!force && prev && !stale && (prev.players === this.state.players || customized(engine, w.exeDir, w.portable, this.o.env))) return 'kept';
    applyPads(engine, w.exeDir, w.portable, this.state.players, this.o.env);
    this.state.applied[engine] = { players: this.state.players, at: Date.now(), rev: PAD_REV[engine] || 1 };
    this.save();
    return 'set';
  }
  // Avant chaque lancement : réglage automatique la première fois (jamais par-dessus des réglages faits à la main).
  beforeLaunch(engine) { try { return this.apply(engine, false); } catch (e) { return 'error: ' + e.message; } }
  // V113 — HD : écrit le niveau choisi dans Kartouch seulement s'il a changé depuis la dernière fois
  // (un réglage fait à la main dans l'émulateur n'est pas réécrit à chaque lancement).
  graphics(engine, level) {
    try {
      level = Math.max(1, Math.min(4, Number(level) || 1));
      const w = this.where(engine); if (!w) return 'absent';
      this.state.hd = this.state.hd || {};
      if (this.state.hd[engine] === level) return 'kept';
      if (!applyHd(engine, w.exeDir, w.portable, level, this.o.env)) return 'unsupported';
      this.state.hd[engine] = level; this.save(); return 'set';
    } catch (e) { return 'error: ' + e.message; }
  }
  // V118 — force=false (manette branchée, réglage automatique) : les réglages faits à la main sont gardés.
  setAll(players, force = true) {
    if (players) this.state.players = Math.max(1, Math.min(4, Number(players) || 1));
    const done = {};
    for (const e of Object.keys(CONFIGURED)) { try { done[e] = this.apply(e, force); } catch (x) { done[e] = 'error: ' + x.message; } }
    this.save();
    return { ...this.status(), done };
  }
  status() {
    const engines = {};
    for (const [id, label] of Object.entries(CONFIGURED)) {
      const w = this.where(id), a = this.state.applied[id];
      const custom = !!(w && a && customized(id, w.exeDir, w.portable, this.o.env));
      engines[id] = { label, installed: !!w, state: !w ? 'absent' : !a ? 'pending' : custom ? 'custom' : 'jarvis', players: a?.players || 0 };
    }
    for (const [id, label] of Object.entries(AUTOMATIC)) engines[id] = { label, installed: !!this.where(id), state: 'automatic' };
    for (const [id, label] of Object.entries(MANUAL)) engines[id] = { label, installed: !!this.where(id), state: 'manual' };
    return { players: this.state.players, engines };
  }
}

// ---------- V113 — jeux 3D en HD : résolution interne des émulateurs PC ----------
// level : 1 = résolution d'origine … 4. Écrit seulement la clé de résolution, rien d'autre.
function hdTargets(engine, exeDir, portable, env) {
  const p = configPaths(engine, exeDir, portable, env);
  if (engine === 'dolphin' && p) return [[path.join(path.dirname(p.dolphin), 'GFX.ini'), 'Settings', 'InternalResolution', l => String(l)]];
  if (engine === 'duckstation' && p) return [[p.ini, 'GPU', 'ResolutionScale', l => String(l)]];
  if (engine === 'pcsx2' && p) return [[p.ini, 'EmuCore/GS', 'upscale_multiplier', l => String(l)]];
  if (engine === 'ppsspp') {
    // PPSSPP : seulement l'installation portable de Kartouch, et seulement si son fichier de réglages existe déjà.
    const ini = path.join(exeDir, 'memstick', 'PSP', 'SYSTEM', 'ppsspp.ini');
    return portable && fs.existsSync(ini) ? [[ini, 'Graphics', 'InternalResolution', l => String(l)]] : [];
  }
  return [];
}
function applyHd(engine, exeDir, portable, level, env) {
  level = Math.max(1, Math.min(4, Number(level) || 1));
  const t = hdTargets(engine, exeDir, portable, env);
  for (const [file, section, key, val] of t) iniSetMany(file, section, { [key]: val(level) });
  return t.length > 0;
}

module.exports = { Pads, applyPads, applyHd, hdTargets, configPaths, iniSetMany, iniGet, sonyPad, gcPad, wiimote, wiimoteSideways, SIDEWAYS_GAMES, SIDEWAYS_PROFILE, CONFIGURED, EXTENSION_TOGGLE };
