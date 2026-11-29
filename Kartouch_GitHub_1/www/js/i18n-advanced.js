// V121 — Mode avancé en français : les anciens libellés anglais (« CLOSE », « CONTROLLER CENTER »…) mélangés au
// français faisaient brouillon. En français, ils sont remplacés ; dans les autres langues, rien ne change.
// Les textes d'origine sont gardés : changer de langue les remet.
(function(){
  const FR = {
    'SYSTEM READY': 'SYSTÈME PRÊT', 'CONTROL INTERFACE': 'PANNEAU DE CONTRÔLE', '◉ LOAD ROM': '◉ CHARGER UN JEU',
    '⛶ FULLSCREEN': '⛶ PLEIN ÉCRAN', '↻ RESTART': '↻ REDÉMARRER', '⌘ CHEATS': '⌘ TRICHES', '◈ GRAPHICS': '◈ GRAPHISMES',
    '⚙ POWER ENGINES': '⚙ ÉMULATEURS PC', '▣ LIBRARY': '▣ BIBLIOTHÈQUE', '◉ GAME CENTER': '◉ CENTRE DE JEU',
    '🎮 CONTROLLER': '🎮 MANETTE', '⚙ SETTINGS': '⚙ RÉGLAGES', '✚ DIAGNOSTICS': '✚ DIAGNOSTIC', '▦ STATISTICS': '▦ STATISTIQUES',
    'CORE STATUS': 'ÉTAT DU MOTEUR', 'INPUT SYSTEM': 'ENTRÉES', '● READY': '● PRÊT', 'KARTOUCH // COMMAND CENTER': 'KARTOUCH // COMMANDES',
    'POWER ENGINES': 'ÉMULATEURS PC', 'SECURE CHANNEL': 'CANAL SÉCURISÉ', 'STANDBY': 'EN ATTENTE', 'Kartouch AI CORE': 'Assistant Kartouch',
    'AWAITING COMMAND': 'EN ATTENTE', 'Kartouch — SELECT A ROM TO BEGIN': 'Kartouch — choisis un jeu pour commencer',
    'SYSTEM ANALYSIS': 'ANALYSE DU SYSTÈME', 'POWER': 'ÉNERGIE', 'MEMORY': 'MÉMOIRE', 'OPTIMAL': 'OPTIMALE', 'LATENCY': 'LATENCE',
    'LOW': 'FAIBLE', 'LINK': 'LIAISON', 'SECURE': 'SÉCURISÉE', 'SUPPORTED SYSTEMS': 'CONSOLES PRISES EN CHARGE', 'EMULATION CORE': 'ÉMULATION',
    'Awaiting ROM input…': 'En attente d’un jeu…', 'Use only ROMs you are legally entitled to use.': 'N’utilise que des jeux que tu as le droit d’utiliser (tes propres copies).',
    'KARTOUCH DIAGNOSTICS': 'DIAGNOSTIC KARTOUCH', 'INPUT': 'ENTRÉES', 'READY': 'PRÊT', '· GAMEPAD': '· MANETTE', 'SCAN': 'RECHERCHE',
    '◈ GAME CENTER': '◈ CENTRE DE JEU', '▣ KARTOUCH // GAME LIBRARY': '▣ KARTOUCH // BIBLIOTHÈQUE', '✕ CLOSE': '✕ FERMER',
    '◉ KARTOUCH // ULTIMATE GAME CENTER': '◉ KARTOUCH // CENTRE DE JEU', 'SELECT A ROM TO BEGIN': 'CHOISIS UN JEU POUR COMMENCER',
    '▶ PLAY': '▶ JOUER', '💾 SAVE': '💾 SAUVER', '↺ LOAD': '↺ CHARGER', '⏪ REWIND': '⏪ RETOUR', '⏩ FAST': '⏩ RAPIDE', 'SPEED 1×': 'VITESSE 1×',
    'AUTO-SAVE STATE (60 s)': 'SAUVEGARDE AUTO (60 s)', '💾 SAVE NOW': '💾 SAUVER MAINTENANT', '10 SAVE SLOTS': '10 EMPLACEMENTS',
    'GAME INTELLIGENCE': 'INFOS DU JEU', 'SESSION': 'SESSION', '⌁ KARTOUCH // CONTROLLER CENTER': '⌁ KARTOUCH // MANETTES',
    'PROFILS DE COMMANDES': 'PROFILS DE COMMANDES', 'KARTOUCH DEFAULT': 'KARTOUCH (DÉFAUT)', 'CUSTOM': 'PERSONNALISÉ',
    '⚙ KARTOUCH // SYSTEM SETTINGS': '⚙ KARTOUCH // RÉGLAGES', '⌁ KARTOUCH // DIAGNOSTICS': '⌁ KARTOUCH // DIAGNOSTIC',
    '▦ KARTOUCH // PLAYER STATISTICS': '▦ KARTOUCH // STATISTIQUES', '✦ KARTOUCH // COMMAND CENTER': '✦ KARTOUCH // COMMANDES',
    'LIBRARY': 'BIBLIOTHÈQUE', 'GAME CENTER': 'CENTRE DE JEU', 'DIAGNOSTICS': 'DIAGNOSTIC', 'FULLSCREEN': 'PLEIN ÉCRAN',
    '★ KARTOUCH // PREMIUM ACCESS': '★ KARTOUCH // PREMIUM', 'FREE': 'GRATUIT', 'KARTOUCH FREE': 'KARTOUCH GRATUIT', 'MONTHLY': 'MENSUEL',
    'BEST VALUE': 'MEILLEUR PRIX', 'ONE-TIME': 'UNE FOIS', '◈ KARTOUCH // GRAPHICS CORE': '◈ KARTOUCH // GRAPHISMES',
    'RENDER MODE': 'RENDU', 'COLOR': 'COULEURS', 'Smooth': 'Lissé', 'Vivid': 'Éclatant', 'Cinema': 'Cinéma', 'HD Enhanced': 'HD améliorée',
    'SHARPNESS': 'NETTETÉ', 'CONTRAST': 'CONTRASTE', 'SATURATION': 'SATURATION', 'BRIGHTNESS': 'LUMINOSITÉ', 'SCANLINES': 'LIGNES CRT',
    'OFF': 'AUCUNES', 'LIGHT': 'LÉGÈRES', 'MEDIUM': 'MOYENNES', 'GRAPHICS MATRIX // READY': 'GRAPHISMES // PRÊTS',
    '◈ KARTOUCH // CHEAT CORE': '◈ KARTOUCH // TRICHES', '⚡ APPLY TO GAME': '⚡ APPLIQUER AU JEU',
    '⚙ KARTOUCH // POWER EMULATION ENGINES': '⚙ KARTOUCH // ÉMULATEURS PC', 'MODE MULTI-ENGINE :': 'PLUSIEURS ÉMULATEURS :',
    'ORIGINAL': 'ORIGINAL', 'PIXEL PERFECT': 'PIXELS NETS', 'SHARP HD': 'HD NETTE', 'VIVID': 'ÉCLATANT', 'CINEMA': 'CINÉMA', 'UPSCALE': 'AGRANDI',
    'SERVER': 'SERVEUR', 'SECURITY PROTOCOL': 'RAPPEL LÉGAL', 'STORAGE': 'STOCKAGE', 'EMULATOR': 'ÉMULATEUR', '· STORAGE': '· STOCKAGE', '· EMULATOR': '· ÉMULATEUR'
  };
  const SKIP = '#simpleHome,#simpleSettings,#simpleGameBar,#padMenu,#game canvas,script,style,textarea,input,select,#diagLog,#msg';
  const orig = new WeakMap();
  const lang = () => (window.KT && window.KT.lang) || 'fr';
  function walk(root){
    const tw = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => {
      const p = n.parentElement; if (!p || p.closest(SKIP)) return NodeFilter.FILTER_REJECT;
      return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    const fr = lang() === 'fr'; let n;
    while ((n = tw.nextNode())) {
      const cur = n.nodeValue, base = orig.has(n) ? orig.get(n) : cur.trim();
      if (fr && FR[base]) { if (!orig.has(n)) orig.set(n, base); const want = cur.replace(cur.trim(), FR[base]); if (want !== cur) n.nodeValue = want; }
      else if (!fr && orig.has(n)) { n.nodeValue = cur.replace(cur.trim(), orig.get(n)); orig.delete(n); }
    }
  }
  let pending = 0;
  const soon = () => { if (pending) return; pending = setTimeout(() => { pending = 0; walk(); }, 120); };
  function init(){
    walk();
    window.addEventListener('kartouch-lang', () => walk());
    // Fenêtres ouvertes plus tard, textes remis par le code (« READY », « STANDBY »…) : retraduits, jamais pendant une partie.
    new MutationObserver(list => {
      if (typeof emulatorStarted !== 'undefined' && emulatorStarted) return;
      for (const m of list) { const t = m.target; if (t.nodeType === 1 && t.closest && t.closest('#game')) continue; soon(); return; }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.KARTOUCH_I18N_ADV = { walk, FR };
})();
