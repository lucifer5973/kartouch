JARVIS V27

Les boutons SAVE STATE / LOAD STATE utilisent directement l’API GameManager d’EmulatorJS (quickSave/quickLoad) quand disponible. Les sauvegardes SRAM/Save Files utilisent saveSaveFiles/loadSaveFiles et le stockage IDBFS d’EmulatorJS. Les états sont configurés pour être conservés dans le stockage navigateur EmulatorJS.


## V28 — test/correction
- Les états JARVIS sont maintenant écrits directement dans `EJS_emulator.storage.states` (IndexedDB EmulatorJS) au lieu de `quickSave`, car `quickSave` utilise le système de fichiers mémoire et ne survit pas à une fermeture.
- `EJS_fixedSaveInterval = 7000` force EmulatorJS à synchroniser périodiquement les sauvegardes de jeu (SRAM/SAV).
