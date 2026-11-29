# JARVIS V48 — NATIVE ENGINE ROUTING

Cette version corrige le routage des images ISO lourdes.

- Les ISO PSP connues (Tekken 6, identifiants PSP ULUS/ULES/UCUS/UCES/ULJM/NPJH/NPUH/etc.) sont routées vers PPSSPP.
- Une ISO identifiée comme console puissante est envoyée au moteur natif via le Desktop Bridge.
- JARVIS ne retombe plus sur PCSX-ReARMed/EmulatorJS lorsqu'un moteur natif est requis et indisponible.
- Les CSO PSP exigent PPSSPP natif.
- `start-jarvis-pc.bat` démarre le bridge local puis l'interface JARVIS.
- Aucun BIOS/ROM commercial n'est inclus.

Pour Tekken 6 : installer PPSSPP, puis lancer `start-jarvis-pc.bat` avant d'importer l'ISO.
