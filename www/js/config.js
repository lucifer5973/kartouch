/* Kartouch — config.js : TOUS les réglages de publication au même endroit (chargé en premier). */
const APP_CONFIG = {
  // Nom affiché. Avant la publication : vérifier que « Kartouch » n’est pas une marque déposée (INPI / EUIPO)
  // (penser aussi à appName / appId dans capacitor.config.json).
  appName: 'Kartouch',
  version: '135',

  // false = version vendable : aucun cœur sous licence non commerciale (Snes9x, Genesis Plus GX,
  // SMS Plus…). La Super Nintendo passe sur bsnes ; Mega Drive / Master System / Game Gear sont retirées.
  // true = uniquement pour un usage personnel et gratuit.
  allowNonCommercialCores: false,

  // EmulatorJS : version figée (jamais « stable », qui change sans prévenir).
  // L'app utilise d'abord la copie locale www/emulatorjs/data/ (scripts/fetch-emulatorjs.js),
  // puis, à défaut, le CDN officiel sur cette version précise.
  emulatorjsVersion: '4.2.3',

  // Adresse publique du code source (obligatoire avec la licence GPL-3.0 avant publication).
  sourceUrl: 'https://github.com/lucifer5973/kartouch',

  // Adresse du serveur de vérification des achats (backend/server.js ; avec cloud/docker-compose.yml, c'est la
  // même adresse que cloudUrl). Vide = pas de vérification.
  purchaseVerifyUrl: '',

  // Serveur de jeu en streaming (cloud/manager, voir cloud/README.md), ex. 'https://cloud.mondomaine.fr'.
  // Vide = le joueur peut saisir l'adresse lui-même (bouton ☁ CLOUD). Accès : abonnement Kartouch Cloud ou clé.
  cloudUrl: '',

  // V102 — liste d'amis en ligne (Supabase, voir supabase/LISEZMOI.md). Ces deux valeurs sont publiques par
  // nature (la clé « anon » ne donne accès qu'aux fonctions prévues). Vides = bouton AMIS « bientôt disponible ».
  supabaseUrl: 'https://kuovufgoagsgvclaeufz.supabase.co',
  supabaseAnonKey: 'sb_publishable_8v0MzdEQGInzrTZwyZV19g_isNtkqSW'
};
