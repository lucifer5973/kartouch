# JARVIS V50 — TOUS LES GROS JEUX SUR LES ÉMULATEURS DU PC

## Comment ça marche
1. Lance `start-jarvis-pc.bat` (l'onglet doit s'appeler « J.A.R.V.I.S. Retro Arcade V50 »).
2. Clique sur LOAD ROM et choisis ton jeu. Pour un jeu en plusieurs fichiers (.cue + .bin,
   .gdi + pistes), sélectionne **tous** les fichiers ensemble (Ctrl + clic ou Ctrl + A).
3. JARVIS reconnaît la console en lisant le contenu du jeu, le copie **une seule fois** dans
   le dossier `games\` à côté de JARVIS (barre de progression), puis lance le bon émulateur.
4. Les fois suivantes, le jeu se relance instantanément depuis la bibliothèque, sans recopie.

Le jeu est déjà sur ton PC et tu ne veux pas de copie ? Ouvre ⚙ POWER ENGINES, colle son
chemin complet (clic droit sur le fichier → « Copier en tant que chemin d'accès ») et clique
▶ sur l'émulateur voulu.

## Quelle console va où
| Console | Formats | Émulateur PC |
|---|---|---|
| PSP | .iso .cso .pbp | PPSSPP |
| PlayStation 2 | .iso .chd (.bin/.cue) | PCSX2 |
| PlayStation 1 | .cue+.bin .chd .pbp .m3u .iso | DuckStation dès 128 Mo, sinon navigateur |
| GameCube / Wii | .iso .rvz .wbfs .gcz .wia .ciso .gcm | Dolphin |
| Wii U | .wud .wux .wua .rpx | Cemu |
| Xbox | .iso (format XISO) | xemu |
| Xbox 360 | .iso .xex | Xenia Canary |
| 3DS | .3ds .cci .cxi .cia | Azahar |
| PS Vita | .vpk | Vita3K |
| Dreamcast | .gdi .cdi .chd | Flycast |
| Archives | .zip / .7z de plus de 128 Mo | décompressées par le PC, puis routées |
| NES, SNES, GBA, N64, DS… | habituels | navigateur (EmulatorJS) |

## Installer les émulateurs
Pour chaque console voulue, installe l'émulateur (installeur officiel), ou décompresse-le dans
`engines\<nom>\` à côté de JARVIS (ex. `engines\ppsspp\PPSSPPWindows64.exe`), ou indique le
chemin de son .exe dans `engines.json`. Le bouton ⚡ DÉTECTER de POWER ENGINES vérifie tout.
Aucun émulateur, BIOS ou jeu n'est fourni. PCSX2, DuckStation et xemu ont besoin d'un BIOS
issu de ta propre console (à configurer une fois dans l'émulateur).

## Corrections
- Les gros jeux ne sont plus jamais copiés dans la mémoire du navigateur (la V49 le faisait
  pour la bibliothèque après chaque lancement, au risque de faire planter le navigateur).
- Le panneau POWER ENGINES, qui ne faisait rien, est maintenant fonctionnel.
- Arguments de lancement propres à chaque émulateur (Cemu `-g`, xemu `-dvd_path`, Dolphin `-e`…).
- Supprimer un jeu de la bibliothèque propose de supprimer aussi sa copie sur le PC.
