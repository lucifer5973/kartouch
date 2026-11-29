# Activer la liste d'amis de Kartouch (Supabase gratuit)

Une seule fois, environ 10 minutes. Ensuite, tous les Kartouch (PC, téléphone, tablette) utilisent le même serveur.

1. Va sur **supabase.com** → *Start your project* → crée ton compte (avec ton e-mail ou GitHub).
2. **New project** :
   - Name : `retrova`
   - Database password : clique sur *Generate* et **garde-le** dans un endroit sûr (tu n'en auras pas besoin dans Kartouch).
   - Region : **West EU (Paris)**
   - Plan : **Free**
   → *Create new project* (1 à 2 minutes).
3. Menu de gauche → **SQL Editor** → *New query* → colle **tout** le fichier `supabase/amis.sql` → **Run**.
   Le message attendu : *Success. No rows returned*.
4. Menu de gauche → **Authentication** → **Sign In / Providers** → **Email** :
   décoche **Confirm email** → *Save*. (Sinon, chaque joueur doit cliquer sur un lien reçu par e-mail avant de pouvoir se connecter.)
5. Menu de gauche → **Project Settings** → **API** (ou **API Keys**) : copie
   - **Project URL** (ex. `https://abcdefgh.supabase.co`)
   - la clé **anon public** (ou **Publishable key**, qui commence par `sb_publishable_`).
6. Envoie ces deux valeurs à Claude : elles vont dans `www/js/config.js` (`supabaseUrl`, `supabaseAnonKey`).
   Elles sont publiques par nature : elles ne donnent accès qu'aux fonctions prévues dans `amis.sql`.

**Ne donne jamais** la clé *service_role* / *secret* ni le mot de passe de la base : ils ne doivent jamais aller dans Kartouch.

## Bon à savoir
- Gratuit jusqu'à 50 000 joueurs actifs par mois.
- Un projet gratuit est mis en pause après 7 jours **sans aucune** activité : il se relance depuis le tableau de bord Supabase.
- Les joueurs peuvent supprimer leur compte en ligne eux-mêmes (bouton dans AMIS) : tout est effacé.
- Avant la sortie sur le Play Store, la politique de confidentialité doit dire que Kartouch garde un pseudo, un e-mail
  et l'état « en ligne / jeu en cours » des joueurs qui créent un compte en ligne (hébergé par Supabase, en Europe).

## Modération des messages (V104)
- Les messages signalés arrivent dans **Table Editor → reports** (pseudo signalé, copie du message, raison).
- Pour traiter un signalement : lis-le, puis change `status` en `traité`. Si un joueur abuse, tu peux supprimer son
  compte dans **Authentication → Users** (tout ce qui le concerne est effacé).
- Les messages sont effacés automatiquement après 30 jours.
