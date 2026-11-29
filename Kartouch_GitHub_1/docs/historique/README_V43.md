# JARVIS V43 — GAME LOAD FINAL

Correctif ciblé du lancement des ROMs EmulatorJS.

- Les ROMs locales sont maintenant transmises à EmulatorJS directement comme Blob, au lieu de dépendre d'un blob: URL intermédiaire.
- Les archives ZIP sont inspectées et la ROM réellement sélectionnée est extraite en mémoire.
- Les jeux PS1/CD avec CUE/CCD/M3U conservent leurs fichiers de pistes et les exposent via `EJS_externalFiles`.
- Le lancement d'un CUE depuis un ZIP ne passe plus par `EJS_gameParentUrl` de manière ambiguë.
- Les fichiers de jeu associés restent disponibles dans le système de fichiers EmulatorJS.
- Les sauvegardes, contrôles, cheats, performances et bibliothèque de JARVIS sont conservés.
- Aucun ROM, BIOS ou fichier commercial n'est fourni.

Le navigateur doit charger JARVIS via HTTP/HTTPS pour utiliser correctement EmulatorJS et ses Workers.
