// Kartouch — V118 : mode console sur PC.
//   - raccourci « Kartouch » sur le bureau (créé une fois tout seul, toujours pointé vers la version installée) ;
//   - « Ouvrir Kartouch au démarrage de Windows » (raccourci dans le dossier Démarrage), désactivé par défaut ;
//   - « Ouvrir en plein écran » : Kartouch s'ouvre en fenêtre d'application plein écran dans le navigateur
//     par défaut du joueur (Chrome, Edge ou Brave ; sinon ouverture normale).
// Les réglages sont rangés dans le dossier de jeux permanent (« Kartouch Jeux\.kartouch\pc.json ») pour
// suivre le joueur d'une version à l'autre. Tests (hors Windows) : JARVIS_TEST_DESKTOP / JARVIS_TEST_STARTUP.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const LNK = 'Kartouch.lnk';
const URL_APP = 'http://127.0.0.1:17839/app';

class PcConsole {
  constructor({ appRoot, gamesDir, env = process.env, platform = process.platform }) {
    Object.assign(this, { appRoot, env, platform });
    this.file = path.join(gamesDir, '.kartouch', 'pc.json');
    this.state = this.load();
  }
  load() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { return null; } }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2)); }
  folders() {
    if (this.env.JARVIS_TEST_DESKTOP || this.platform !== 'win32')
      return { desktop: this.env.JARVIS_TEST_DESKTOP || null, startup: this.env.JARVIS_TEST_STARTUP || null };
    if (this._folders) return this._folders;
    try {
      const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop'); [Environment]::GetFolderPath('Startup')"], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      const [desktop, startup] = out.split(/\r?\n/).map(s => s.trim());
      this._folders = { desktop: desktop || null, startup: startup || null };
    } catch (e) { this._folders = { desktop: null, startup: null }; }
    return this._folders;
  }
  target() {
    return { target: path.join(this.appRoot, 'start-jarvis-pc.bat'), dir: this.appRoot, icon: path.join(this.appRoot, 'assets', 'brand', 'kartouch.ico') };
  }
  writeShortcut(dir, minimized) {
    if (!dir) return false;
    const dest = path.join(dir, LNK), t = this.target();
    if (this.env.JARVIS_TEST_DESKTOP || this.platform !== 'win32') {
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dest, JSON.stringify({ ...t, minimized: !!minimized })); return true;
    }
    const ps = '$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:K_LNK);$s.TargetPath=$env:K_TARGET;$s.WorkingDirectory=$env:K_DIR;'
      + 'if(Test-Path $env:K_ICON){$s.IconLocation=$env:K_ICON};$s.WindowStyle=7;$s.Description="Kartouch";$s.Save()';
    try {
      execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true, timeout: 15000, env: { ...process.env, K_LNK: dest, K_TARGET: t.target, K_DIR: t.dir, K_ICON: t.icon } });
      return true;
    } catch (e) { return false; }
  }
  removeShortcut(dir) { if (dir) fs.rmSync(path.join(dir, LNK), { force: true }); }
  hasShortcut(dir) { return !!dir && fs.existsSync(path.join(dir, LNK)); }

  // Au démarrage du bridge : 1re fois → raccourci sur le bureau ; ensuite, les raccourcis voulus sont
  // réécrits pour pointer vers CETTE version (le joueur a pu dézipper une nouvelle version ailleurs).
  ensure() {
    const f = this.folders();
    if (!this.state) { this.state = { desktop: true, startup: false, fullscreen: false, createdAt: Date.now() }; this.save(); }
    if (this.state.desktop) this.writeShortcut(f.desktop);
    if (this.state.startup) this.writeShortcut(f.startup, true);
    return this.status();
  }
  status() {
    const f = this.folders(), s = this.state || {};
    return { desktop: !!s.desktop && this.hasShortcut(f.desktop), startup: !!s.startup && this.hasShortcut(f.startup), fullscreen: !!s.fullscreen, available: !!(f.desktop || f.startup) };
  }
  set(b) {
    const f = this.folders(); this.state = this.state || {};
    if (typeof b.fullscreen === 'boolean') this.state.fullscreen = b.fullscreen;
    if (typeof b.desktop === 'boolean') { this.state.desktop = b.desktop; if (b.desktop) this.writeShortcut(f.desktop); else this.removeShortcut(f.desktop); }
    if (typeof b.startup === 'boolean') { this.state.startup = b.startup; if (b.startup) this.writeShortcut(f.startup, true); else this.removeShortcut(f.startup); }
    this.save();
    return this.status();
  }

  // Navigateur par défaut de Windows → fenêtre d'application plein écran (même navigateur = même bibliothèque).
  browserCommand() {
    const url = URL_APP;
    if (!this.state?.fullscreen || this.platform !== 'win32') return null;
    let prog = '';
    try {
      prog = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice', '/v', 'ProgId'], { encoding: 'utf8', windowsHide: true, timeout: 8000 });
    } catch (e) { return null; }
    const pf = [this.env.ProgramFiles, this.env['ProgramFiles(x86)'], this.env.LOCALAPPDATA].filter(Boolean);
    const cands = /ChromeHTML/i.test(prog) ? ['Google\\Chrome\\Application\\chrome.exe']
      : /MSEdge/i.test(prog) ? ['Microsoft\\Edge\\Application\\msedge.exe']
      : /Brave/i.test(prog) ? ['BraveSoftware\\Brave-Browser\\Application\\brave.exe'] : [];
    for (const base of pf) for (const c of cands) { const exe = path.join(base, c); if (fs.existsSync(exe)) return { exe, args: ['--app=' + url, '--start-fullscreen'] }; }
    return null;
  }
  openApp() {
    const cmd = this.browserCommand();
    if (cmd) { spawn(cmd.exe, cmd.args, { detached: true, stdio: 'ignore' }).unref(); return 'fullscreen'; }
    if (this.platform === 'win32') { spawn('cmd.exe', ['/c', 'start', '', URL_APP], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); return 'normal'; }
    return 'none';
  }
}

module.exports = { PcConsole, LNK };

// node pc-console.js open  → ouvre Kartouch (appelé par start-jarvis-pc.bat)
if (require.main === module && process.argv[2] === 'open') {
  const { gamesHome } = require('./games-home');
  const appRoot = __dirname;
  const c = new PcConsole({ appRoot, gamesDir: gamesHome({ appRoot }) });
  try { process.stdout.write(c.openApp() + '\n'); } catch (e) { process.exit(1); }
}
