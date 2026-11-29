# J.A.R.V.I.S. V33 — ROM FIX

Correctifs :
- Correction du token de démarrage qui annulait le lancement de la ROM après `stopOldEmulator()`.
- Passage direct de l'objet `File` à EmulatorJS via `EJS_gameUrl`.
- Conservation du système de comptes et de la page de connexion de la V32.

Important : EmulatorJS nécessite un serveur web pour fonctionner correctement ; l'ouverture directe de `index.html` en `file://` peut provoquer une erreur réseau. Utiliser un serveur local (ex. `python -m http.server`) ou héberger l'application sur un serveur web.
