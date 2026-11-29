# JARVIS V39 — POWER MULTI-ENGINE

Cette version ajoute une couche **multi-moteurs PC** pour les consoles plus puissantes.

## Moteurs prévus
- PCSX2 — PlayStation 2
- Dolphin — GameCube / Wii
- Cemu — Wii U
- RPCS3 — PlayStation 3
- xemu — Xbox
- Xenia — Xbox 360
- Vita3K — PlayStation Vita
- Azahar — Nintendo 3DS
- PPSSPP — PSP
- RetroArch — multi-systèmes

## Important
Les émulateurs, ROMs commerciales et BIOS propriétaires ne sont pas fournis.
JARVIS peut utiliser les logiciels que l'utilisateur a installés légalement.

## Lancement PC
1. Installer Node.js sur Windows.
2. Lancer `start-desktop-bridge.bat`.
3. Ouvrir JARVIS dans le navigateur.
4. Ouvrir **POWER ENGINES**.
5. Configurer le chemin complet de chaque exécutable voulu.
6. Tester le bridge puis utiliser **DÉTECTER LES MOTEURS**.
7. Fournir le chemin complet de la ROM et lancer le moteur.

Le bridge écoute uniquement sur `127.0.0.1:17839` et n'accepte qu'une liste blanche de moteurs.
