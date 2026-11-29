# Mettre Kartouch en ligne et gagner de l'argent — guide de A à Z

Ce guide suit l'ordre à respecter. Les étapes marquées **👤** ne peuvent être faites que par toi : ce sont
des comptes à ton nom, des paiements ou des choix légaux. Tout le reste est déjà prêt dans le projet.

---

## Le modèle économique

| Offre | Prix (TTC) | Ce que tu touches* | Ce que ça te coûte |
|---|---|---|---|
| Kartouch gratuit | 0 € | 0 € | 0 € : les jeux tournent sur l'appareil du joueur |
| Premium mensuel | 2,99 € / mois | ≈ 2,12 € / mois | 0 € |
| Premium annuel | 24,99 € / an | ≈ 17,70 € / an | 0 € |
| Premium à vie | 49,99 € | ≈ 31 à 35 € une fois | 0 € |
| **Kartouch Cloud** | **9,99 € / mois** (20 h de jeu) | **≈ 7,08 € / mois** | une part du serveur |

\* Après la TVA à 20 % et la part de Google : 15 % sur les abonnements, et 15 à 25 % sur l'achat à vie selon
ta situation. Google Play collecte la TVA des ventes aux particuliers dans l'UE.

- **Premium est presque du bénéfice pur** : il ne te coûte rien en serveur.
- **Le cloud est rentable seulement à partir d'environ 14 abonnés Cloud par serveur** (≈ 100 € HT par mois).
  Un serveur accueille environ 3 joueurs PS2 en même temps, soit environ 18 abonnés qui jouent 20 h par mois,
  surtout le soir. C'est une estimation à vérifier avec les statistiques réelles.
- **Le cloud n'est jamais inclus dans Premium**, surtout pas dans l'offre « à vie » : le serveur se paie chaque
  mois. Le serveur refuse donc les achats Premium pour le cloud ; seul l'abonnement Cloud y donne accès.
- **Les 20 h par mois sont contrôlées par le serveur.** Il affiche les heures restantes au joueur, le prévient
  à 5 minutes de la fin, puis arrête la partie. Les heures reviennent à chaque renouvellement de l'abonnement.

> Je ne suis ni comptable ni juriste. Pour encaisser de l'argent en France, il faut une activité déclarée
> (par exemple une micro-entreprise). Renseigne-toi auprès de l'URSSAF ou d'un comptable avant les premières
> ventes.

---

## Étape 1 — Tester le cloud sur ton PC (gratuit, environ 1 h)

1. **👤** Installe **Docker Desktop** pour Windows, redémarre le PC, ouvre Docker Desktop une fois.
2. Double-clic sur **`start-cloud-pc.bat`**. La première fois, la construction des émulateurs prend 10 à
   20 minutes.
3. Lance Kartouch (`start-jarvis-pc.bat`) → bouton **☁ CLOUD** :
   - adresse : `http://127.0.0.1:8090` ;
   - clé : `jarvis-test-local` ;
   - puis **ENREGISTRER** et **TESTER**.
4. Pour forcer le passage par le cloud, renomme le dossier de ton émulateur PSP, puis charge un jeu PSP et clique
   sur **☁ JOUER EN CLOUD**.
5. S'il y a une erreur, envoie-moi :
   - le message affiché ;
   - le résultat de `docker compose -f cloud\docker-compose.local.yml logs`.

Ordre de test conseillé : PSP → PS1 (.cue + .bin) → GameCube → PS2 (après avoir envoyé ton BIOS PS2 par
**⬆ ENVOYER UN BIOS**).

## Étape 2 — Préparer l'app pour la publication

1. **Nom : Kartouch** (choisi en V96 après la recherche de marques ; RETROVA était déjà déposé). Rien à faire.
2. **Licence GPL-3.0 (obligatoire).**
   - Lance `node scripts/fetch-license.js`.
   - **👤** Publie le code source (par exemple un dépôt GitHub public).
   - Mets son adresse dans `www/js/config.js` → `sourceUrl`.
3. **Politique de confidentialité** : rédigée (V121) dans `www/confidentialite.html`, aussi accessible dans
   l'appli (⚙ Réglages → 🔒 Politique de confidentialité).
   - **👤** Ajoute ton adresse e-mail de contact à la place de « [adresse e-mail de contact à ajouter] »
     (crée une adresse dédiée à Kartouch plutôt que ton adresse perso).
   - **👤** Mets la page en ligne (par exemple GitHub Pages, gratuit) et donne son adresse à Google.
4. **Construis l'app Android** : `scripts\setup-android.ps1`, puis Android Studio → *Build → Generate Signed
   Bundle*. **👤 Garde précieusement la clé de signature** : sans elle, plus de mises à jour possibles.
5. **👤 Teste sur un vrai téléphone.** Le code Android n'a jamais pu être compilé de mon côté : envoie-moi les
   erreurs de compilation s'il y en a.

## Étape 3 — Google Play Console

