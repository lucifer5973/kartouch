// V114 — Langues de Kartouch (accueil simple, menus principaux, aides en jeu).
// Langue de l'appareil choisie automatiquement ; modifiable dans ⚙ Réglages → Langue.
(function(){
  const LANGS = { fr: 'Français', en: 'English', es: 'Español', de: 'Deutsch', it: 'Italiano', pt: 'Português' };
  const S = {
    add_game:     { fr: '＋ Ajouter un jeu', en: '＋ Add a game', es: '＋ Añadir un juego', de: '＋ Spiel hinzufügen', it: '＋ Aggiungi un gioco', pt: '＋ Adicionar um jogo' },
    continue:     { fr: 'Continuer', en: 'Continue', es: 'Continuar', de: 'Weiterspielen', it: 'Continua', pt: 'Continuar' },
    play:         { fr: '▶ Jouer', en: '▶ Play', es: '▶ Jugar', de: '▶ Spielen', it: '▶ Gioca', pt: '▶ Jogar' },
    last_played:  { fr: 'Dernière partie : {date}', en: 'Last played: {date}', es: 'Última partida: {date}', de: 'Zuletzt gespielt: {date}', it: 'Ultima partita: {date}', pt: 'Última partida: {date}' },
    play_time:    { fr: '{time} de jeu', en: '{time} played', es: '{time} jugado', de: '{time} gespielt', it: '{time} di gioco', pt: '{time} jogado' },
    never_played: { fr: 'Jamais lancé', en: 'Never played', es: 'Nunca jugado', de: 'Noch nie gespielt', it: 'Mai giocato', pt: 'Nunca jogado' },
    my_games:     { fr: 'Mes jeux', en: 'My games', es: 'Mis juegos', de: 'Meine Spiele', it: 'I miei giochi', pt: 'Meus jogos' },
    all:          { fr: 'Tous', en: 'All', es: 'Todos', de: 'Alle', it: 'Tutti', pt: 'Todos' },
    favorites:    { fr: '★ Favoris', en: '★ Favorites', es: '★ Favoritos', de: '★ Favoriten', it: '★ Preferiti', pt: '★ Favoritos' },
    empty_title:  { fr: 'Ajoute ton premier jeu', en: 'Add your first game', es: 'Añade tu primer juego', de: 'Füge dein erstes Spiel hinzu', it: 'Aggiungi il tuo primo gioco', pt: 'Adicione o seu primeiro jogo' },
    empty_text:   { fr: 'Choisis un fichier de jeu sur ton appareil (une copie de tes propres jeux). Kartouch reconnaît la console tout seul.',
                    en: 'Pick a game file on your device (a copy of games you own). Kartouch detects the console by itself.',
                    es: 'Elige un archivo de juego en tu dispositivo (una copia de tus propios juegos). Kartouch reconoce la consola solo.',
                    de: 'Wähle eine Spieldatei auf deinem Gerät (eine Kopie deiner eigenen Spiele). Kartouch erkennt die Konsole selbst.',
                    it: 'Scegli un file di gioco sul tuo dispositivo (una copia dei tuoi giochi). Kartouch riconosce la console da solo.',
                    pt: 'Escolha um arquivo de jogo no seu dispositivo (uma cópia dos seus próprios jogos). O Kartouch reconhece o console sozinho.' },
    note_ph:      { fr: 'Note : où en étais-tu ? (ex. aller à la prochaine ville)', en: 'Note: where were you? (e.g. go to the next town)', es: 'Nota: ¿dónde te quedaste? (ej. ir a la próxima ciudad)',
                    de: 'Notiz: Wo warst du? (z. B. zur nächsten Stadt gehen)', it: 'Nota: dove eri rimasto? (es. andare alla prossima città)', pt: 'Nota: onde você parou? (ex. ir para a próxima cidade)' },
    settings:     { fr: '⚙ Réglages', en: '⚙ Settings', es: '⚙ Ajustes', de: '⚙ Einstellungen', it: '⚙ Impostazioni', pt: '⚙ Configurações' },
    language:     { fr: '🌐 Langue', en: '🌐 Language', es: '🌐 Idioma', de: '🌐 Sprache', it: '🌐 Lingua', pt: '🌐 Idioma' },
    controller:   { fr: '🎮 Manette', en: '🎮 Controller', es: '🎮 Mando', de: '🎮 Controller', it: '🎮 Controller', pt: '🎮 Controle' },
    graphics:     { fr: '◈ Graphismes', en: '◈ Graphics', es: '◈ Gráficos', de: '◈ Grafik', it: '◈ Grafica', pt: '◈ Gráficos' },
    friends:      { fr: '👥 Amis', en: '👥 Friends', es: '👥 Amigos', de: '👥 Freunde', it: '👥 Amici', pt: '👥 Amigos' },
    account:      { fr: '👤 Compte', en: '👤 Account', es: '👤 Cuenta', de: '👤 Konto', it: '👤 Account', pt: '👤 Conta' },
    library:      { fr: '▣ Bibliothèque complète', en: '▣ Full library', es: '▣ Biblioteca completa', de: '▣ Ganze Bibliothek', it: '▣ Libreria completa', pt: '▣ Biblioteca completa' },
    setup:        { fr: '🧭 Assistant de configuration', en: '🧭 Setup assistant', es: '🧭 Asistente de configuración', de: '🧭 Einrichtungsassistent', it: '🧭 Configurazione guidata', pt: '🧭 Assistente de configuração' },
    advanced:     { fr: '🛠 Mode avancé (toutes les options)', en: '🛠 Advanced mode (all options)', es: '🛠 Modo avanzado (todas las opciones)', de: '🛠 Expertenmodus (alle Optionen)', it: '🛠 Modalità avanzata (tutte le opzioni)', pt: '🛠 Modo avançado (todas as opções)' },
    simple:       { fr: '⌂ Nouvelle interface', en: '⌂ New interface', es: '⌂ Nueva interfaz', de: '⌂ Neue Oberfläche', it: '⌂ Nuova interfaccia', pt: '⌂ Nova interface' },
    advanced_note:{ fr: 'Le mode avancé affiche toutes les options (en français).', en: 'Advanced mode shows every option (in French).', es: 'El modo avanzado muestra todas las opciones (en francés).',
                    de: 'Der Expertenmodus zeigt alle Optionen (auf Französisch).', it: 'La modalità avanzata mostra tutte le opzioni (in francese).', pt: 'O modo avançado mostra todas as opções (em francês).' },
    quit:         { fr: '⏹ Quitter', en: '⏹ Quit', es: '⏹ Salir', de: '⏹ Beenden', it: '⏹ Esci', pt: '⏹ Sair' },
    fullscreen:   { fr: '⛶ Plein écran', en: '⛶ Full screen', es: '⛶ Pantalla completa', de: '⛶ Vollbild', it: '⛶ Schermo intero', pt: '⛶ Tela cheia' },
    cheats:       { fr: '⌘ Triche', en: '⌘ Cheats', es: '⌘ Trucos', de: '⌘ Cheats', it: '⌘ Trucchi', pt: '⌘ Trapaças' },
    close:        { fr: '✕ Fermer', en: '✕ Close', es: '✕ Cerrar', de: '✕ Schließen', it: '✕ Chiudi', pt: '✕ Fechar' },
    hint_all:     { fr: '⏪ maintenir L2 ou Retour arrière : rembobiner  ·  ⏩ maintenir R2, ou Tab : avance rapide',
                    en: '⏪ hold L2 or Backspace: rewind  ·  ⏩ hold R2, or Tab: fast forward',
                    es: '⏪ mantén L2 o Retroceso: rebobinar  ·  ⏩ mantén R2, o Tab: avance rápido',
                    de: '⏪ L2 oder Rücktaste halten: zurückspulen  ·  ⏩ R2 halten oder Tab: schneller Vorlauf',
                    it: '⏪ tieni L2 o Backspace: riavvolgi  ·  ⏩ tieni R2, o Tab: avanti veloce',
                    pt: '⏪ segure L2 ou Backspace: voltar  ·  ⏩ segure R2, ou Tab: avanço rápido' },
    hint_ff:      { fr: '⏩ Tab ou bouton ×3 : avance rapide', en: '⏩ Tab or ×3 button: fast forward', es: '⏩ Tab o botón ×3: avance rápido', de: '⏩ Tab oder ×3-Taste: schneller Vorlauf', it: '⏩ Tab o tasto ×3: avanti veloce', pt: '⏩ Tab ou botão ×3: avanço rápido' },
    ff_on:        { fr: '⏩ Avance rapide ×3', en: '⏩ Fast forward ×3', es: '⏩ Avance rápido ×3', de: '⏩ Schneller Vorlauf ×3', it: '⏩ Avanti veloce ×3', pt: '⏩ Avanço rápido ×3' },
    ff_off:       { fr: 'Vitesse normale', en: 'Normal speed', es: 'Velocidad normal', de: 'Normale Geschwindigkeit', it: 'Velocità normale', pt: 'Velocidade normal' },
    rw_none:      { fr: '⏪ Rembobinage indisponible pour cette console', en: '⏪ Rewind not available for this console', es: '⏪ Rebobinado no disponible para esta consola',
                    de: '⏪ Zurückspulen für diese Konsole nicht verfügbar', it: '⏪ Riavvolgimento non disponibile per questa console', pt: '⏪ Voltar não disponível para este console' },
    rewind_btn:   { fr: '⏪ RETOUR', en: '⏪ REWIND', es: '⏪ ATRÁS', de: '⏪ ZURÜCK', it: '⏪ INDIETRO', pt: '⏪ VOLTAR' },
    // V118 — manette, mode console, mises à jour
    resume:       { fr: '▶ Reprendre', en: '▶ Resume', es: '▶ Reanudar', de: '▶ Fortsetzen', it: '▶ Riprendi', pt: '▶ Retomar' },
    pause_title:  { fr: '⏸ Pause', en: '⏸ Paused', es: '⏸ Pausa', de: '⏸ Pause', it: '⏸ Pausa', pt: '⏸ Pausa' },
    pause_hint:   { fr: 'B ou SELECT + START : reprendre', en: 'B or SELECT + START: resume', es: 'B o SELECT + START: reanudar', de: 'B oder SELECT + START: fortsetzen', it: 'B o SELECT + START: riprendi', pt: 'B ou SELECT + START: retomar' },
    quit_game:    { fr: '⏹ Quitter le jeu', en: '⏹ Quit game', es: '⏹ Salir del juego', de: '⏹ Spiel beenden', it: '⏹ Esci dal gioco', pt: '⏹ Sair do jogo' },
    pad_hint:     { fr: '🎮 A : jouer · B : retour · START : réglages · SELECT + START en jeu : pause', en: '🎮 A: play · B: back · START: settings · SELECT + START in game: pause', es: '🎮 A: jugar · B: atrás · START: ajustes · SELECT + START en juego: pausa', de: '🎮 A: spielen · B: zurück · START: Einstellungen · SELECT + START im Spiel: Pause', it: '🎮 A: gioca · B: indietro · START: impostazioni · SELECT + START in gioco: pausa', pt: '🎮 A: jogar · B: voltar · START: ajustes · SELECT + START no jogo: pausa' },
    continue_btn: { fr: '▶ Continuer', en: '▶ Continue', es: '▶ Continuar', de: '▶ Weiterspielen', it: '▶ Continua', pt: '▶ Continuar' },
    resume_point: { fr: 'reprend là où tu t’es arrêté', en: 'picks up exactly where you left off', es: 'sigue justo donde lo dejaste', de: 'genau dort weiter, wo du aufgehört hast', it: 'riprende esattamente da dove eri', pt: 'continua exatamente de onde parou' },
    console_title:{ fr: '🖥 Mode console (PC)', en: '🖥 Console mode (PC)', es: '🖥 Modo consola (PC)', de: '🖥 Konsolenmodus (PC)', it: '🖥 Modalità console (PC)', pt: '🖥 Modo console (PC)' },
    console_startup:{ fr: 'Ouvrir Kartouch au démarrage de Windows', en: 'Open Kartouch when Windows starts', es: 'Abrir Kartouch al iniciar Windows', de: 'Kartouch beim Windows-Start öffnen', it: 'Apri Kartouch all’avvio di Windows', pt: 'Abrir o Kartouch ao iniciar o Windows' },
    console_full: { fr: 'Ouvrir en plein écran', en: 'Open in full screen', es: 'Abrir en pantalla completa', de: 'Im Vollbild öffnen', it: 'Apri a schermo intero', pt: 'Abrir em tela cheia' },
    console_desk: { fr: 'Raccourci Kartouch sur le bureau', en: 'Kartouch shortcut on the desktop', es: 'Acceso directo de Kartouch en el escritorio', de: 'Kartouch-Verknüpfung auf dem Desktop', it: 'Collegamento a Kartouch sul desktop', pt: 'Atalho do Kartouch na área de trabalho' },
    auto_update:  { fr: 'Installer les nouvelles versions toutes seules', en: 'Install new versions automatically', es: 'Instalar las nuevas versiones automáticamente', de: 'Neue Versionen automatisch installieren', it: 'Installa le nuove versioni da solo', pt: 'Instalar novas versões automaticamente' },
    pad_auto:     { fr: '🎮 Nouvelle manette réglée toute seule dans les émulateurs PC', en: '🎮 New controller set up automatically in the PC emulators', es: '🎮 Mando nuevo configurado solo en los emuladores de PC', de: '🎮 Neuer Controller automatisch in den PC-Emulatoren eingerichtet', it: '🎮 Nuovo controller configurato da solo negli emulatori PC', pt: '🎮 Novo controle configurado sozinho nos emuladores de PC' },
    account_friends:{ fr: '👤 Compte & amis', en: '👤 Account & friends', es: '👤 Cuenta y amigos', de: '👤 Konto & Freunde', it: '👤 Account e amici', pt: '👤 Conta e amigos' },
    err_ask:    { fr: 'Un problème est survenu. Envoyer un rapport <b>anonyme</b> pour aider à le corriger ? (version, appareil, console et message d’erreur ; jamais ton nom ni tes jeux)', en: 'Something went wrong. Send an <b>anonymous</b> report to help fix it? (version, device, console and error message; never your name or games)', es: 'Algo salió mal. ¿Enviar un informe <b>anónimo</b> para ayudar a corregirlo? (versión, dispositivo, consola y mensaje de error; nunca tu nombre ni tus juegos)', de: 'Etwas ist schiefgelaufen. <b>Anonymen</b> Bericht senden, um es zu beheben? (Version, Gerät, Konsole und Fehlermeldung; nie dein Name oder deine Spiele)', it: 'Qualcosa è andato storto. Inviare un rapporto <b>anonimo</b> per aiutare a correggerlo? (versione, dispositivo, console e messaggio di errore; mai il tuo nome né i tuoi giochi)', pt: 'Algo deu errado. Enviar um relatório <b>anônimo</b> para ajudar a corrigir? (versão, aparelho, console e mensagem de erro; nunca seu nome nem seus jogos)' },
    err_yes:    { fr: 'Oui, toujours', en: 'Yes, always', es: 'Sí, siempre', de: 'Ja, immer', it: 'Sì, sempre', pt: 'Sim, sempre' },
    err_no:     { fr: 'Non', en: 'No', es: 'No', de: 'Nein', it: 'No', pt: 'Não' },
    err_thanks: { fr: '✅ Merci ! Les rapports anonymes aideront à corriger Kartouch.', en: '✅ Thanks! Anonymous reports will help fix Kartouch.', es: '✅ ¡Gracias! Los informes anónimos ayudarán a corregir Kartouch.', de: '✅ Danke! Anonyme Berichte helfen, Kartouch zu verbessern.', it: '✅ Grazie! I rapporti anonimi aiuteranno a correggere Kartouch.', pt: '✅ Obrigado! Os relatórios anônimos vão ajudar a corrigir o Kartouch.' },
    err_never:  { fr: 'D’accord, aucun rapport ne sera envoyé (modifiable dans ⚙ Réglages).', en: 'OK, no reports will be sent (change it in ⚙ Settings).', es: 'Vale, no se enviará ningún informe (cámbialo en ⚙ Ajustes).', de: 'OK, es werden keine Berichte gesendet (änderbar in ⚙ Einstellungen).', it: 'Ok, nessun rapporto verrà inviato (modificabile in ⚙ Impostazioni).', pt: 'Ok, nenhum relatório será enviado (altere em ⚙ Ajustes).' },
    err_setting:{ fr: '🛠 Envoyer les rapports d’erreur anonymes', en: '🛠 Send anonymous error reports', es: '🛠 Enviar informes de error anónimos', de: '🛠 Anonyme Fehlerberichte senden', it: '🛠 Invia rapporti di errore anonimi', pt: '🛠 Enviar relatórios de erro anônimos' },
    // V119 — reprise sur tous les appareils
    device_pc:    { fr: 'ton PC', en: 'your PC', es: 'tu PC', de: 'deinem PC', it: 'il tuo PC', pt: 'seu PC' },
    device_phone: { fr: 'ton téléphone', en: 'your phone', es: 'tu teléfono', de: 'deinem Handy', it: 'il tuo telefono', pt: 'seu celular' },
    cloud_from:   { fr: 'Joué sur {where} · {ago}', en: 'Played on {where} · {ago}', es: 'Jugado en {where} · {ago}', de: 'Gespielt auf {where} · {ago}', it: 'Giocato su {where} · {ago}', pt: 'Jogado em {where} · {ago}' },
    cloud_resumed:{ fr: '↺ Partie reprise là où tu l’avais laissée sur {where}.', en: '↺ Picked up where you left off on {where}.', es: '↺ Partida retomada donde la dejaste en {where}.', de: '↺ Weitergespielt, wo du auf {where} aufgehört hast.', it: '↺ Partita ripresa da dove l’avevi lasciata su {where}.', pt: '↺ Partida retomada de onde você parou em {where}.' },
    cloud_sram:   { fr: '↺ Sauvegarde de {where} chargée : tu reprends à ton dernier point de sauvegarde dans le jeu.', en: '↺ Save from {where} loaded: you continue from your last in-game save.', es: '↺ Guardado de {where} cargado: sigues desde tu último guardado en el juego.', de: '↺ Spielstand von {where} geladen: weiter ab deinem letzten Speicherpunkt im Spiel.', it: '↺ Salvataggio di {where} caricato: riprendi dal tuo ultimo salvataggio nel gioco.', pt: '↺ Save de {where} carregado: você continua do último save no jogo.' },
    cloud_missing:{ fr: 'Ajoute ce jeu sur cet appareil pour continuer ta partie ici.', en: 'Add this game on this device to continue your game here.', es: 'Añade este juego en este dispositivo para seguir aquí.', de: 'Füge dieses Spiel auf diesem Gerät hinzu, um hier weiterzuspielen.', it: 'Aggiungi questo gioco su questo dispositivo per continuare qui.', pt: 'Adicione este jogo neste aparelho para continuar aqui.' },
    cloud_setting:{ fr: '☁ Reprendre mes parties sur tous mes appareils', en: '☁ Continue my games on all my devices', es: '☁ Continuar mis partidas en todos mis dispositivos', de: '☁ Meine Spiele auf allen Geräten fortsetzen', it: '☁ Continua le mie partite su tutti i miei dispositivi', pt: '☁ Continuar minhas partidas em todos os meus aparelhos' },
    ago_min:      { fr: 'il y a {n} min', en: '{n} min ago', es: 'hace {n} min', de: 'vor {n} Min.', it: '{n} min fa', pt: 'há {n} min' },
    ago_h:        { fr: 'il y a {n} h', en: '{n} h ago', es: 'hace {n} h', de: 'vor {n} Std.', it: '{n} h fa', pt: 'há {n} h' },
  };
  const KEY = 'kartouchLang';
  function detect(){
    try { const saved = localStorage.getItem(KEY); if (saved && LANGS[saved]) return saved; } catch (e) {}
    for (const l of (navigator.languages || [navigator.language || 'fr'])) { const c = String(l).slice(0, 2).toLowerCase(); if (LANGS[c]) return c; }
    return 'en';
  }
  const KT = {
    LANGS, lang: detect(),
    t(key, vars){ const e = S[key]; let s = e ? (e[KT.lang] || e.en || e.fr) : key; for (const [k, v] of Object.entries(vars || {})) s = s.split('{' + k + '}').join(v); return s; },
    setLang(l){ if (!LANGS[l]) return; KT.lang = l; try { localStorage.setItem(KEY, l); } catch (e) {} document.documentElement.lang = l; window.dispatchEvent(new CustomEvent('kartouch-lang', { detail: l })); },
    locale(){ return { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', it: 'it-IT', pt: 'pt-PT' }[KT.lang] || 'fr-FR'; },
    // Langue des menus d'EmulatorJS : français, sinon anglais (intégré, aucun fichier à charger).
    ejsLanguage(){ return KT.lang === 'fr' ? 'fr-FR' : 'en-US'; },
    STRINGS: S,
  };
  document.documentElement.lang = KT.lang;
  window.KT = KT;
})();
