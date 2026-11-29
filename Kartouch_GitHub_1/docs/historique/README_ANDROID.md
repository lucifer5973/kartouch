# JARVIS V52 — ANDROID AVEC ÉMULATEURS INTÉGRÉS

## Ce qui tourne où, sur téléphone
| Console | Où | Moteur | Licence |
|---|---|---|---|
| PSP | **intégré à JARVIS** | cœur PPSSPP | GPL-2.0+ |
| PlayStation 1 | **intégré** | cœur PCSX ReARMed (sans BIOS obligatoire) | GPL-2.0 |
| Nintendo 64 | **intégré** | cœur Mupen64Plus-Next | GPL-2.0 |
| Nintendo DS | **intégré** | cœur melonDS | GPL-3.0 |
| Dreamcast | **intégré** | cœur Flycast | GPL-2.0 |
| GBA / GB / NES / SNES | **intégré** | mGBA, Gambatte, FCEUmm, bsnes | MPL-2.0 / GPL |
| PlayStation 2 | intégré **en option** (`--with-ps2`), sinon app externe (ARMSX2, NetherSX2) | cœur ARMSX2 | GPL-3.0 |
| GameCube / Wii | app Dolphin (meilleure), cœur Dolphin en option (`--with-dolphin`) | | GPL-2.0+ |
| 3DS, Vita | app externe (Azahar, Vita3K) | | |
| Xbox, Xbox 360, PS3 | version PC uniquement | | |
| Mega Drive, Master System | navigateur intégré (voir « Licences » : à retirer pour une version payante) | | |

Le lecteur intégré (`JarvisPlayerActivity`) : plein écran paysage, touches tactiles, manettes
Bluetooth/USB (les touches tactiles se masquent dès qu'une manette est utilisée), sauvegardes de
jeu automatiques, sauvegarde/chargement rapide (bouton ≡ ou touche Retour).
Les jeux ne sont jamais copiés : JARVIS les lit directement là où ils sont (un `.cue` retrouve ses `.bin`).

## Construire l'app
`powershell -ExecutionPolicy Bypass -File scripts\setup-android.ps1`
1. `npx cap add android`
2. `scripts/patch-android.js` : plugins, lecteur, manifeste, LibretroDroid 0.13.2 (JitPack), Billing.
3. `scripts/fetch-cores.js` : télécharge les cœurs arm64 depuis le buildbot libretro, les met dans
   l'APK (obligatoire pour Google Play) et écrit `NOTICE-CORES.md`.
   Options : `node scripts/fetch-cores.js --with-ps2 --with-dolphin`.
4. `npx cap sync android`, puis Android Studio → Build → Generate Signed App Bundle.

## BIOS
JARVIS ne fournit aucun BIOS. ⚙ POWER ENGINES → « Importer un BIOS » : l'utilisateur choisit les
fichiers issus de sa propre console (PS2 : obligatoire ; PS1 : facultatif mais améliore la compatibilité).

## Licence de l'app : GPL-3.0 obligatoire
Le lecteur (LibretroDroid) et les cœurs sont sous GPL. En les intégrant, **toute l'app Android doit être
distribuée sous GPL-3.0, avec son code source public** (dépôt GitHub par exemple). Le Premium payant
reste autorisé, mais quiconque peut recompiler l'app.
À faire avant publication : ajouter le texte officiel de la GPL-3.0 dans un fichier `LICENSE`,
publier le dépôt, et afficher les licences (contenu de `NOTICE-CORES.md`) dans l'app.

## Ce qui n'a PAS pu être testé ici (à vérifier en priorité)
Je n'ai ni compilateur Android ni téléphone : le code Java n'a jamais été compilé.
1. Compilation : l'API de LibretroDroid (GLRetroView, GLRetroViewData) a été écrite de mémoire pour la
   version 0.13.2. Si Android Studio signale une méthode inconnue, envoie-moi l'erreur exacte.
2. Un jeu GBA (le plus simple), puis un ISO PSP, puis un .cue + .bin PS1.
3. Les touches tactiles et une manette.
4. Sortie et relance : la sauvegarde de jeu doit être retrouvée.

## Toujours bloquant pour la publication
- Nom « J.A.R.V.I.S. » (Marvel/Disney) : choisir un nom à toi.
- Retirer Snes9x et Genesis Plus GX de la partie navigateur pour une version payante.
- Vérification des achats côté serveur.

## V52.1
- Corrigé : « Erreur : detectedSystem is not defined » au lancement de tous les jeux dans le navigateur
  (GBA, NES, SNES…), introduit par la réécriture du lancement en V50.
- Corrigé : plantage du message d'erreur quand un émulateur PC disparaît entre la détection et le lancement.
- Tout le JavaScript est maintenant vérifié automatiquement (aucune variable non déclarée).

## V52.2
- Corrigé : « Erreur : Unsupported data type » au lancement des jeux dans le navigateur.
  Depuis la V49.2, JARVIS passait à EmulatorJS un objet File, que la version « stable » du CDN refuse.
  Retour à la méthode documentée : une URL blob: dans EJS_gameUrl, le vrai nom du fichier dans EJS_gameName.
