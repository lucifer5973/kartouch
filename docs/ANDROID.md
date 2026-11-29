# Kartouch sur Android : fabriquer l'application et la tester

Tout se fait sur ton PC Windows, puis l'application va sur ton téléphone. Coût : **0 €**
(le compte Google Play à 25 $ ne sert qu'au moment de publier, pas pour tester).

## 1. Installer Android Studio (une seule fois)
1. Télécharge **Android Studio** sur le site officiel : https://developer.android.com/studio (gratuit).
2. Installe-le. Tu peux le mettre sur ton SSD, mais il fonctionne aussi sur C:.
3. **Ouvre-le une fois** et suis l'assistant (choix **Standard**) : il télécharge le « SDK Android »
   (environ 3 à 5 Go). Attends la fin, puis ferme Android Studio. Tu n'as rien d'autre à y faire.

## 2. Fabriquer l'application
1. Dans le dossier Kartouch, double-clique sur **`build-android.bat`**.
2. Il vérifie tout seul Node.js, Java, le SDK, prépare le projet, télécharge les émulateurs intégrés, puis
   fabrique l'application. **La première fois : 5 à 20 minutes** (beaucoup de téléchargements). Les fois suivantes : 1 à 3 minutes.
3. À la fin : **`Kartouch-Android.apk`** apparaît dans le dossier Kartouch.

En cas d'échec, la fenêtre dit ce qui manque et quoi faire. Si ce n'est pas clair, envoie une capture
de la fenêtre ou le fichier **`android-build.log`** à Claude.

## 3. Installer sur ton téléphone
**Méthode simple (sans câble)** : copie `Kartouch-Android.apk` sur ton téléphone (Google Drive, câble, clé USB…),
ouvre-le depuis l'application Fichiers, et accepte « Autoriser les applications de cette source ».

**Méthode automatique (câble USB)** : sur le téléphone, active le *débogage USB* (Paramètres → À propos →
appuie 7 fois sur « Numéro de build », puis Paramètres → Options pour les développeurs → Débogage USB).
Branche le téléphone et relance `build-android.bat` : l'application s'installe toute seule.

## 4. Tests à faire sur le téléphone (dans cet ordre)
| N° | Ce que tu fais | Ce que tu dois voir |
|---|---|---|
| A1 | Ouvre Kartouch | L'interface s'affiche, sans message d'erreur |
| A2 | Charge un jeu GBA (ex. un homebrew) | Il tourne en plein écran, avec le son et les boutons tactiles |
| A3 | Branche ou connecte une manette (Bluetooth) | Les boutons tactiles disparaissent, la manette marche |
| A4 | Joue, sauvegarde dans le jeu, quitte, relance | Ta sauvegarde est retrouvée |
| A5 | Charge un jeu PSP (.iso / .cso) | Il tourne dans Kartouch |
| A6 | Charge un jeu DS | Il tourne, l'écran tactile répond au bon endroit |
| A7 | Charge un jeu PS1 (.cue + .bin, ou .chd) | Il tourne |
| A8 | Menu ≡ pendant le jeu → sauvegarde d'état, puis chargement | L'état revient |
| A9 | Tourne le téléphone, mets Kartouch en arrière-plan puis reviens | Le jeu reprend sans planter |
| A10 | Ouvre ★ PREMIUM | La fenêtre s'ouvre (le paiement ne marchera qu'une fois l'app publiée sur Google Play) |

Note chaque résultat (OK / problème + capture) et envoie-les à Claude.

## Ce qui est déjà prêt, et ce qui ne l'est pas encore
- Prêt : interface, émulateurs intégrés (PSP, PS1, N64, DS, Dreamcast, GBA, GB, NES…), lecteur plein écran,
  boutons tactiles, manette, sauvegardes, achats Google Play (code écrit).
- **Jamais encore compilé** : le code Android n'a pas pu être fabriqué avant ton premier essai. Une erreur à la première
  fabrication est possible (surtout pour le lecteur intégré, basé sur la bibliothèque LibretroDroid) : envoie le journal,
  elle sera corrigée.
- Pour publier sur le Play Store, il faudra ensuite : une version « release » signée, le compte Google Play (25 $),
  les captures d'écran et la fiche de l'application. Ce sera l'étape suivante.
