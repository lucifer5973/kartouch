# Kartouch Retro Arcade — V69

Frontend d'émulation au style « Kartouch » : bibliothèque de jeux, interface HUD, et lancement de chaque
jeu dans le bon émulateur. **Aucun jeu ni BIOS n'est fourni** : l'utilisateur charge ses propres copies.

Licence : **GPL-3.0** (obligatoire, car l'app intègre EmulatorJS, LibretroDroid et des cœurs libretro GPL).

## Téléchargements et mises à jour (V71)
Un jeu téléchargé (Téléchargements, dossier choisi dans le navigateur, ou `JEUX A AJOUTER`) est rangé tout seul
dans `games\` et ajouté à la bibliothèque. Un `JARVIS_Vxx.zip` plus récent téléchargé est proposé à l'installation :
Kartouch se met à jour sur place et redémarre (ancienne version dans `_backup\`).

## Où tourne quoi
| Console | Navigateur / PC | Téléphone Android |
|---|---|---|
| GB, GBC, GBA, NES, SNES, N64 | EmulatorJS (intégré) | lecteur intégré (cœurs libretro) |
| DS | EmulatorJS en mode fluide (option : melonDS dans une fenêtre à part) | lecteur intégré (melonDS) |
| PS1 | EmulatorJS ; DuckStation sur PC si le joueur l’a installé (gros jeux) | lecteur intégré (PCSX ReARMed) |
| PSP | PPSSPP sur PC | lecteur intégré (PPSSPP) |
| PS2 | sur PC : Play! sans BIOS (installé tout seul), PCSX2 dès que le joueur importe le BIOS de sa PS2 | app ARMSX2 / NetherSX2, ou cœur ARMSX2 en option |
| GameCube / Wii | Dolphin sur PC | app Dolphin |
| Dreamcast | Flycast sur PC | lecteur intégré (Flycast) |
| Xbox, Xbox 360, Vita | xemu, Xenia, Vita3K sur PC | Vita : app externe ; le reste : PC uniquement |
| Wii U, 3DS | Non fournis : lancés si le joueur a installé Cemu ou Azahar lui-même | Idem (app installée par le joueur) |
| Mega Drive, Master System, Game Gear | désactivés (cœurs à licence non commerciale) | — |

La console est reconnue en lisant le contenu du fichier (ISO, BIN, CHD, PBP…), pas son nom.

**Jeu en cloud.** Quand l'appareil n'a pas l'émulateur (ex. : PS2 ou GameCube sur téléphone),
Kartouch propose **☁ JOUER EN CLOUD** : le jeu part sur ton serveur Kartouch Cloud, l'émulateur y tourne et l'image
revient en streaming. Le joueur n'installe rien. Accès : abonnement **Kartouch Cloud** (9,99 € par mois, 20 h) ou
clé d'accès. Serveur : [`cloud/README.md`](cloud/README.md).

**Sur un SSD externe.** Copie le dossier Kartouch entier sur le SSD et lance `start-jarvis-pc.bat` depuis le SSD.
Les jeux (`games\`), les émulateurs (`engines\`, en mode portable avec leurs réglages, sauvegardes et BIOS),
le moteur (`runtime\`) et les sauvegardes des jeux joués dans Kartouch (`saves\`) restent sur le SSD.

**Publier et gagner de l'argent : [`docs/MISE-EN-LIGNE.md`](docs/MISE-EN-LIGNE.md)** (guide de A à Z).

## Démarrer
### PC (Windows)
1. `node scripts/fetch-emulatorjs.js` (une fois) : installe EmulatorJS 4.2.3 dans l'app.
2. Double-clic sur `start-jarvis-pc.bat` → l'interface s'ouvre sur `http://127.0.0.1:17839/app`.
3. **Émulateurs PC : rien à faire.** Au premier jeu d'une console, Kartouch télécharge l'émulateur officiel
   et l'installe dans `engines\<nom>\` (`engine-installer.js`). Un émulateur déjà installé sur le PC, ou
   déclaré dans `engines.json`, est utilisé en priorité. Premier lancement : Node.js portable (≈ 30 Mo)
   s'installe tout seul dans `runtime\` s'il n'est pas sur le PC.
   Les gros jeux sont copiés une fois dans `games\` puis relancés instantanément.

### Android
`powershell -ExecutionPolicy Bypass -File scripts\setup-android.ps1`
(projet Capacitor, plugins, lecteur intégré, cœurs libretro, Google Play Billing). Voir la section Android plus bas.

## Tests
```
npm install
npx playwright install chromium
npm test
```
Cinq séries : analyse du code, identification des consoles (images synthétiques), sécurité et
fonctionnement du Desktop Bridge, routage Android (plugin simulé), navigateur réel (lancement d'un jeu GBA).
**À lancer avant chaque nouvelle version.** Le port 17839 doit être libre (ferme Kartouch).
`npm run test:buttons` clique en plus sur chacun des boutons de l'interface (≈ 3 minutes).

## Réglages de publication : `www/js/config.js`
- `appName` — nom affiché. « Kartouch » est lié à Marvel/Disney : à changer avec
  `node scripts/set-app-name.js "Ton Nom" com.toi.tonapp` (texte, appId et paquet Java).
- `allowNonCommercialCores` — `false` pour une version vendable.
- `emulatorjsVersion` — version figée d'EmulatorJS (jamais « stable »).
- `sourceUrl` — adresse publique du code (obligatoire avec la GPL).
- `purchaseVerifyUrl` — serveur de vérification des achats (`backend/server.js`).

## Avant de publier sur le Play Store
1. Nom à toi : `scripts/set-app-name.js`.
2. `node scripts/fetch-license.js` (texte GPL-3.0 dans `LICENSE`), publier le code, renseigner `sourceUrl`.
3. Héberger `backend/server.js` en HTTPS (compte de service Google Play), renseigner `purchaseVerifyUrl`.
4. Fiche Play Store : aucun jeu commercial, aucune capture de jeu commercial, aucun BIOS.
5. Tester sur de vrais téléphones (voir ci-dessous).

## Android : fabriquer l'application
Double-clic sur `build-android.bat` (Android Studio installé et ouvert une fois) → `Kartouch-Android.apk`.
Guide complet et tests : `docs/ANDROID.md`.

## Android : ce qui reste à vérifier sur un vrai téléphone
Le code Java n'a jamais été compilé ici. Ordre conseillé : compilation → un jeu GBA → un ISO PSP →
un .cue + .bin PS1 → manette → sortie et relance (sauvegarde retrouvée) → un jeu GameCube via Dolphin.
L'API de LibretroDroid 0.13.2 a été écrite sans accès à sa documentation : signaler toute erreur de compilation.

## Structure
```
www/index.html            interface (HTML + CSS)
www/js/config.js          réglages de publication
www/js/auth.js            profil local facultatif
www/js/core.js            EmulatorJS (chargement, archives ZIP)
www/js/routing.js         identification des consoles et choix de l'émulateur (PC, Android, navigateur)
www/js/launch.js          lancement dans le navigateur
www/js/cheats.js | premium.js | graphics.js | library.js | engines-panel.js
desktop-bridge.js / .ps1  pont local vers les émulateurs PC (Node ou PowerShell)
engine-installer.js       installation automatique des émulateurs PC (sources officielles)
android-plugin/           plugins Android : lanceur, lecteur intégré, Google Play Billing
backend/server.js         vérification des achats Google Play
cloud/                    Kartouch Cloud : image des émulateurs + gestionnaire de streaming
www/js/cloud.js           envoi du jeu au cloud et fenêtre de jeu en streaming
scripts/                  installation (EmulatorJS, cœurs, Android, licence, renommage)
tests/                    kit de tests (npm test)
docs/historique/          notes des anciennes versions
```

## Code source et licence

Kartouch est un logiciel libre sous licence **GNU GPL version 3** (texte complet : `LICENSE`, aussi dans l'appli :
⚙ Réglages → 📜 Licences et code source). Aucun jeu, BIOS, firmware ni clé n'est fourni ou téléchargé par Kartouch.
Les émulateurs PC téléchargés à la demande gardent leur propre licence et ne sont pas inclus dans ce dépôt.
