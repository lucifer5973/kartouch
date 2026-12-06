# Changelog

## V147
- Jeux sur clé USB : bouton « 💾 Clé USB ou dossier » sur l'accueil Android. Sur les télés sans sélecteur de dossier (Fire TV, Mi Box…), Kartouch lit directement les clés USB branchées (autorisation « Fichiers » demandée une fois). Rien n'est copié.
- Messages clairs : pas de clé branchée, autorisation refusée (où l'accorder), clé illisible (formater en FAT32 / exFAT).

## V146
- Android TV : Kartouch apparaît dans le lanceur de la télé (bannière 320×180), écran tactile facultatif.
- Télécommande et clavier : les flèches déplacent le cadre comme la croix de la manette, Entrée valide. Dans un champ de texte, les flèches restent au texte ; en jeu, elles restent au jeu.
- Touche Retour Android (téléphone, tablette, télécommande) : ferme d'abord la fenêtre ouverte, remet le filtre « Tous », puis seulement met l'appli en arrière-plan (au lieu de la quitter brutalement).

## V145
- Thèmes des fêtes, automatiques selon la date : Noël (1er–26 déc.), Nouvel An (27 déc.–3 janv.), Nouvel An lunaire, Saint-Valentin (10–14 févr.), Pâques (date calculée), Fête de la musique (21 juin), Halloween (24–31 oct.).
- Guirlande dessinée en pixels en haut de l'écran, flocons / confettis / cœurs / pétales / notes / feuilles sur l'accueil (jamais pendant une partie, rien avec « réduire les animations »), fond de la console aux couleurs de la fête et message à l'allumage (« Joyeux Noël ! »).
- Réglages → « Thème des fêtes » : automatique, désactivé, ou une fête au choix.

## V144
- Guide « 💾 Copier mes cartouches » sur l'accueil (et quand la bibliothèque est vide) : quel lecteur USB utiliser (GBxCart RW, GB Operator, Cart Reader), comment copier sa cartouche et sa sauvegarde, comment l'ajouter à Kartouch. Aucun lien vers des jeux. En 6 langues (texte du guide en français et en anglais).

## V143
- QR code du code ami : bouton « 📱 QR code » dans Amis. Ton ami le scanne avec l'appareil photo de son téléphone → page Kartouch avec le code → « Ouvrir dans Kartouch » (Android) ouvre Amis avec le code déjà rempli.
- Wizz entre amis (comme sur MSN) : bouton ⚡ Wizz dans la liste d'amis et dans la discussion. L'écran de l'ami tremble avec un petit son original. Un Wizz toutes les 15 s au plus vers le même ami, 30 par heure, rien si l'un a bloqué l'autre, pas de tremblement pour un Wizz de plus de 2 minutes, option « Recevoir les Wizz ».
- Serveur : relancer supabase/amis.sql dans Supabase (nouvelle table wizz, fonctions send_wizz / my_wizz).
- Générateur de QR code inclus (licence MIT, Kazuhiko Arase), aucun téléchargement.

## V142
- Amis : le code ami (et l'e-mail, le pseudo) n'est plus effacé pendant la saisie quand la liste se rafraîchit toute seule. Le champ se vide une fois la demande envoyée.
- Discussion : bulles lisibles avec le nouveau style (message reçu sur fond sombre, le mien en vert LCD).

## V141
- Connexion : seuls les boutons Google / Facebook activés sur le serveur sont affichés (plus d'erreur « provider is not enabled » en cliquant sur Facebook).

## V140
- Plein écran : les fenêtres (codes de triche, graphismes, menu manette, réglages, messages) s'affichent maintenant par-dessus le jeu au lieu de rester invisibles.

## V139
- Touches de jeu plus légères, style menu rétro : police pixel, sans fond ni bordure, discrètes au repos, curseur ▸ au survol. Même style pour Retour et ×3.

## V138
- Fond vivant derrière la console : dégradé coloré, halo et trame de points, assorti à chaque coloris (sarcelle, indigo, bleu, violet, ambre).

## V137 — Gâchettes discrètes
- Les gâchettes L/R de la portable horizontale ne dépassent plus comme deux barres au-dessus de la console : elles sont glissées derrière le boîtier, seul un fin bord arrondi reste visible (et s’enfonce toujours quand on appuie).

## V136 — Consoles plus sobres
- Boutons A/B/X/Y plus petits et plus discrets : plus de gros reflet brillant, juste un léger liseré.
- Étiquettes « MODÈLE … » retirées de toutes les consoles.

## V135 — Les petits détails des consoles
- Relief : reflets sur le plastique, ombres sous les boutons, vitre de la télé.
- Les boutons dessinés s’enfoncent pour de vrai quand on appuie sur la manette ou le clavier (croix, A, B, X, Y, L, R, Start, Select).
- Vis, rainures de prise en main, étiquette de modèle (KP-01, KP-02, KD-01, KT-14), gâchettes L/R sur la portable horizontale.
- Cinq coloris : olive, gris, crème, fumé transparent, rouge — bouton « 🎨 Coloris » dans la barre de jeu (choix gardé).

## V134 — Les trous du haut-parleur
- Chaque console dessinée montre maintenant les petits trous d’où sort le son : sous les boutons de la portable horizontale, en bas de la portable verticale et de la double écran, sur le panneau de la télé.

## V133 — La LED d’allumage et le son de la console
- Le son du jeu sort du « haut-parleur » de la console : petit son fin et mono pour les portables, un peu plus ample pour le double écran, son de télé plus rond avec une légère résonance de pièce. Sans cadre, le son repart en direct.
- Chaque console dessinée a sa LED : éteinte quand la console apparaît, elle s’allume en rouge (avec un petit halo) en même temps que l’écran.
- Elle clignote doucement quand le jeu est en pause (menu pause de la manette).
- Ajoutée aussi sur la console double écran et sur la télé (voyant d’alimentation).

## V132 — La console autour du jeu
- Au lancement d’un jeu, une console dessinée s’allume 2 secondes (« KARTOUCH » + nom du système), puis le jeu reste affiché dans son écran.
- Quatre consoles originales, choisies selon le fichier : portable verticale (Game Boy, Game Boy Color), portable horizontale (Game Boy Advance, Game Gear, Neo Geo Pocket, WonderSwan, Lynx), double écran (DS), télé rétro (toutes les consoles de salon). Aucune forme exacte ni logo de console réelle.
- Bouton « 🖼 Cadre » dans la barre de jeu pour enlever ou remettre la console (réglage gardé). Pas de cadre quand il rendrait le jeu trop petit (ex. télé sur téléphone en portrait).
- Lecteur intégré seulement : les émulateurs PC séparés (PS2, GameCube…) et l’appli Android ne sont pas concernés pour l’instant.

## V131 — Mode avancé au style « Écran de poche »
- Le mode avancé passe aussi en écran LCD vert olive : panneaux, boutons, statistiques, colonne de droite, fenêtres Premium et options. Plus aucun texte cyan illisible sur fond vert.
- L’écran de jeu reste sombre pour garder le contraste des jeux.

## V130 — Nouvelle identité « Écran de poche »
- La nouvelle interface ressemble à l’écran LCD vert olive d’une console portable, dans un boîtier gris foncé : fini le fond noir à néons cyan et violet.
- Titres et boutons en Pixelify Sans, texte en Atkinson Hyperlegible (très lisible) ; polices libres (SIL OFL) intégrées à l’appli, rien n’est chargé depuis Internet.
- Jaquettes teintées en vert LCD, contrastes vérifiés (texte au moins 4,5:1).
- Restylés : en-tête, accueil, réglages, menu pause, fenêtre Compte & amis, bulles de messages. Le mode avancé garde son ancien habillage.

## V129 — Connexion avec Google ou Facebook
- Fenêtre « Compte & amis » : boutons « Continuer avec Google » et « Continuer avec Facebook » (en plus de l’e-mail).
- Au premier passage, le joueur choisit seulement son pseudo ; son nom et son e-mail ne sont jamais montrés.
- PC : retour automatique dans Kartouch après la connexion. Android : la connexion s’ouvre dans le navigateur du téléphone puis revient dans Kartouch (lien com.kartouch.arcade://auth).
- À activer une fois dans Supabase (Google et Facebook) : voir docs/CONNEXION-GOOGLE-FACEBOOK.md.

## V128 — Interface entièrement traduite
- En anglais (et dans les autres langues), l’en-tête n’affiche plus de français : slogan, boutons Amis et Compte (avec le nombre d’amis en ligne et de demandes), message du Desktop Bridge, liens Confidentialité et Licences des réglages.

## V127 — Code source publié
- Adresse du code source public renseignée : https://github.com/lucifer5973/kartouch (écran « Licences et code source »).

## V126 — Licence GPL en ordre
- Texte officiel de la GNU GPL v3 ajouté (LICENSE, et www/LICENSE.txt lisible dans l'appli).
- Écran « Licences et code source » accessible depuis ⚙ Réglages de la nouvelle interface ; liens cliquables ; émulateurs PC téléchargés à part listés avec leur licence.
- Section « Code source et licence » dans le README. Reste à faire : publier le code et mettre son adresse dans js/config.js (sourceUrl).

## V125 — DuckStation n'est plus installé automatiquement
- Sa licence (CC BY-NC-ND 4.0) interdit l'usage commercial, et Kartouch propose Premium. Les jeux PS1 tournent dans Kartouch avec le cœur libre PCSX ReARMed, sans BIOS. DuckStation reste lancé si le joueur l'a installé lui-même (gros jeux PS1, préférence personnelle).

## V124 — 3DS et Wii U : seulement si tu installes l'émulateur toi-même
- Kartouch ne télécharge plus Azahar (3DS) ni Cemu (Wii U), et ne les propose plus (ni sur PC, ni sur Android, ni dans l'assistant). Raisons : consoles Nintendo récentes, jeux chiffrés, et l'émulation 3DS a déjà été arrêtée une fois (Citra, 2024).
- Si le joueur a installé l'un des deux lui-même, Kartouch le trouve et lance les jeux comme avant. Les copies déjà installées par une ancienne version continuent de marcher.
- Les badges 3DS et Wii U sont retirés de la liste des émulateurs PC.

## V123 — Jeux Wii à Wiimote couchée
- PokéPark Wii, New Super Mario Bros. Wii et Kirby's Adventure Wii se jouent avec la Wiimote seule tenue à l'horizontale : avec le Nunchuk branché par défaut, l'écran titre « Please press 2 » ne réagissait pas. Kartouch associe maintenant à ces jeux un profil « Wiimote couchée » sans Nunchuk : A = 2 (sauter / valider), X ou B = 1, croix et stick gauche = croix. Un profil choisi par le joueur pour un jeu n'est jamais remplacé.

## V122 — Pas d'offre qui ne marche pas
- L'offre payante « Kartouch Cloud » (9,99 € / mois) et le bouton « Jouer en cloud » sont cachés tant qu'aucun serveur de streaming n'est en service. Ils réapparaissent tout seuls dès qu'une adresse de serveur est mise dans config.js (cloudUrl).

## V121 — Plus solide
- Parties protégées : le navigateur est prié de ne jamais effacer la bibliothèque et les sauvegardes. Sur PC, chaque copie des sauvegardes part aussi dans le dossier de jeux permanent (« .kartouch\sauvegardes », une par jour, 14 jours). Une nouvelle version installée ailleurs les retrouve toute seule, et une copie presque vide n'écrase jamais une bonne.
- Rapports d'erreur anonymes, seulement avec ton accord (demandé une fois, à la première erreur ; réglable). Noms de jeux, chemins, e-mails et liens sont retirés avant l'envoi. 20 par heure maximum, gardés 90 jours.
- Corrigé : dans la nouvelle interface, aucun message de Kartouch ne s'affichait (zone cachée). Ils arrivent maintenant dans une bulle en bas de l'écran.
- Mode avancé entièrement en français (plus de « CLOSE », « CONTROLLER CENTER »…), ancien slogan JARVIS retiré, badge « INVITÉ » de l'ancien compte local retiré.
- Politique de confidentialité (www/confidentialite.html), lien dans ⚙ Réglages.
- Serveur Supabase mis à jour : reprise sur tous les appareils et rapports d'erreur en service.

## V120 — Tous les boutons vérifiés
- Mode avancé : bouton « ⌂ Nouvelle interface » bien visible (en haut et en tête du panneau de gauche) pour revenir à la nouvelle interface. Avant, il était caché.
- COMPTE ouvrait un ancien écran de profil local cassé (haut de la fenêtre hors de l'écran, impossible de la fermer, champs d'inscription affichés pendant la connexion). COMPTE ouvre maintenant le compte Kartouch en ligne : le même que pour les amis et la reprise sur tous les appareils.
- Réglages : « Compte » et « Amis » réunis en « 👤 Compte & amis ».
- Fenêtre du compte : champs alignés et pleine largeur.
- Téléphone : la fenêtre Graphismes ne déborde plus de l'écran, les en-têtes de fenêtres passent à la ligne.
- Vérification automatique : 126 boutons, 15 destinations et 18 fenêtres (test:buttons), plus un parcours de chaque bouton en mode simple, en mode avancé, sur téléphone et via le Desktop Bridge.

## V119 — Commence sur ton PC, continue sur ton téléphone
- Avec un compte Kartouch, ta partie te suit : quitte un jeu sur le PC, ouvre Kartouch sur le téléphone, « Continuer » reprend là où tu t'étais arrêté (et l'inverse).
- Même émulateur des deux côtés (GBA, Game Boy, SNES…) : reprise à la seconde près. Sinon : reprise depuis ta dernière sauvegarde faite dans le jeu.
- L'accueil affiche « Joué sur ton PC · il y a 5 min ». Si le jeu n'est pas encore sur cet appareil, Kartouch te propose de l'ajouter.
- Le jeu lui-même n'est jamais envoyé : seulement l'état de la partie et la sauvegarde, compressés. Chaque appareil reconnaît le jeu par son empreinte.
- Réglable : ⚙ Réglages → « Reprendre mes parties sur tous mes appareils ».
- Serveur : nouvelle partie dans supabase/amis.sql (à relancer une fois dans Supabase).
- Corrigé : l'accueil simple était invisible sur un écran de téléphone (hauteur nulle) ; mise en page adaptée aux petits écrans.

## V118 — Plus rien à faire à part jouer
- Tout à la manette : croix ou stick pour se déplacer, A pour jouer, B pour revenir, Y pour les favoris, START pour les réglages.
- En jeu : SELECT + START (ou le bouton central) maintenus → menu pause (Reprendre, Triche, Graphismes, Plein écran, Quitter le jeu).
- « Continuer » relance la dernière partie au point exact où tu l'as quittée, en un seul appui.
- Manette réglée toute seule dans les émulateurs PC dès qu'on la branche (les réglages faits à la main sont gardés).
- Mode console (PC) : raccourci Kartouch sur le bureau créé tout seul, option « Ouvrir au démarrage de Windows », option « Ouvrir en plein écran ».
- Mises à jour installées toutes seules (pas en pleine partie), désactivables dans les réglages.

## V117 — Accueil instantané
- Kartouch garde une copie légère de la liste des jeux : l'accueil s'affiche dès l'ouverture, sans attendre la bibliothèque du navigateur.
- Le rangement des anciennes bibliothèques (V116) se fait en arrière-plan, jeu par jeu, après l'affichage : il ne retarde plus le démarrage.

## V116 — Démarrage rapide
- La liste des jeux (noms, consoles, temps de jeu) est rangée à part des fichiers de jeux, qui ne sont lus qu'au lancement.
- L'accueil s'affiche tout de suite, même avec une grosse bibliothèque (25 jeux de 24 Mo : 3,3 s → 0,04 s).
- Les bibliothèques existantes sont migrées automatiquement, sans rien perdre.

## V115 — Quitter un jeu : instantané
- ⏹ Quitter ramène tout de suite à l'accueil : Kartouch fige la partie en quelques millisecondes (sauvegarde du
  jeu + point de reprise), coupe le son, puis range le reste en arrière-plan (temps de jeu, jaquette, fermeture
  de l'émulateur). Avant, tout se faisait pendant que le joueur attendait.
- Relancer un jeu juste après avoir quitté attend la fin du rangement : rien ne se mélange.
- Tests : scripts de test plus fiables (ils pouvaient écraser des réglages au rechargement de la page).

## V114 — Accueil simple et 6 langues
- Nouvel **accueil simple**, façon console :
  - grand bouton « + Ajouter un jeu » ;
  - carte **Continuer** (dernier jeu, temps de jeu, petite note « où j'en étais ») ;
  - tes jeux en grandes cartes, avec filtres par console et favoris.
- Menu **⚙ Réglages** : langue, manette, graphismes, amis, compte, bibliothèque complète, assistant.
  L'ancienne interface complète reste disponible : ⚙ Réglages → « Mode avancé ».
- Pendant la partie, une petite barre : Plein écran, Triche, Graphismes, Quitter.
- **Langues** : français, anglais, espagnol, allemand, italien, portugais. La langue de l'appareil est choisie
  automatiquement et peut être changée dans ⚙ Réglages (accueil, menus, aides en jeu). Le mode avancé reste en
  français pour l'instant.

## V113 — Vrais filtres rétro et jeux 3D en HD
- ◈ GRAPHICS → **Filtre rétro** : Aucun / TV rétro (lignes de balayage) / Lisse HQ. Vrais filtres de l'émulateur,
  appliqués au démarrage de chaque jeu (GBA, SNES, Mega Drive…).
- ◈ GRAPHICS → **Jeux 3D en HD** : d'origine, ×2, ×3, ×4.
  - Jeux qui tournent dans Kartouch (N64, PSP, PS1…) : Kartouch lit les réglages annoncés par le cœur et ne change
    que ceux qui existent.
  - Émulateurs PC : Dolphin (GameCube/Wii), PCSX2 (PS2), DuckStation (PS1), PPSSPP (PSP, version installée par
    Kartouch) : résolution écrite dans leurs réglages avant le lancement. Un réglage fait à la main dans
    l'émulateur n'est réécrit que si le niveau change dans Kartouch.
- Par défaut : image d'origine (rien ne change tant que le joueur ne choisit pas).

## V112 — Avance rapide : plus d'inversion
- ⏩ ×3 et Tab commandent la vitesse directement (marche / arrêt) : la vitesse ne s'inverse plus.
- Manette : **R2 maintenu** = avance rapide (comme L2 maintenu = rembobiner).
- Chaque partie démarre en vitesse normale.

## V111 — ⏪ Rembobiner et ⏩ Avance rapide
- PC : pastilles **⏪ RETOUR** (maintenir) et **⏩ ×3** en haut à gauche de l'écran de jeu, pendant la partie.
  Manette : **L2** maintenu = rembobiner, **R2** = avance rapide. Clavier : **Retour arrière** (maintenir) et **Tab**.
  Rappel des commandes au début de chaque partie.
- Android : Kartouch garde les 10 dernières secondes de la partie ; **L2** ou le menu ≡ → « ⏪ Rembobiner 5 s ».
  **R2** = avance rapide ×2.
- Rembobinage sur les consoles légères (GB, GBC, GBA, NES, SNES, Mega Drive, Master System, PC Engine, Atari,
  Neo Geo Pocket, WonderSwan, Virtual Boy). Sur N64, PS1, DS, PSP… : avance rapide seulement (le rembobinage y
  ralentirait le jeu, et L2/R2 y sont des boutons de jeu).
- Le « Game Center » utilise maintenant les vraies commandes d'EmulatorJS (avant : « commande non exposée »).

## V110 — Plus de cheats Rouge Feu FR (sans risque)
- 21 objets ×99 déposés dans le PC : Master Ball, Hyper Ball, Super Bonbon, Guérison, Potion Max, Rappel Max,
  Huile Max, PV Plus, Protéine, Fer, Carbone, Calcium, Zinc, PP Plus, PP Max, et les 6 pierres d'évolution.
- 32 Pokémon sauvages à rencontrer : starters, Pikachu, Évoli, Dracolosse, oiseaux légendaires, chiens légendaires,
  Mewtwo, Mew, Lugia, Ho-Oh, Celebi, Tyranocif…
- Même méthode que la V109 (codes vérifiés un par un) : uniquement le PC (non chiffré) et des correctifs du jeu.

## V109 — Cheats Rouge Feu FR reconstruits
- Les codes ont été décodés un par un : Rouge Feu déplace ses données de sauvegarde en mémoire, donc un code à
  adresse fixe écrivait au mauvais endroit (bugs, jeu figé). Kartouch reconstruit les codes au format GameShark,
  bloque les données à leur place (correctifs du code Master français) et n'écrit que quand elles y sont.
- Codes proposés : Super Bonbons ×99 et Master Ball ×99 (PC), tous les badges, rencontres Mew / Mewtwo / Ho-Oh /
  Celebi.
- Retirés : argent, Poké Balls, CT/CS, Pokédex national, expérience. L'argent et le sac sont chiffrés par le jeu :
  un code simple y écrit n'importe quoi.

## V108 — Cheats Rouge Feu FR : plus de jeu figé
- Le code Master n'est plus envoyé : l'émulateur applique les codes lui-même, et le Master figeait la partie dès
  qu'un code était activé (ex. « Argent à l'infini »).
- Nouveau bouton ⏹ TOUT DÉSACTIVER dans la fenêtre des cheats.

## V107 — Cheats Pokémon Rouge Feu version française
- Pokémon Rouge Feu **version française** : les cheats reviennent, avec des codes faits pour cette version
  (argent, Super Bonbons, Master Ball, Poké Balls, CT/CS, badges, expérience, Pokédex national, rencontres
  Mew / Mewtwo / Ho-Oh / Celebi). Le code Master est ajouté tout seul.
- Volontairement absents : « traverser les murs » et « pas de combats » (ce sont eux qui bloquaient les portes
  et les escaliers).
- Les autres versions du jeu ne reçoivent toujours aucun code automatique (« + AJOUTER » reste possible).

## V106 — Retrova devient Kartouch
- Nouveau nom : **Kartouch** (le nom « RETROVA » est déjà une marque enregistrée par une autre entreprise en
  Europe, dans les logiciels). Nouveau logo : même anneau néon, avec un K.
- Visuels refaits : icônes Android, icône et bannière Play Store, profil et bannière YouTube.
- Dossier des jeux : « Kartouch Jeux ». L'ancien dossier « Retrova Jeux » est vidé dedans tout seul au
  démarrage, sans rien écraser ; la bibliothèque retrouve tout.
- Comptes, amis, sauvegardes, réglages : rien ne change (gardés tels quels).
- Mises à jour : les fichiers Kartouch_Vxx.zip sont reconnus (et toujours Retrova_Vxx.zip / JARVIS_Vxx.zip).
- Android : identifiant de l'appli com.kartouch.arcade (définitif pour le Play Store). Une version de test déjà
  installée reste à part : la désinstaller après avoir récupéré ses sauvegardes.

## V105 — Appels vocaux entre amis
- 👥 AMIS → interrupteur **🎙 Appels vocaux** (le joueur confirme avoir 16 ans ou plus ; désactivé par défaut).
- 📞 à côté d'un ami en ligne qui a aussi activé la voix : ça sonne chez lui (sonnerie + bandeau
  « Décrocher / Refuser »), appel manqué après 45 s.
- Pendant l'appel : bandeau en haut avec durée, 🔇 couper son micro, 📞 raccrocher, 🚫 bloquer (raccroche aussi).
  On peut continuer à jouer pendant qu'on parle.
- La voix va directement d'un joueur à l'autre (WebRTC) : rien n'est enregistré ni stocké sur le serveur,
  qui sert seulement à mettre les deux joueurs en relation. Seulement entre amis, jamais avec un joueur bloqué.
- Android : autorisation micro ajoutée (demandée au premier appel seulement).
- Limite connue : sur certains réseaux très fermés (certaines 4G, réseaux d'entreprise), l'appel peut ne pas se
  connecter ; Retrova l'indique clairement.
- Serveur Supabase mis à jour (vérifié : rien n'est accessible sans être connecté).
- Tests : vrai appel WebRTC entre deux navigateurs, de bout en bout.

## V104 — Messages entre amis et recommandations de jeux
- 👥 AMIS → 💬 à côté de chaque ami : discussion privée, pastille « 💬 N » sur le bouton AMIS et notification
  à chaque nouveau message.
- 🎮 dans la discussion : recommander un jeu de sa bibliothèque (nom + console, « ✅ marche sur Retrova »).
  Aucun fichier de jeu n'est jamais envoyé.
- Protections : seulement entre amis ; liens, e-mails et numéros de téléphone refusés ; liste d'insultes filtrée ;
  15 messages par minute au plus ; messages effacés après 30 jours ; ⚠ signaler un message (copie gardée pour
  la modération, dans Supabase → Table Editor → reports) ; 🚫 bloquer / débloquer.
- Serveur Supabase mis à jour (vérifié : rien n'est accessible sans être connecté).

## V103 — Liste d'amis activée
- Retrova est branché sur son serveur d'amis Supabase (Europe) : le bouton 👥 AMIS permet maintenant de créer
  son compte en ligne, de partager son code ami et d'ajouter des amis pour de vrai.
- Vérifié sur le serveur : un visiteur non connecté n'a accès à rien ; pas de confirmation par e-mail à l'inscription.

## V102 — Liste d'amis en ligne
- Nouveau bouton **👥 AMIS** en haut : compte en ligne (pseudo, e-mail, mot de passe), **code ami** à partager,
  demandes d'ami à accepter ou refuser, liste d'amis avec **en ligne / à quoi il joue**, et **réactions**
  (👍 🔥 🎮 😂 👏 🏆). Pas de messages écrits : rien à modérer.
- Chacun peut cacher à quoi il joue, retirer un ami et supprimer son compte en ligne (tout est effacé).
- Serveur : Supabase gratuit. `supabase/amis.sql` crée tout ; les joueurs n'ont aucun accès direct aux données,
  seulement à leurs amis. Guide d'activation : `supabase/LISEZMOI.md`. Tant que l'adresse du serveur n'est pas
  dans `config.js`, le bouton affiche « bientôt disponible ».
- Tests : le SQL est testé sur un vrai PostgreSQL, et deux Retrova deviennent amis de bout en bout.

## V101 — Pokémon Rouge Feu : portes et escaliers débloqués
- Retrova donnait à EmulatorJS une liste de codes de triche Rouge Feu faits pour la **version américaine** (BPRE).
  Sur une autre version (ex. française BPRF), ces codes écrivent au mauvais endroit : le jeu se fige à l'escalier
  ou on ne peut plus passer les portes (surtout « Traverser les murs », qui empêche toute entrée dans un bâtiment).
- Retrova lit maintenant le vrai code du jeu dans la ROM : les codes ne sont proposés que pour la bonne version,
  et le panneau CHEATS explique pourquoi quand ils ne le sont pas.
- Un code resté coché dans le menu d'EmulatorJS lors d'une ancienne partie est décoché au lancement.

## V100 — Un seul dossier de jeux pour toutes les versions
- Les jeux ne sont plus rangés dans le dossier de la version (Retrova_V99\games), mais dans un dossier
  permanent, le même pour toutes les versions : **C:\Users\<toi>\Retrova Jeux** (ou **<disque>:\Retrova Jeux**
  si Retrova est sur un SSD ou une clé). Retrova n'y efface jamais rien tout seul.
- Au démarrage, les jeux restés dans les anciennes versions posées à côté (Retrova_Vxx, JARVIS_Vxx) y sont rangés,
  avec le même chemin : les jeux « introuvables » de la bibliothèque se relancent. Rien n'est jamais écrasé ;
  un petit fichier « OU SONT MES JEUX.txt » dans l'ancien dossier indique le nouvel emplacement.
- Réglages → Téléchargements : le dossier de tes jeux est affiché, avec un bouton 📂 OUVRIR.
- Même dossier pour le bridge de secours (desktop-bridge.ps1).

## V99 — Retrouver le fichier d'un jeu
- Bibliothèque et accueil : bouton **📂** sur les jeux rangés sur le PC → l'Explorateur s'ouvre sur leur dossier,
  le fichier déjà sélectionné.
- Jeux gardés dans le navigateur (ajoutés avec LOAD ROM) : bouton **💾** pour récupérer une copie du fichier
  dans les Téléchargements.
- Quand un jeu téléchargé est rangé automatiquement, le message dit maintenant qu'il a été **déplacé**, d'où et
  vers quel dossier, avec un bouton **📂 OÙ EST-IL ?** (message affiché 25 s).

## V98 — Recommencer un jeu du début
- Nouveau bouton **⟲** sur les jeux (accueil et bibliothèque) : le jeu repart du début, comme une cartouche neuve.
- L'ancienne partie n'est jamais effacée : Retrova la met de côté (3 au maximum par jeu) et le bouton **↩**
  la remet en place.
- Les états sauvegardés à la main et les autres jeux ne sont pas touchés.
- Jeux lancés dans un émulateur PC ou une app Android : Retrova explique de choisir « Nouvelle partie » dans le jeu
  (ces émulateurs gèrent leurs sauvegardes eux-mêmes).

## V97 — Jeux dans Retrova : plus d'interruption en pleine partie, écran à la bonne taille
- La jaquette automatique n'est plus capturée en pleine partie (au bout de 20 s, souvent pile au premier
  escalier ou à la première porte) : elle est prise quand le joueur quitte le jeu ou la fenêtre.
- L'image du jeu suit la taille de la zone de jeu : elle n'est plus trop grande ni coupée quand l'accueil,
  les panneaux ou le fond de jaquettes changent la place disponible.

## V96 — Wii : Nunchuk retirable en pleine partie
- **PC (Dolphin)** : certains jeux Wii demandent de retirer le Nunchuk (« Remove the extension controller »,
  ex. Mario & Sonic aux Jeux Olympiques, Kirby's Return to Dreamland). Avec la manette : **Select (−) + clic du
  stick gauche** retire le Nunchuk, le même geste le remet. Plus besoin d'ouvrir les réglages de Dolphin.
- Les manettes déjà réglées par une ancienne version de Retrova sont mises à jour toutes seules au prochain jeu Wii
  (jamais par-dessus des réglages faits à la main).
- Le message de lancement d'un jeu Wii rappelle ce geste.

## V95 — PS2 sans BIOS : plus de fenêtre « Ne répond pas »
- **PC** : quand Play! (PS2 sans BIOS) se fige en démarrant un jeu trop lourd (ex. Gran Turismo 4), Retrova le
  repère : s'il ne répond plus pendant 30 s d'affilée dans les 3 premières minutes, il est fermé tout seul.
- L'interface explique alors que ce jeu ne marche pas encore sans BIOS, avec un bouton **💾 IMPORTER LE BIOS DE MA PS2** :
  le joueur choisit le BIOS copié depuis **sa** console, et le jeu se relance ensuite avec PCSX2. Retrova ne fournit aucun BIOS.
- Détection indépendante de la langue de Windows. Nouveau test automatique (Play! figé simulé).

## V94 — Retrova 100 % hors ligne
- **PC** : la copie locale d'EmulatorJS (le moteur des consoles qui tournent dans la fenêtre Retrova) se télécharge
  **toute seule** en arrière-plan au premier lancement. Ensuite, tout marche sans Internet. Sans connexion, Retrova
  réessaie au lancement suivant ; l'assistant d'installation montre l'état et un bouton « Télécharger maintenant ».
- **Android** : EmulatorJS est inclus dans l'APK, en version **allégée** : seuls les émulateurs de secours des consoles
  qui n'ont pas leur émulateur intégré sont gardés, sans les variantes inutiles sur téléphone. L'appli ne grossit
  que de ce qui sert vraiment.
- Ce qui demande toujours Internet : sauvegarde cloud, achat du Premium, premier téléchargement d'un émulateur.
- Tests : téléchargement automatique sur PC (simulé), allègement de l'APK.

## V93 — 12 nouvelles consoles, sur PC et Android
Toutes avec des émulateurs sous licence libre (usage commercial autorisé) :

| Console | Sur PC | Sur Android | Émulateur (licence) |
|---|---|---|---|
| Mega Drive / Genesis | ClownMDEmu, installé tout seul | intégré | ClownMDEmu (AGPL-3.0) |
| Master System / Game Gear / SG-1000 | Gearsystem, installé tout seul | intégré | Gearsystem (GPL-3.0) |
| Sega Saturn | dans Retrova | intégré | Yabause (GPL-2.0) |
| PC Engine / TurboGrafx-16 | dans Retrova | intégré | Beetle PCE (GPL-2.0) |
| Atari 2600 | dans Retrova | intégré | Stella (GPL-2.0) |
| Atari 7800 | dans Retrova | intégré | ProSystem (GPL-2.0) |
| Neo Geo Pocket / Color | dans Retrova | intégré | Beetle NeoPop (GPL-2.0) |
| WonderSwan / Color | dans Retrova | intégré | Beetle Cygne (GPL-2.0) |
| Virtual Boy | dans Retrova | intégré | Beetle VB (GPL-2.0) |
| DOS | dans Retrova | intégré | DOSBox Pure (GPL-2.0) |
| Amiga | dans Retrova | intégré | PUAE (GPL-2.0) |
| Commodore 64 | dans Retrova | intégré | VICE (GPL-2.0) |

- Saturn reconnue par le contenu du disque (.cue + .bin, .iso).
- Jeux DOS : le .zip du jeu, tel quel (Retrova repère le programme .exe / .com / .bat).
- Accueil, sélecteur de fichiers, téléchargements automatiques et tableau « Quelle console sur quel appareil ? »
  mis à jour. Sur Android, une console dont l'émulateur n'est pas encore dans l'appli indique « Mets l'appli à jour ».
- Android : chaque `build-android` ajoute maintenant les émulateurs **manquants** (les nouvelles consoles) sans
  retélécharger ceux déjà présents, et affiche « OK », « déjà présent » ou « indisponible » pour chacun.
  L'APK grossit d'environ 30 à 50 Mo.
- Tests : reconnaissance des 12 consoles, Saturn, DOS, routage Android.

## V92 — Quelle console sur quel appareil
- Le lien sous « SUPPORTED SYSTEMS » devient **« ℹ Quelle console sur quel appareil ? »**.
- Sur téléphone et tablette, le tableau des consoles a une colonne **« Cet appareil »** avec l'état réel :
  ✅ Prêt (intégré), ✅ Dolphin installé, **⬇ Installer …** (bouton vers le Play Store) ou ❌ Pas sur téléphone.
- PS2, GameCube / Wii et 3DS : « appareil puissant conseillé ».
- PS2 sur téléphone : précision que ARMSX2 exige le BIOS de ta PS2.

## V91 — Rapport d'analyse plus clair
- L'analyse affichait « Retrova V50 » : elle affiche maintenant la vraie version.
- « Emulator : INDISPONIBLE » faisait croire à une panne. L'émulateur intégré ne se charge qu'au lancement d'un jeu :
  la ligne indique maintenant « EN ATTENTE » sur PC, et « Lecteur de jeux Android : OK » sur téléphone et tablette.

## V90 — Décompression plus rapide et qui ne s'interrompt plus
- **Pourcentage en direct** pendant la décompression d'un jeu .zip sur Android (« Décompression 42 % »).
- **L'écran reste allumé** pendant la décompression : la tablette ne se met plus en veille au milieu.
- **Plus rapide** : lecture et écriture par blocs de 1 Mo, et les fichiers inutiles du zip (textes, images,
  PDF…) sont ignorés.
- Vérification de la place libre plus juste (1,5 × la taille du zip au lieu de 2 ×), avec la place nécessaire
  affichée si elle manque.
- Rappel : la décompression ne se fait qu'**une fois par jeu**. Ensuite, le jeu se relance depuis la bibliothèque
  sans attendre.

## V89 — Le tactile de la DS fonctionne sur Android
- **Bug corrigé** (vu sur tablette : le menu de l'écran du bas ne réagissait pas au doigt) : l'émulateur DS
  (melonDS) attendait une souris. Retrova le règle maintenant en mode « Touch » au lancement : le doigt pilote
  le stylet, comme sur une vraie DS. Même réglage que Lemuroid, qui utilise le même moteur.
- Réglage appliqué sans risque : si le moteur change, le jeu se lance quand même.

## V88 — Plein écran sur téléphone et tablette
- L'interface Retrova occupe maintenant **tout l'écran** sur Android : la barre d'état (heure, batterie) et les
  boutons Android du bas sont cachés. Un glissement depuis le bord de l'écran les fait réapparaître un instant.
- Le plein écran revient tout seul en sortant d'un jeu, d'une autre appli ou du sélecteur de fichiers.
- Réglages : « Plein écran sur téléphone et tablette » (activé ; visible seulement sur Android).

## V87 — Écran tactile de la DS libéré sur Android
- **Bug corrigé** (vu sur téléphone) : en mode DS, les touches SELECT et START étaient en bas au centre, pile sur
  l'écran tactile de la DS, et captaient les touchers. Pour la DS, elles passent en haut, à gauche et à droite.
  L'écran du bas reçoit maintenant tous les touchers (le doigt sert de stylet).
- Les autres consoles gardent la disposition habituelle.

## V86 — Le lecteur Android démarre enfin
- **Bug corrigé grâce au rapport de plantage de la V83** : en ouvrant un jeu, l'appli se fermait
  (NullPointerException dans hideSystemBars). Le lecteur voulait cacher les barres d'Android (heure, batterie)
  avant que sa fenêtre existe. Il crée maintenant la fenêtre d'abord, recache les barres une fois l'écran affiché,
  et ne peut plus planter pour ça.
- Tests : vérification de cette correction.

## V85 — Tester Android sur PC, en fluide
- Nouveau : **build-android-pc-test.bat**. Il fabrique `Retrova-Android-PC-test.apk` avec, en plus, les émulateurs
  faits pour le processeur du PC (x86_64). Dans le téléphone virtuel d'Android Studio, les jeux tournent alors à
  pleine vitesse, au lieu de « traduire » en continu les émulateurs prévus pour les téléphones (ARM).
- Si le téléphone virtuel est allumé, Retrova s'y installe tout seul à la fin de la fabrication.
- build-android.bat (version pour vrai téléphone) retire ces émulateurs PC : l'APK reste léger.

## V84 — Le fond de Retrova, ce sont tes jeux
- **Mur de jaquettes** : le fond de l'interface montre les jaquettes des 12 jeux joués le plus récemment, qui défilent
  doucement derrière des panneaux en verre dépoli. Il change tout seul à chaque partie.
- **Jaquettes sur les cartes** « Jeux récents » et « Favoris », et en miniature dans la bibliothèque.
- Deux façons d'avoir une jaquette :
  - bouton **🖼** sur un jeu : choisis une image (photo de ta boîte de jeu, ou n'importe quelle image) ;
  - **automatique** : après 20 s de jeu, Retrova garde une capture de l'écran du jeu (jeux lancés dans la fenêtre
    Retrova). Une image que tu as choisie n'est jamais remplacée.
  Retrova ne télécharge aucune image sur Internet.
- Réglages : « Fond : jaquettes des jeux joués récemment » (activé ; décoche pour revenir au fond normal).
- Animation coupée si « réduire les animations » est activé, et en pause pendant le jeu.
- Tests : mur de jaquettes, image choisie protégée, réglage marche/arrêt.

## V83 — Rapport de plantage sur Android
- Si l'appli se ferme toute seule, Retrova note la cause et l'affiche **au lancement suivant** (« Retrova s'est fermé
  la dernière fois. Cause : … »), pour pouvoir l'envoyer sans câble ni options développeur. Pratique aussi pour tes testeurs.
- Le lecteur de jeux intégré qui n'arrive pas à démarrer affiche maintenant la raison au lieu de fermer l'appli.
- Tests : résumé du rapport à sa vraie cause.

## V82 — Zips lus en entier sur tous les téléphones
- **Bug corrigé** (vu sur ton téléphone : « Corrupted zip: can't find end of central directory ») : certains
  téléphones ne donnent pas la taille du fichier choisi. Retrova la croyait nulle et ne lisait rien. Il lit maintenant
  le fichier jusqu'au bout, et demande sa taille au fichier lui-même.
- Zip abîmé ou faux zip (.7z / .rar renommé) : explication en français et marche à suivre, au lieu du message anglais.
- Tests : fichier de taille inconnue lu en entier ; message en français.

## V81 — « Erreur ZIP » corrigée pour de bon
- L'outil qui ouvre les .zip (JSZip 3.10.1, licence MIT) est maintenant **fourni avec Retrova** : il n'est plus
  téléchargé sur Internet à chaque lancement. Les zips s'ouvrent même hors ligne, sur PC comme sur téléphone.
- Avec un APK plus ancien que la V80 (sans décompression par le téléphone), Retrova passe par ce chemin de secours
  au lieu d'afficher « Erreur ZIP ».
- Tests : support ZIP chargé avec Internet coupé ; ancien APK → chemin de secours.

## V80 — Jeux en .zip sur Android
- **Bug corrigé** (vu sur ton téléphone) : lancer une ROM en .zip affichait « Erreur ZIP ». Le téléphone décompresse
  maintenant lui-même l'archive, **sans Internet**, puis le jeu part dans le lecteur Retrova intégré (plus rapide).
- Décompression faite une seule fois par jeu : les lancements suivants sont immédiats.
- Protégé contre les archives piégées (aucun fichier écrit hors du dossier de Retrova, 4 Go et 200 fichiers au plus,
  place libre vérifiée avant).
- Zip abîmé : message clair. Jeu pour une app externe (GameCube, PS2…) : Retrova te dit de décompresser le zip
  avec l'app Fichiers, car ces apps ne peuvent pas lire les fichiers internes de Retrova.
- Tests : décompression compilée et testée en Java, routage des zips sur Android.

## V79 — L'application Android se fabrique du premier coup
- **Corrections validées sur ton PC** (l'APK Retrova-Android.apk a été fabriqué avec succès) intégrées pour de bon :
  - lecteur de jeux Android adapté à LibretroDroid 0.13.2 (sauvegarde rapide, reprise de partie, sauvegardes de jeu) ;
  - achats Premium adaptés à Google Play Billing 9.1.0.
  Une mise à jour automatique de Retrova ne peut donc plus remettre l'ancien code qui ne compilait pas.
- `build-android.bat` trouve Java 21 tout seul : celui d'Android Studio, ou Temurin / Microsoft / Zulu installé à part,
  quelle que soit sa version exacte. Un vieux Java (ex. Java 17 dans JAVA_HOME) ne bloque plus : il est ignoré.
- Tests : vérifient que ces corrections restent en place.

## V78 — Les gros jeux DS restent dans Retrova
- **Bug corrigé** (vu sur ta vidéo) : un jeu DS de 128 Mo ou plus (ex. Pokémon HeartGold / SoulSilver, 128 Mo pile) était
  envoyé à melonDS, l'émulateur PC externe, où rien ne s'affichait. Les jeux DS jusqu'à 512 Mo (tous les jeux DS)
  tournent maintenant dans Retrova, comme les autres. melonDS seulement si tu coches « DS avec melonDS » dans ⚙.
- Un jeu DS déjà rangé dans ta bibliothèque comme « melonDS » se relance dans Retrova ; son entrée est convertie
  (temps de jeu et favori gardés).
- Gros jeux DS gardés dans la bibliothèque (jusqu'à 512 Mo), et ajoutés correctement depuis les téléchargements.

## V77 — Identité visuelle Retrova
- **Icône de l'application Android** : signe Retrova (anneau + R, cyan → violet) sur fond bleu nuit, dans toutes les
  tailles d'écran, avec l'icône « adaptative » d'Android (ronde, carrée… selon le téléphone).
- **Écran de démarrage Retrova** (portrait et paysage) à l'ouverture de l'appli.
- Installés tout seuls dans le projet Android par `build-android.bat` (via `scripts/patch-android.js`).
- **Visuels prêts à l'emploi** dans `assets/brand/` : icône Play Store 512 × 512, bannière Play Store 1024 × 500,
  photo de profil YouTube 800 × 800, bannière YouTube 2560 × 1440 (contenu dans la zone visible sur tous les écrans),
  logo vectoriel `retrova-logo.svg`.
- Tous refaits à partir d'un seul dessin : `npm run brand` (`scripts/make-brand.js`).
- Tests : préparation du projet Android (identifiant, plugins, icônes, écran de démarrage, relançable sans doublon).

## V76 — J.A.R.V.I.S. devient Retrova, et une interface plus belle
- **Nouveau nom : Retrova** (« J.A.R.V.I.S. » est le nom de l'IA d'Iron Man, une marque Marvel/Disney : risqué sur le
  Play Store). Tous les textes visibles sont renommés (interface, messages, fenêtres, scripts, guides). Identifiant
  Android : `com.retrova.arcade` (avant la première publication, donc sans conséquence).
- Rien ne casse chez toi : réglages, sauvegardes, bibliothèque et dossiers gardent leurs noms internes ;
  `start-jarvis-pc.bat` reste le fichier de lancement.
- **Mises à jour** : `Retrova_Vxx.zip` est reconnu par la mise à jour automatique, comme les anciens `JARVIS_Vxx.zip`.
- **Interface « néon futuriste amélioré »** : logo Retrova (anneau et R en dégradé cyan → violet), fond bleu nuit,
  panneaux en verre, boutons arrondis avec halo, bouton LOAD ROM et Premium mis en valeur, icône d'onglet.
- **Cartes de jeux aux couleurs de leur console** (tranche lumineuse + sigle GBA, PSP, DS, PS2… en filigrane),
  bouton ▶ JOUER en dégradé. Titres en Bahnschrift (police de Windows).
- Toujours lisible en 1366 × 768 ; contour visible au clavier ; animation du logo désactivée si « réduire les animations ».

## V75 — ⏹ QUITTER LE JEU : le jeu s'arrête vraiment
- Nouveau bouton **⏹ QUITTER LE JEU** (panneau de gauche, actif seulement pendant une partie dans JARVIS).
- Avant l'arrêt : sauvegarde du jeu, point de reprise (« CONTINUER ») et temps de jeu enregistrés.
- Arrêt complet : émulateur fermé, **son du jeu coupé** (il pouvait continuer après l'arrêt ou en changeant de jeu),
  sortie du plein écran, retour à l'accueil. Le son est aussi coupé en changeant de jeu et en quittant depuis le menu
  d'EmulatorJS.
- Les sons de l'interface JARVIS ne sont pas touchés.
- Écrans de 1366 × 768 : le panneau de gauche tient toujours en entier.

## V74 — Préparation Android : l'application se fabrique en un double-clic
- **`build-android.bat`** : vérifie Node.js (portable si besoin), le Java et le SDK d'Android Studio, crée et prépare
  le projet Android, télécharge les émulateurs intégrés, fabrique **`JARVIS-Android.apk`** et l'installe tout seul si
  un téléphone est branché en USB. Chaque échec dit quoi faire ; tout est noté dans `android-build.log`.
- **`docs/ANDROID.md`** : guide pas à pas (Android Studio, fabrication, installation sur le téléphone, 10 tests).
- Préparation du projet plus robuste : dépôt JitPack ajouté aussi quand Capacitor le déclare dans `settings.gradle`,
  nom exact de la bibliothèque LibretroDroid (`com.github.Swordfish90:LibretroDroid`), relançable sans doublon.
- Code Java des plugins vérifié ici (aucune erreur de syntaxe) ; la compilation complète se fera sur ton PC.

## V73 — Boutons et liens vérifiés un par un
- **◈ GRAPHICS ouvrait la fenêtre Premium** au lieu des réglages graphiques : la fenêtre GRAPHICS s'ouvre maintenant
  pour tout le monde. Gratuit : ORIGINAL, PIXEL PERFECT, agrandissement, mode de rendu, scanlines. Premium (★, cadenas) :
  couleurs, netteté, contraste, saturation, luminosité, SHARP HD / VIVID / CINEMA. Un clic sur un réglage verrouillé
  explique et propose Premium. Rappel : ces réglages touchent les jeux qui tournent dans JARVIS, pas les émulateurs PC.
- **⌘ CHEATS ne s'affichait pas** (fenêtre dessinée sous l'écran, invisible) : un morceau de code JavaScript avait été
  collé par erreur au milieu des styles depuis la V36 et cassait le style de cette fenêtre. Corrigé.
- Ce code (empêcher les flèches / Espace de faire défiler la page pendant une partie) est remis à sa place et marche enfin.
- Liens aux couleurs de JARVIS (« ℹ toutes les consoles » était en bleu par défaut).
- Nouveau test : chacun des 15 boutons du panneau ouvre sa propre fenêtre, visible à l'écran et au premier plan.

## V72 — Une manette pour tous les émulateurs
- **JARVIS règle ta manette tout seul** (disposition Xbox / XInput) dans **PCSX2 (PS2)**, **DuckStation (PS1)** et
  **Dolphin (GameCube et Wii)** : plus besoin d'ouvrir leurs menus de configuration.
- Réglage automatique au premier lancement de chaque émulateur. Les autres réglages (BIOS, dossiers, graphismes)
  ne sont jamais touchés.
- **1 à 4 joueurs** : 🎮 CONTROLLER → « Joueurs » → « 🎮 RÉGLER MA MANETTE PARTOUT ». Manettes 2 à 4 branchées
  dans Dolphin (GameCube : ports 1-4 ; Wii : Wiimotes 1-4), manette 2 en PS1 / PS2.
- Wii : Wiimote + Nunchuk (stick gauche = Nunchuk, stick droit = pointeur, RB = secouer, RT = B, LT = Z, LB = C).
- Tes réglages faits à la main ne sont jamais écrasés tout seuls (ni ceux faits avant la V72) ; seul le bouton
  « RÉGLER PARTOUT » les remplace.
- La fenêtre 🎮 CONTROLLER montre l'état de chaque émulateur : réglée par JARVIS, reconnaît la manette toute seule
  (PPSSPP, Play!, Flycast, Vita3K, xemu, melonDS), ou à régler une fois soi-même (Cemu, Azahar, RPCS3, Xenia).
- Desktop Bridge 5.1. Tests : 11 tests de configuration + le parcours dans l'interface.

## V71 — Ce que tu télécharges arrive tout seul dans JARVIS
- **Jeux téléchargés ajoutés tout seuls** : JARVIS surveille le dossier Téléchargements de Windows (même déplacé),
  le dossier choisi dans Chrome / Edge / Brave (ex. ton SSD) et son dossier « JEUX A AJOUTER ». Un jeu terminé
  est reconnu par son contenu, **déplacé dans games\ de JARVIS** et ajouté à la bibliothèque, avec une
  notification « ▶ JOUER ». Les .cue sont déplacés avec leurs pistes .bin ; les .zip / .7z de jeux sont décompressés.
- **Rien d'autre n'est touché** : programmes, documents, BIOS .bin, .iso qui ne sont pas des jeux, archives contenant
  un programme, téléchargements en cours. Les jeux déjà présents avant la V71 sont proposés une fois (« LES AJOUTER » / « NON »).
- **Mises à jour de JARVIS sans dézipper** : un fichier `JARVIS_Vxx.zip` plus récent téléchargé est proposé
  (« ⬆ INSTALLER »). JARVIS le vérifie, installe les nouveaux fichiers sur place et redémarre tout seul. Jeux,
  émulateurs, sauvegardes et moteur Node ne sont jamais remplacés ; l'ancienne version est gardée dans `_backup\`.
- Jeu PS1 sans BIOS relancé depuis la bibliothèque : joué dans JARVIS (au lieu de DuckStation sans BIOS).
- Réglages ⚙ CONFORT → 📥 TÉLÉCHARGEMENTS : option « Ajouter tout seul les jeux téléchargés », dossiers surveillés,
  bouton « JEUX A AJOUTER ».
- Desktop Bridge 5.0 (api 5). Le bridge PowerShell de secours n'a pas ces fonctions.
- Tests : 14 tests du tri des téléchargements et des mises à jour, plus le parcours réel dans l'interface
  (jeu GBA et PSP ajoutés, .iso non-jeu et BIOS laissés en place, mise à jour V99 installée et redémarrage).

## V70 — PS2 sans BIOS avec Play!
- **Jeux PS2 jouables sans BIOS** : si aucun BIOS PS2 n'est installé, JARVIS lance le jeu avec **Play!**
  (émulateur PS2 libre, licence BSD, qui imite lui-même le BIOS : aucun fichier de Sony nécessaire).
- **Installé tout seul** depuis le site officiel (purei.org) : dernière version stable trouvée automatiquement,
  programme d'installation officiel lancé en silencieux dans `engines\play\` (Windows peut demander l'autorisation).
  Version connue de secours si le fichier de la nouvelle version n'est pas encore en ligne.
- Lancement en plein écran (`--fullscreen --disc`), comme les autres émulateurs PC.
- **Bascule automatique** : dès que le joueur importe le BIOS de sa PS2, ses jeux passent sur PCSX2 (plus
  compatible), y compris ceux lancés avant avec Play! depuis la bibliothèque.
- Message clair après le lancement : mode sans BIOS, tous les jeux ne marchent pas, comment passer sur PCSX2.
- Réglage ⚙ CONFORT « PS2 sans BIOS avec Play! » (activé par défaut ; décoché = JARVIS demande le BIOS).
- Fenêtres ℹ CONSOLES (état « Prêt (Play!, sans BIOS) ») et 📋 JEUX JOUABLES (lien vers la liste de Play!) mises à jour.
- Tests : installation de Play! (dernière version, secours, installeur silencieux), lancement sans BIOS, option
  décochée → demande de BIOS, bascule vers PCSX2 après import du BIOS.

## V69 — JARVIS sur un SSD externe (mode portable)
- **Émulateurs installés par JARVIS en mode portable** : réglages, sauvegardes, cartes mémoire et BIOS sont
  rangés à côté de l'émulateur, dans le dossier JARVIS, au lieu de Documents / AppData. Méthodes officielles :
  `portable.ini` (PCSX2), `portable.txt` (DuckStation, Dolphin), dossier `user` (Azahar), dossier
  `portable` (Cemu), pas de `installed.txt` (PPSSPP, memstick à côté). melonDS, xemu et RPCS3 le sont déjà.
- **Reprise des données existantes** : le BIOS, les cartes mémoire et les sauvegardes déjà présents dans
  Documents sont recopiés à côté de l'émulateur. L'original n'est pas touché.
- **Import du BIOS** : rangé à côté de PCSX2 ou de DuckStation, donc sur le SSD.
- **Sauvegardes des jeux joués dans JARVIS** (GBA, DS, NES…) : copiées automatiquement dans `saves\` du dossier
  JARVIS (toutes les 5 min, quand tu quittes la fenêtre, à la demande). Les réglages et la bibliothèque
  sont copiés aussi. Sur un autre PC :
  - si JARVIS n'y a encore rien, il reprend ces sauvegardes tout seul ;
  - sinon, il propose de charger celles du SSD ou de garder celles du PC.
- ⚙ SETTINGS → « Sauvegardes (SSD) » : copier maintenant, charger depuis le dossier, date de la dernière copie.
- Tests : 158 vérifications, dont une sauvegarde DS restaurée à l'octet près sur un « autre PC ».

## V68 — panneau de gauche entièrement visible
- Corrigé : les derniers boutons du panneau de gauche (ℹ CONSOLES, 📋 JEUX JOUABLES) étaient coupés sur les
  écrans de portable.
  - FULLSCREEN, RESTART, CHEATS et GRAPHICS sont maintenant deux par ligne.
  - Les textes des boutons ne passent plus à la ligne, les espacements sont réduits sur les écrans peu hauts.
  - Sur un écran encore plus petit, le panneau défile au lieu de couper.
- Icônes CONTROLLER (🎮) et DIAGNOSTICS (✚) lisibles : le symbole « ⌁ » s'affichait « ~ ».
- « Supported systems » à jour (PS2, GameCube, Wii, Dreamcast, 3DS), avec un lien vers ℹ CONSOLES.
- Tests : 153 vérifications, dont une qui contrôle que tous les boutons sont visibles en 1366 × 768.

## V67 — liste des jeux PS2 jouables
- Nouveau bouton **📋 JEUX JOUABLES**. C'est la liste réelle des jeux PS2 qui fonctionnent, tirée de la base
  officielle de PCSX2 (`GameIndex.yaml`, environ 11 000 versions de jeux). Chaque version a une note :
  Parfait, Jouable, En jeu, Menus, Intro, Ne démarre pas ou Non testé. La fenêtre propose un résumé,
  une recherche par nom ou numéro de série, des filtres et le bouton « Mettre à jour ».
- **Tes jeux PS2** : le numéro de série est lu sur le disque, et chaque jeu chargé apparaît avec son état réel.
- **Au lancement d'un jeu PS2**, JARVIS affiche sa compatibilité (« 📋 Compatibilité PCSX2 (SLUS-21231) :
  Jouable »), avec un avertissement s'il ne fonctionne pas encore correctement.
- Source : le fichier livré avec PCSX2 s'il est installé, sinon celui du dépôt officiel (copie gardée 7 jours).
  Ça marche aussi sur téléphone.
- Lien depuis la fenêtre ℹ CONSOLES. Tests : 152 vérifications.

## V66 — fenêtre « Ce que JARVIS peut faire »
- Nouveau bouton **ℹ CONSOLES**, aussi dans l'assistant 🧭 et dans le message « BIOS requis ». Pour chaque
  console : où le jeu tourne (PC, téléphone), ce qu'il faut fournir (rien, BIOS de ta console, clés,
  firmware officiel gratuit, fichiers système), formats acceptés, remarques. Sur PC, une colonne **Ton PC**
  donne l'état réel : prêt, s'installera tout seul, BIOS à ajouter.
- **PS1 sans BIOS** : même les gros jeux restent dans JARVIS, dont le cœur n'a pas besoin de BIOS.
  Avant, au-delà de 128 Mo, JARVIS passait par DuckStation, qui exige un BIOS. DuckStation n'est utilisé
  que si tu as le BIOS PS1.
- Tests : 148 vérifications.

## V65 — BIOS installé et réglé par JARVIS
- **Jeu PS2 (ou PS1 sur DuckStation) sans BIOS** : au lieu d'ouvrir l'émulateur sur un écran d'erreur, JARVIS
  affiche **💾 CHOISIR LE BIOS DE MA PS2**. Le fichier choisi est vérifié (taille et signature ROMDIR pour
  la PS2, 512 Ko et signature Sony pour la PS1), puis copié dans le bon dossier. PCSX2 est réglé tout seul
  (BIOS sélectionné, assistant de premier lancement passé) et le jeu se lance.
- Assistant de configuration : bouton **💾 IMPORTER MON BIOS** sur les lignes « BIOS manquant ».
- Toujours aucun BIOS téléchargé par JARVIS : c'est un logiciel protégé de Sony. Le joueur utilise celui
  copié depuis sa propre console.
- Tests : 145 vérifications, dont le parcours complet (jeu PS2 → choix du BIOS → PCSX2 réglé → jeu lancé)
  et le refus d'un fichier qui n'est pas un BIOS.

## V64 — manettes
- ⌁ CONTROLLER détecte la manette en direct, sans avoir à rouvrir la fenêtre.
- Sans manette, le message explique quoi faire : cliquer dans JARVIS puis appuyer sur A (les navigateurs ne
  montrent une manette qu'après un appui), fermer Steam, essayer en USB, vérifier sur un testeur en ligne.
- Message « 🎮 Manette connectée » dès que le navigateur la voit.
- Tests : 139 vérifications.

## V63 — la DS reste dans JARVIS, en « mode fluide »
- Par défaut, les jeux DS restent **dans la fenêtre JARVIS**. melonDS, dans une fenêtre à part, devient une
  option : ⚙ SETTINGS → Confort → « DS avec melonDS (fenêtre à part) », décochée par défaut.
- **Mode fluide DS** (activé par défaut) : le cœur n'affiche qu'une image sur deux (`desmume_frameskip` = 1) et
  coupe l'effet de contours 3D. Le jeu garde sa vitesse normale, mais l'ordinateur a beaucoup moins d'images
  à dessiner : le son, calculé en même temps, saccade beaucoup moins. Décochable si l'image paraît moins fluide.
- Tests : 138 vérifications.

## V62 — DS sur PC avec melonDS : son sans saccades
- Les jeux DS sur PC passent maintenant par **melonDS**, le vrai émulateur DS pour Windows. Il est installé
  tout seul depuis son GitHub officiel au premier jeu, puis lancé en plein écran (`-f`). Pas de BIOS
  nécessaire, et l'écran tactile se commande à la souris.
- Réglage **DS sur PC avec melonDS** (⚙ SETTINGS → Confort), activé par défaut. Décoché, ou si
  l'installation échoue, le jeu tourne dans le navigateur comme avant.
- Assistant de configuration : ligne Nintendo DS. Le cloud accepte aussi le moteur `melonds`.
- Tests : 136 vérifications, dont l'installation automatique de melonDS et le lancement d'un jeu DS
  depuis l'interface.

## V61 — plus d'écran blanc avec « Continuer »
- Corrigé : après le passage à DeSmuME 2015 (V60), « Continuer » rechargeait un point de reprise créé par
  l'ancien cœur DS, et le jeu restait sur un écran blanc. Un état sauvegardé ne marche qu'avec le cœur qui
  l'a créé : chaque état (reprise et slots 1 à 10) retient maintenant son cœur. Un état d'un autre cœur
  n'est plus chargé : le jeu démarre normalement, avec un message clair.
- Tests : 134 vérifications.

## V60 — son plus stable pendant le jeu
- **DS dans le navigateur : cœur DeSmuME 2015**, plus léger que DeSmuME, au lieu de « desmume ».
  Le stylet reste en mode tactile, avec les mêmes options. Sur Android, rien ne change : melonDS intégré.
- **Moins d'interruptions pendant la partie.** Le point de reprise (copie complète de l'état du jeu, qui
  fige le jeu un instant et coupe le son) passe d'une fois par minute à toutes les 5 minutes. Il est
  aussi enregistré quand tu quittes la fenêtre, changes de jeu ou fermes JARVIS.
- **HUD au repos pendant le jeu** : animations en pause et flou d'arrière-plan coupé. Les réglages
  graphiques ne sont plus recalculés à chaque petite modification de l'interface d'EmulatorJS.
- Tests : 133 vérifications.

## V59 — Nintendo DS : le stylet tombe au bon endroit
- Corrigé : sur PC, le clic sur l'écran tactile de la DS tombait à côté de la souris. Le cœur DeSmuME
  utilisait par défaut un pointeur « souris » relatif, avec son propre curseur qui se décale. JARVIS règle
  maintenant `desmume_pointer_type` sur `touch` : position absolue, le stylet suit exactement la vraie souris.
  L'option est appliquée au démarrage, même si d'anciens réglages EmulatorJS étaient enregistrés.
- Le verrouillage du pointeur (qui cache la souris) est désactivé pour les jeux DS.
- Tests : 132 vérifications.

## V58 — émulateurs PC en plein écran
- PPSSPP, PCSX2, DuckStation et Dolphin s'ouvrent directement en plein écran, avec les options officielles
  de chacun. Le jeu prend tout l'écran comme sur une console. Avec PPSSPP, Échap quitte et ramène à JARVIS.
- Réglage **Émulateurs PC en plein écran** (⚙ SETTINGS → Confort), activé par défaut.
- Les autres émulateurs (Cemu, xemu, Xenia, RPCS3, Vita3K, Azahar, Flycast) gardent leur lancement actuel :
  options plein écran non vérifiées, donc pas ajoutées pour ne rien casser.
- Tests : 131 vérifications.

## V57 — le joueur ne télécharge plus aucun émulateur (PC)
- **Installation automatique des émulateurs PC.** Quand un jeu demande un émulateur absent, JARVIS
  télécharge tout seul la dernière version Windows officielle et la décompresse dans `engines\<id>\`, avec
  une barre de progression, puis lance le jeu. Ça couvre les 11 émulateurs PC : PPSSPP, PCSX2, DuckStation,
  Dolphin, Flycast, Cemu, xemu, Xenia, Vita3K, Azahar et RPCS3.
  - Sources : sites et dépôts GitHub officiels uniquement, en HTTPS, avec une liste blanche d'hôtes à
    chaque redirection.
  - Archives : liens symboliques supprimés, aucune sortie du dossier possible.
  - Mise à jour : les dossiers `bios`, réglages et cartes mémoire déjà présents sont conservés.
  - Fichiers `.7z` : outil officiel 7zr.exe. Bibliothèques Visual C++ installées si elles manquent.
- **Node.js portable installé tout seul** au premier lancement de `start-jarvis-pc.bat` s'il manque (≈ 30 Mo
  dans `runtime\`, archive vérifiée par SHA-256, rien d'installé dans Windows). Le bridge PowerShell reste
  en secours.
- Assistant : bouton **⬇ INSTALLER** par console (« rien à faire : il s'installera au premier jeu »).
- L'émulateur est aussi trouvé quand il est rangé dans un sous-dossier de `engines\<id>\`.
- Inchangé, pour des raisons légales : JARVIS ne télécharge jamais de BIOS ni de jeu. La PS2 et la Xbox
  demandent toujours le BIOS de la console du joueur.
- Tests : 129 vérifications, dont l'installation complète de xemu depuis l'interface (faux site officiel)
  et 13 tests de sécurité de l'installeur.

## V56 — un modèle qui rapporte : abonnement JARVIS Cloud
- **Abonnement JARVIS Cloud séparé** (`jarvis_cloud_monthly`, 9,99 € par mois, 20 h de jeu), présenté dans la
  fenêtre Premium. Premium (2,99 €, annuel, à vie) ne donne plus accès au cloud : le serveur se paie chaque mois.
- **Heures de jeu contrôlées par le serveur.** Seul le temps de jeu compte : ni l'envoi, ni le démarrage.
  Les heures reviennent à chaque renouvellement et sont enregistrées sur le disque. La partie s'arrête quand
  elles sont épuisées.
  Dans l'app : heures restantes dans la barre de jeu et dans ☁ CLOUD, alerte à 5 minutes, offre affichée quand
  il n'y a plus d'heures.
- Clés d'accès avec forfait (`nom:clé:heures`) pour les testeurs ; `ADMIN_KEY` + `GET /api/admin/stats` :
  parties, heures par joueur, nombre d'abonnés.
- Google Play : « Restaurer mes achats » récupère Premium **et** Cloud (le plugin renvoie tous les achats actifs).
- **Test sur PC** : `start-cloud-pc.bat` + `cloud/docker-compose.local.yml` (Docker Desktop).
- **Mise en ligne** : `cloud/docker-compose.yml` complet. Il était absent de la V55. Il comprend le
  gestionnaire, la vérification des achats et Caddy (HTTPS), le tout sur un seul domaine.
  Image : fins de ligne Windows neutralisées. `set-app-name.js` met aussi à jour le serveur.
- **`docs/MISE-EN-LIGNE.md`** : guide de A à Z (modèle économique chiffré, test PC, Play Console, serveur,
  test fermé, pilotage des coûts).
- Tests : 109 vérifications (dont 32 pour le serveur cloud), 95 boutons et 15 fenêtres.

## V55 — JARVIS Cloud : les émulateurs tournent sur un serveur
- **☁ JOUER EN CLOUD** : proposé quand l'appareil n'a pas l'émulateur d'une console prise en charge
  (PS2, GameCube/Wii, PSP, PS1, Dreamcast, N64, DS…). Le jeu est envoyé avec sa progression (PC : flux du
  navigateur ; Android : envoi natif depuis le fichier, sans passer par la mémoire), puis l'image s'affiche en
  plein écran dans JARVIS. **✕ QUITTER** arrête la partie et efface le jeu du serveur.
- Bouton **☁ CLOUD** : adresse du serveur, clé d'accès, test, envoi du BIOS de sa console (espace privé).
- Accès : clé d'accès, ou abonnement Premium (le jeton Google Play est maintenant conservé et vérifié par le serveur).
- `cloud/emulators` : image Docker (Selkies + RetroArch, PCSX2, Dolphin ; uniquement des licences commerciales).
- `cloud/manager` : gestionnaire sans dépendance — un conteneur jetable par partie (jeu en lecture seule, réseau
  sans Internet, ressources limitées), adresse de jeu secrète, une partie par joueur, capacité maximale,
  arrêt après inactivité, nettoyage au démarrage. `docker-compose.yml` + Caddy (HTTPS automatique).
- `backend/google-play.js` : vérification des achats partagée entre le backend et le gestionnaire cloud.
- Tests : 98 vérifications (23 pour le gestionnaire contre un faux Docker, une partie cloud complète dans
  l'interface) ; 93 boutons et 15 fenêtres vérifiés. Corrigé grâce aux tests : le ✕ de la fenêtre Cloud ne
  fermait rien.

## V54.1 — vérification de tous les boutons
- Les 86 boutons et 14 fenêtres ont été cliqués un par un (nouveau test : `npm run test:buttons`) :
  aucune erreur JavaScript. Corrections :
  - **RÉINITIALISER** (réglages) rechargeait la page sans prévenir, en coupant la partie en cours :
    demande maintenant confirmation et enregistre un point de reprise avant.
  - **CONTINUER / JOUER** sur un jeu PC : message immédiat pendant les 4 s de vérification du lancement.
  - **ENREGISTRER** un code de triche incomplet : message au lieu de ne rien faire.
  - **RESTART** et **☆ FAVORI** sans jeu en cours : le bouton affiche « AUCUN JEU EN COURS ».
  - **Échap** ferme désormais toutes les fenêtres (avant : seulement Cheats, Graphics et Premium).
  - Messages d'achat sur PC : plus de mention d'une version iOS qui n'existe pas.
  - Bouton « Importer une ROM » de l'accueil vide : plus d'identifiant en double.

## V54
- **Assistant de configuration** (s'ouvre au premier lancement, puis 🧭 CONFIGURER sur l'accueil ou 🧭 ASSISTANT
  dans POWER ENGINES). Pour chaque console : émulateur trouvé ou non, BIOS présent ou non (PCSX2, DuckStation),
  fichiers xemu, EmulatorJS installé localement. Boutons d'action : télécharger, ouvrir l'émulateur une fois pour le
  configurer, ouvrir (et créer) le dossier BIOS, ouvrir le dossier engines. Version Android : cœurs intégrés,
  apps externes, BIOS importés, liens Play Store.
- **« Continuer » en un clic** : tuile en haut de l'accueil pour la dernière partie.
  Navigateur : point de reprise silencieux (emplacement 9) toutes les minutes, en arrière-plan et avant de changer
  de jeu ; « Continuer » le recharge, « Jouer » démarre toujours normalement.
  Lecteur Android : point de reprise à chaque sortie, rechargé par « Continuer ».
  Émulateurs PC et apps externes : « Continuer » relance le jeu.
- Bridge : routes /setup, /open-engine, /open-folder (Node et PowerShell).
- Tests : 70 vérifications (assistant, point de reprise, tuile Continuer).

## V53.1
- **Corrigé : sélection de plusieurs fichiers ignorée.** D'anciennes surcouches (V13, V20) ne transmettaient que le
  premier fichier : un `.cue` + `.bin` sélectionnés ensemble donnaient toujours « a besoin de … .bin ».
- **Corrigé : aucun jeu n'était ajouté à la bibliothèque** après un lancement (le résultat du lancement était perdu
  par la même surcouche).
- **PCSX2 et DuckStation ne sont plus lancés avec `-batch`** : avec cette option, l'émulateur se fermait tout seul
  en cas de problème (BIOS non configuré…), et rien ne semblait se passer.
- **Émulateur fermé aussitôt = message clair** : le bridge surveille 4 secondes après le lancement et explique quoi faire.
- Tests : l'interface est maintenant testée exactement comme l'utilisateur l'ouvre (via le bridge), avec sélection
  multiple, ajout en bibliothèque et émulateur qui se ferme (60 vérifications).

## V53
- **EmulatorJS figé en 4.2.3** et installable dans l'app (`scripts/fetch-emulatorjs.js`) : fonctionne hors ligne,
  et une mise à jour du CDN « stable » ne peut plus casser l'app. Repli sur le CDN, même version.
- **Version vendable** : cœurs non commerciaux retirés (SNES → bsnes ; Mega Drive / Master System / Game Gear désactivés),
  réglable dans `www/js/config.js`.
- **Code découpé** en 10 fichiers `www/js/*.js` (comportement identique, vérifié par les tests).
- **Kit de tests** `npm test` (54 vérifications : code, identification, bridge, serveur d’achats, Android, navigateur réel).
- **Profil facultatif** : plus d'écran de connexion obligatoire au démarrage.
- **Premium honnête** : Graphics Core et thèmes de couleur du HUD réellement réservés à Premium ;
  suppression de « Pas de publicité » et des identifiants techniques affichés.
- **Vérification des achats** côté serveur (`backend/server.js`, API Google Play) ; le plugin renvoie le jeton d'achat.
- **Écran Licences** (Réglages → 📜 LICENCES), `scripts/fetch-license.js`, `scripts/set-app-name.js`
  (le paquet Java Android suit désormais l'appId).
- Lecteur Android : **avance rapide ×2**.
- Projet : README unique, ce changelog, anciennes notes dans `docs/historique/`, dépôt git.

## V52.2
- Corrigé « Unsupported data type » (EmulatorJS reçoit de nouveau une URL, comme documenté).
## V52.1
- Corrigé « detectedSystem is not defined » et le plantage d'un message d'erreur côté PC.
## V52
- Android : lecteur intégré (LibretroDroid + cœurs libretro dans l'APK) pour PSP, PS1, N64, DS, Dreamcast, GBA, GB, NES, SNES.
## V51
- Android : lanceur d'émulateurs installés (PPSSPP, Dolphin, NetherSX2, DuckStation…), sélecteur de fichiers Android, ajout d'un dossier de jeux.
## V50
- PC : tous les gros jeux vers l'émulateur PC (11 émulateurs), identification par le contenu, copie unique dans `games\`,
  lots multi-fichiers, ZIP/7z décompressés par le PC, panneau POWER ENGINES fonctionnel.
## V49
- Faille de sécurité du Desktop Bridge corrigée (n'importe quel site pouvait lancer un programme), jeton, anti DNS-rebinding,
  détection PSP corrigée, nettoyage des fichiers temporaires, bridge PowerShell réparé.

## Versions antérieures (résumé)
V19 Billing · V22 Feature Suite · V24 relance de jeu · V25/V27 sauvegardes d'état · V29 Ultimate Gaming · V30 comptes ·
V33 ROM fix · V34 performances · V36 contrôles · V37 stabilité · V38 multi-console · V39 multi-engine · V40 bibliothèque ·
V43 chargement · V44/V46/V47 PSP et ISO natifs · V48 routage natif. Détails : `docs/historique/`.
