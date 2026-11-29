# JARVIS V24 — GAME REOPEN FIX

Correction principale : après avoir fermé/quitté un jeu, JARVIS peut maintenant lancer une autre ROM ou relancer la même ROM.

- arrêt propre de l'ancienne instance EmulatorJS
- suppression de l'ancien loader avant un nouveau lancement
- réinitialisation de l'instance EJS
- délai court de nettoyage avant le nouveau démarrage
- le champ ROM est réinitialisé pour permettre de sélectionner à nouveau le même fichier
- la bibliothèque continue d'utiliser IndexedDB pour conserver les jeux