1. **👤 Crée le compte développeur**. Il coûte 25 $, payés une seule fois.
2. **👤 Crée l'app**, puis le **profil de paiement** : c'est là que Google te versera l'argent.
3. **👤 Crée les produits**. Les identifiants doivent être **exactement** ceux-ci :

   | Identifiant | Type | Prix |
   |---|---|---|
   | `jarvis_premium_monthly` | Abonnement, mensuel | 2,99 € |
   | `jarvis_premium_yearly` | Abonnement, annuel | 24,99 € |
   | `jarvis_premium_lifetime` | Produit unique | 49,99 € |
   | `jarvis_cloud_monthly` | Abonnement, mensuel | 9,99 € — description : « 20 h de jeu en streaming par mois » |

4. **👤 Remplis la fiche** :
   - **captures** : seulement l'interface et des jeux libres (homebrew), jamais un jeu commercial ;
   - **classification du contenu** ;
   - **sécurité des données** : réponses prêtes dans le document « Kartouch — Tests et Play Store » (V121).
5. **👤 Compte de service** pour que tes serveurs vérifient les achats :
   - Google Cloud → activer *Google Play Android Developer API* → créer un compte de service → clé JSON ;
   - dans Play Console → *Utilisateurs et autorisations* → inviter l'adresse du compte de service avec le droit
     « Afficher les données financières » ;
   - renomme le fichier `google-service-account.json` et place-le dans `cloud/secrets/`.
     **Ne le publie jamais.**

## Étape 4 — Le serveur en ligne

1. **👤 Loue un serveur dédié**, par exemple Hetzner AX42 (environ 100 € HT par mois, facturé à l'heure le
   premier mois, sans engagement), avec Ubuntu.
2. **👤 Achète un nom de domaine**, quelques euros par an. Crée un enregistrement DNS **A**, par exemple
   `cloud.tonnom.fr`, qui pointe vers l'adresse IP du serveur.
3. Sur le serveur :
   ```bash
   curl -fsSL https://get.docker.com | sh
   git clone <ton dépôt> jarvis && cd jarvis/cloud
   docker build -t jarvis-cloud-emulators:latest emulators
   ```
4. Dans `cloud/docker-compose.yml` et `cloud/Caddyfile`, remplace toutes les valeurs marquées **←** :
   - le domaine ;
   - deux longues clés aléatoires, à générer avec `openssl rand -hex 24` ;
   - l'identifiant de l'app.
5. `docker compose up -d`. Le certificat HTTPS est automatique, puis `https://cloud.tonnom.fr/api/health` doit
   répondre.
6. Dans `www/js/config.js` :
   - `cloudUrl: 'https://cloud.tonnom.fr'` (les joueurs n'ont rien à saisir) ;
   - `purchaseVerifyUrl: 'https://cloud.tonnom.fr'` (vérification des achats Premium, même serveur).
   Reconstruis ensuite l'app.

## Étape 5 — Test fermé, puis lancement

1. **👤 Test fermé obligatoire** pour un nouveau compte personnel : au moins **12 testeurs** inscrits sans
   interruption pendant **14 jours**. Ensuite seulement, tu peux demander la publication.
2. Donne aux testeurs des clés limitées pour le cloud. Exemple :
   `ACCESS_KEYS: "moi:CLE,ami1:CLE1:5,ami2:CLE2:5"` donne 5 h par mois chacun.
3. Pendant ce test, regarde les statistiques :
   ```bash
   curl -H "Authorization: Bearer TA_CLE_ADMIN" https://cloud.tonnom.fr/api/admin/stats
   ```
   Elles donnent les parties en cours, les heures par joueur et le nombre d'abonnés. Ce sont ces vrais chiffres
   qui diront combien de joueurs un serveur tient. Ajuste `MAX_SESSIONS` en conséquence.
4. **👤 Demande la publication** en production.

## Étape 6 — Piloter les dépenses

- **Avant 14 abonnés Cloud**, le serveur coûte plus qu'il ne rapporte. Si les abonnés n'arrivent pas, arrête le
  serveur : il est sans engagement. Premium continue de rapporter sans rien te coûter.
- **Si « serveurs occupés » s'affiche souvent le soir**, et seulement si tu as plus de 25 abonnés environ,
  loue un second serveur.
- **Le prix peut bouger** : 12,99 € pour 30 h, par exemple. Il suffit de changer le prix dans Play Console et
  `CLOUD_PRODUCTS` sur le serveur.

## Ce qui est prêt dans le projet, et ce qui reste à vérifier

| Élément | État |
|---|---|
| Interface, bibliothèque, émulateurs PC et navigateur | testé automatiquement (109 vérifications, 95 boutons) |
| Gestionnaire cloud : accès, heures, sécurité, nettoyage | testé contre un Docker simulé |
| Image des émulateurs cloud | **jamais construite** : étape 1 |
| Streaming réel (image, son, manette, latence) | **jamais essayé** : étape 1 |
| App Android, achats Google Play | **jamais compilée** : étape 2 |
| Vérification des abonnements par le serveur | écrite selon l'API Google, **à essayer** avec le test fermé |
