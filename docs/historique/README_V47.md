# JARVIS V47 — ISO NATIVE ENGINE

Les grosses images disque (ISO/CSO et autres formats lourds pris en charge) sont maintenant dirigées vers les moteurs Windows natifs quand ils sont disponibles. Le transfert vers le Desktop Bridge est en flux, sans créer une seconde copie complète de l'image dans le navigateur.

Lance `start-jarvis-pc.bat`. Si Node.js est absent, JARVIS utilise automatiquement `desktop-bridge.ps1` avec Windows PowerShell.

Installe/configure les moteurs légalement obtenus et place-les éventuellement dans `engines/<moteur>/`.
