# J.A.R.V.I.S. V22 — Feature Suite

Cette version conserve les fonctions de V20 et ajoute une couche de fonctionnalités utilisateur :

- Game Library persistante dans IndexedDB (les ROMs choisies par l'utilisateur sont stockées localement dans le navigateur)
- recherche, filtre, favoris, suppression et lancement depuis la bibliothèque
- Game Center avec informations de session et temps de jeu
- statistiques joueur, jeux récents et systèmes
- sauvegarde/rechargement d'état via les API d'état exposées par le cœur EmulatorJS quand elles sont disponibles
- centre manettes via l'API Gamepad : détection, test, vibration et profils locaux
- réglages HUD : animations, anneaux, mode minimal, couleur, opacité, réduction des animations
- export/import des réglages
- centre diagnostics avec tests navigateur, stockage, fullscreen, Gamepad et EmulatorJS

## Limites importantes

Les fonctions bas niveau de sauvegarde d'état et de remappage dépendent de l'API du cœur EmulatorJS réellement chargé. JARVIS teste les méthodes disponibles et n'annonce pas une opération comme réussie si elles ne sont pas exposées.

La bibliothèque stocke les fichiers ROM localement. Elle ne téléverse rien vers un serveur.

Utilise uniquement des jeux/ROMs dont tu as le droit d'utiliser une copie.
\n\n## V23 — sauvegarde persistante renforcée\n- ROMs stockées en ArrayBuffer dans IndexedDB pour une restauration fiable après rechargement.\n- Migration automatique des anciennes entrées stockées comme Blob/File.\n- Reconstruction d'un File au lancement depuis la bibliothèque.\n- Journal de stockage plus explicite en cas d'échec.\n