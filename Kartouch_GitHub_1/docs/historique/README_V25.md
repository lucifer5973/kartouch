# JARVIS V25 — Save State Fixed

Correction du système SAVE STATE / LOAD STATE.

- Les états sont capturés via `EJS_emulator.gameManager.getState()` (Uint8Array).
- Les états sont stockés localement dans IndexedDB, par jeu et par slot.
- LOAD STATE injecte l'état via `EJS_emulator.gameManager.loadState(...)` après que le moteur est prêt.
- Migration automatique de la base JARVIS vers la version 2 avec un store `states`.
- Les ROMs et les sauvegardes d'état restent locales au navigateur.

Important : un save state et une sauvegarde de cartouche/SRAM sont deux mécanismes différents dans EmulatorJS.
