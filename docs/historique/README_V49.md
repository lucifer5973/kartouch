# JARVIS V49 — SECURITY FIX

## Sécurité du Desktop Bridge (Node et PowerShell)
- **Faille corrigée** : en V48, n'importe quel site web ouvert pendant que le bridge tournait pouvait
  lancer un programme arbitraire via `/launch` (`executable` + `args` fournis par le client, CORS `*`).
- L'exécutable est désormais toujours choisi par le bridge (liste blanche d'émulateurs) ; le seul
  argument transmis est le chemin de la ROM.
- Plus aucun en-tête CORS : seule l'interface servie par `http://127.0.0.1:17839/app` peut utiliser le bridge.
- Jeton aléatoire généré à chaque démarrage, injecté dans `/app`, exigé pour `/detect`, `/launch`
  et `/launch-upload`.
- En-tête `Host` vérifié (protection contre le DNS rebinding).
- **Important** : ouvre JARVIS via `start-jarvis-pc.bat` (ou `http://127.0.0.1:17839/app`).
  Une page ouverte autrement n'a pas le jeton et ne peut pas lancer d'émulateur natif.

## Fichiers temporaires
- Les ROM transférées vont dans `%TEMP%\JARVIS_ISO`.
- À chaque nouveau lancement, les copies précédentes non utilisées sont supprimées ; au démarrage du
  bridge, celles de plus de 12 h aussi, ainsi que les anciens `JARVIS_NATIVE_*` laissés par la V48.

## Bridge PowerShell
- Chargement de `System.Web` (sans lui, chaque requête échouait sous Windows PowerShell 5.1).
- Recherche dans `Program Files (x86)` corrigée, lecture complète du corps de `/launch`.

## Détection des ISO
- Identification par le **contenu** de l'image : PSP (`PSP GAME` + ID dans `UMD_DATA.BIN`),
  PS2 / PS1 (`SYSTEM.CNF`, `BOOT2` ou `BOOT`), GameCube et Wii (signature d'en-tête).
- Le nom de fichier ne sert plus que de secours, avec une détection corrigée :
  `ULUS10466.iso`, `tekken_6.iso` et `Tekken6_PSP.iso` sont maintenant reconnus.
- Le choix manuel affiche de vrais sauts de ligne (au lieu de `\n`) ; l'option « Wii U » incohérente a été retirée.
- Les archives ZIP de plus de 700 Mo sont refusées avec un message clair (JSZip les chargerait
  entièrement en mémoire) : extraire l'ISO et l'importer directement.

## Android / Google Play Billing
- Compatible Billing Library 8+ (`QueryProductDetailsResult`).
- L'achat attend que la connexion Billing soit prête (au lieu d'échouer avec « not ready »).
- Les paiements en attente (`PENDING`) ne sont plus rejetés : l'utilisateur est prévenu et Premium
  s'active à la confirmation ou via « Restaurer mes achats ».

## Reste à faire avant une publication payante
- Vérification des achats côté serveur (le statut Premium est encore stocké dans `localStorage`).
- Licences : `snes9x` et `genesis_plus_gx` interdisent l'usage commercial ; EmulatorJS est sous GPL-3.

## V49.1
- `start-jarvis-pc.bat` arrête un ancien bridge resté ouvert sur le port 17839 (sinon le navigateur
  ouvrait l'ancienne interface V48 et le bug PCSX-ReARMed revenait).
- Au démarrage, JARVIS affiche « JARVIS V49 » et indique si le Desktop Bridge est connecté.
- Garde-fou : PCSX-ReARMed refuse toute image de plus de 900 Mo (aucun CD PS1 n'est aussi gros).
- Le message d'échec du moteur natif donne la raison exacte (bridge injoignable, PPSSPP introuvable…).

## V49.2
- Cause probable du « Main Menu » vide de PCSX-ReARMed : la ROM était passée à EmulatorJS par une
  URL `blob:` sans extension, donc le cœur ne reconnaissait pas le fichier. JARVIS transmet maintenant
  directement l'objet File avec son vrai nom (`.cue`, `.bin`…), ce qu'EmulatorJS accepte.
- Avant chaque démarrage web, JARVIS affiche le cœur utilisé, le nom du fichier et sa taille.
