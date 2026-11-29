# JARVIS Cloud — les émulateurs tournent sur le serveur

Le joueur n'installe rien : JARVIS envoie le jeu au serveur, l'émulateur y tourne dans un conteneur
isolé, et l'image arrive dans JARVIS (PC ou téléphone) en streaming. La manette, le clavier et l'écran
tactile repartent vers le serveur. Exemple typique : un jeu PlayStation 2 sur un téléphone Android.

```
 JARVIS (PC / Android)                       Serveur
 ┌──────────────────┐  1. envoi du jeu     ┌──────────────────────────┐
 │ ☁ JOUER EN CLOUD │ ───────────────────▶ │ gestionnaire (manager)   │
 │                  │  2. image + son      │  - vérifie abonnement/clé│
 │  <iframe>        │ ◀──── WebSocket ───▶ │  - 1 conteneur par partie│
 └──────────────────┘     manette          │  - efface le jeu à la fin│
                                           └───────────┬──────────────┘
                                                       │ API Docker
                                      ┌────────────────▼───────────────┐
                                      │ conteneur jarvis-cloud-emulators│
                                      │ Selkies (streaming) + RetroArch │
                                      │ PCSX2, Dolphin, PPSSPP, Flycast…│
                                      └────────────────────────────────┘
```

| Dossier | Rôle |
|---|---|
| `emulators/` | Image Docker : bureau de streaming [Selkies](https://github.com/selkies-project/selkies) (base LinuxServer.io) + émulateurs. Le script `jarvis-launch` lance le bon émulateur en plein écran sur le jeu reçu. |
| `manager/server.js` | Gestionnaire (Node.js, sans dépendance) : comptes, envoi des jeux, création/arrêt des conteneurs, relais HTTP + WebSocket, nettoyage. |

## Consoles proposées

PSP (PPSSPP), PlayStation 1 (PCSX ReARMed), **PlayStation 2 (PCSX2)**, **GameCube / Wii (Dolphin)**,
Dreamcast (Flycast), Nintendo 64 (Mupen64Plus-Next), Nintendo DS (melonDS), GBA (mGBA),
Game Boy (Gambatte), NES (FCEUmm), Super Nintendo (bsnes).
Tous ces émulateurs ont une licence libre qui autorise l'usage commercial (GPL). Snes9x, Genesis Plus GX et
DuckStation (licences non commerciales) ne sont **pas** dans l'image.
Pas de Xbox 360, PS3, Switch ni Wii U : trop lourd pour un serveur partagé.

## Essai sur ton PC (Windows)

Docker Desktop installé → double-clic sur `start-cloud-pc.bat` → dans JARVIS, ☁ CLOUD : `http://127.0.0.1:8090`,
clé `jarvis-test-local`.

## Installation (serveur Linux avec Docker)

1. **Construire l'image des émulateurs** (≈ 15 min, ≈ 3 Go) :
   ```bash
   docker build -t jarvis-cloud-emulators:latest cloud/emulators
   ```
2. **Remplacer les valeurs marquées ←** dans `cloud/docker-compose.yml` et le domaine dans `cloud/Caddyfile`.
   Placer `google-service-account.json` dans `cloud/secrets/`. Le même domaine sert aussi la vérification des
   achats Premium (`/verify`).
3. **Démarrer** le gestionnaire et le proxy HTTPS (certificat automatique) :
   ```bash
   cd cloud && docker compose up -d
   ```
4. Dans JARVIS : bouton **☁ CLOUD** → adresse `https://ton-domaine` → clé d'accès → **TESTER**.
   Pour l'app publiée, mets l'adresse dans `www/js/config.js` (`cloudUrl`) : les joueurs n'ont rien à saisir.

Sans Docker Compose : `node cloud/manager/server.js` (Node 18+), derrière n'importe quel proxy HTTPS qui
relaie les WebSocket (Caddy, nginx avec `proxy_set_header Upgrade`…).

### Réglages du gestionnaire (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `ACCESS_KEYS` | — | `nom:clé` (illimité, pour toi) ou `nom:clé:heures` (heures par mois, pour tes testeurs). |
| `GOOGLE_SERVICE_ACCOUNT_FILE` | — | Compte de service Google Play : les abonnés **JARVIS Cloud** jouent avec leur achat (vérifié auprès de Google). |
| `CLOUD_PRODUCTS` | `jarvis_cloud_monthly:20` | Abonnements qui donnent accès au cloud, et heures incluses par période. Premium n'en fait pas partie. |
| `ADMIN_KEY` | — | Statistiques : `GET /api/admin/stats` (parties, heures par joueur, abonnés). |
| `MAX_SESSIONS` | 4 | Parties simultanées. Au-delà : « serveurs occupés ». |
| `CONTAINER_CPUS` / `CONTAINER_MEMORY_GB` | 4 / 6 | Ressources par partie. |
| `GPU` | `none` | `dri` (carte Intel/AMD, `/dev/dri`) ou `nvidia` (NVIDIA Container Toolkit). |
| `MAX_UPLOAD_GB` | 10 | Taille maximale d'un jeu. |
| `IDLE_MINUTES` / `SESSION_MAX_MINUTES` | 10 / 180 | Arrêt après inactivité / durée maximale. |
| `DATA_DIR` | `/srv/jarvis-cloud` | Jeux en cours (effacés à la fin) et espace de chaque joueur (sauvegardes, BIOS). **Même chemin sur l'hôte et dans le conteneur du gestionnaire.** |
| `ALLOWED_ORIGINS` | app Android, bridge PC | Origines autorisées à appeler l'API. |

## Ce qu'il faut savoir avant d'ouvrir le service

**Coût.** Chaque partie occupe vraiment une machine : compte en ordre de grandeur 4 cœurs et 6 Go de mémoire
par joueur PS2 ou GameCube sans carte graphique, beaucoup moins pour les consoles 8/16/32 bits.
Une carte graphique dédiée (option `GPU`) améliore nettement la PS2 et le GameCube. Le trafic est d'environ
5 à 15 Mbit/s par joueur. C'est pour cela que l'accès demande l'abonnement JARVIS Cloud (20 h par mois) : un service gratuit,
ou inclus dans Premium, coûterait plus cher qu'il ne rapporte. Calcul détaillé : `docs/MISE-EN-LIGNE.md`.

**Latence.** Le jeu est confortable si le serveur est proche des joueurs (moins de 40 ms de ping). En Wi-Fi
faible ou en 4G, l'image peut saccader.

**Droit.** Le serveur ne fournit aucun jeu ni aucun BIOS : le joueur envoie les siens, et le jeu est effacé dès
la fin de la partie (jamais partagé entre joueurs). Le BIOS PS2 est rangé dans l'espace privé du joueur
(bouton **⬆ ENVOYER UN BIOS**). Indique clairement dans tes conditions d'utilisation que le joueur doit posséder
ses jeux et sa console. Je ne suis pas juriste : fais relire ces conditions avant d'ouvrir le service au public.
Google Play accepte les émulateurs, mais refuse les apps qui distribuent des jeux protégés.

**Sécurité.**
- Chaque partie tourne dans un conteneur jetable : jeu en lecture seule, mémoire et processus limités,
  aucun port ouvert vers l'extérieur.
- L'adresse de jeu contient un secret propre à la session. Un joueur ne peut ni voir ni rejoindre la partie
  d'un autre.
- Le gestionnaire a accès au démon Docker : ne l'expose qu'à travers le proxy HTTPS et garde le serveur
  à jour.

## Tests

`node tests/cloud.js` vérifie le gestionnaire contre un **faux** Docker : accès, formats, taille, isolement,
.cue + .bin, capacité, BIOS, relais HTTP et WebSocket, nettoyage. `npm test` joue en plus une partie complète
dans l'interface. Ces tests ne remplacent pas un essai sur un vrai serveur : l'image `emulators/` (téléchargement
des émulateurs, lancement plein écran, réglages PCSX2/Dolphin) doit être construite et essayée sur la machine
cible avant l'ouverture.
