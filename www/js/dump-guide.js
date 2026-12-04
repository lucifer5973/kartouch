// V144 — Guide « Copier mes cartouches » : comment transformer ses propres cartouches en fichiers
// avec un lecteur USB, puis les ajouter à Kartouch. Aucun lien vers des jeux, aucun téléchargement.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TXT = {
    fr: {
      title: '💾 Copier mes cartouches',
      intro: 'Kartouch ne fournit aucun jeu. Pour jouer à tes jeux, tu copies tes propres cartouches avec un petit lecteur USB, puis tu ajoutes le fichier à Kartouch.',
      s1: '1. Ce qu’il te faut',
      s1l: [
        '<b>Un lecteur de cartouches USB</b>, par exemple : <b>GBxCart RW</b> (Game Boy, Game Boy Color, Game Boy Advance, avec des adaptateurs pour d’autres consoles), <b>GB Operator</b> (Game Boy, Game Boy Color, Game Boy Advance) ou <b>Cart Reader</b> (open source, beaucoup de consoles à cartouche).',
        '<b>Jeux sur disque</b> (PlayStation 1 et 2) : le lecteur CD/DVD d’un PC suffit souvent, avec un logiciel qui crée une image du disque.'
      ],
      s2: '2. Copier la cartouche',
      s2l: [
        'Branche le lecteur en USB et insère ta cartouche.',
        'Ouvre le logiciel du lecteur (pour le GBxCart RW : <b>FlashGBX</b>, gratuit et open source).',
        'Choisis « lire la ROM » (« Backup ROM ») et enregistre le fichier sur ton PC.',
        'Copie aussi ta sauvegarde (« Backup Save ») et garde-la en lieu sûr : la pile des vieilles cartouches finit par s’user.'
      ],
      s3: '3. L’ajouter à Kartouch',
      s3l: [
        'Appuie sur <b>« Ajouter un jeu »</b> et choisis le fichier : Kartouch reconnaît la console tout seul.',
        'Sur PC, tu peux aussi le déposer dans le dossier <b>« Jeux à ajouter »</b> (Réglages → Téléchargements).'
      ],
      soon: '🔌 Bientôt : brancher un GBxCart RW et copier la cartouche directement depuis Kartouch.',
      law: 'Fais une copie de <b>tes propres jeux</b>, pour toi seul. Ne partage pas ces fichiers et ne télécharge pas de jeux sur Internet, même si tu possèdes la cartouche. Les noms de produits cités appartiennent à leurs propriétaires ; Kartouch n’est lié à aucun fabricant.',
      close: '✕ Fermer'
    },
    en: {
      title: '💾 Copy my cartridges',
      intro: 'Kartouch doesn’t provide any games. To play your games, copy your own cartridges with a small USB reader, then add the file to Kartouch.',
      s1: '1. What you need',
      s1l: [
        '<b>A USB cartridge reader</b>, for example: <b>GBxCart RW</b> (Game Boy, Game Boy Color, Game Boy Advance, with adapters for other consoles), <b>GB Operator</b> (Game Boy, Game Boy Color, Game Boy Advance) or <b>Cart Reader</b> (open source, many cartridge consoles).',
        '<b>Disc games</b> (PlayStation 1 and 2): a PC CD/DVD drive is often enough, with software that creates a disc image.'
      ],
      s2: '2. Copy the cartridge',
      s2l: [
        'Plug the reader into USB and insert your cartridge.',
        'Open the reader’s software (for the GBxCart RW: <b>FlashGBX</b>, free and open source).',
        'Choose “Backup ROM” and save the file on your PC.',
        'Also back up your save (“Backup Save”) and keep it safe: old cartridge batteries eventually run out.'
      ],
      s3: '3. Add it to Kartouch',
      s3l: [
        'Tap <b>“Add a game”</b> and pick the file: Kartouch detects the console by itself.',
        'On PC, you can also drop it in the <b>“Games to add”</b> folder (Settings → Downloads).'
      ],
      soon: '🔌 Coming soon: plug in a GBxCart RW and copy the cartridge straight from Kartouch.',
      law: 'Copy <b>your own games</b>, for yourself only. Don’t share these files and don’t download games from the internet, even if you own the cartridge. Product names belong to their owners; Kartouch isn’t affiliated with any manufacturer.',
      close: '✕ Close'
    }
  };
  const lang = () => { const l = (window.KT && KT.lang) || 'fr'; return TXT[l] ? l : 'en'; };
  function ensure() {
    let m = $('dumpModal'); if (m) return m;
    m = document.createElement('div'); m.id = 'dumpModal'; m.className = 'feature-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'dumpTitle');
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-dump-close]')) close(); });
    document.body.appendChild(m); return m;
  }
  function open() {
    const T = TXT[lang()], m = ensure();
    const ul = l => '<ol class="dump-list">' + l.map(x => `<li>${x}</li>`).join('') + '</ol>';
    m.innerHTML = `<div class="feature-box" style="max-width:720px"><div class="feature-head"><span id="dumpTitle">${esc(T.title)}</span><button type="button" data-dump-close>${esc(T.close)}</button></div>
      <div class="feature-card dump-guide" style="line-height:1.55">
        <p>${esc(T.intro)}</p>
        <h3>${esc(T.s1)}</h3>${ul(T.s1l)}
        <h3>${esc(T.s2)}</h3>${ul(T.s2l)}
        <h3>${esc(T.s3)}</h3>${ul(T.s3l)}
        <p class="dump-soon"><b>${esc(T.soon)}</b></p>
        <p class="friend-small" style="opacity:.85">${T.law}</p>
      </div></div>`;
    m.classList.add('open');
    m.querySelector('[data-dump-close]')?.focus();
  }
  function close() { $('dumpModal')?.classList.remove('open'); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('dumpModal')?.classList.contains('open')) close(); });
  window.KARTOUCH_DUMP = { open, close, texts: TXT };
})();
