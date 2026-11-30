# Connexion avec Google ou Facebook — à activer une fois

Le code est prêt depuis la V129. Il reste à déclarer Kartouch chez Google et chez Facebook,
puis à coller leurs identifiants dans Supabase. Tant que ce n'est pas fait, les boutons
« Continuer avec Google / Facebook » affichent une erreur de Supabase (« provider is not enabled »).

Adresse de retour à donner à Google et Facebook (la même pour les deux) :

    https://kuovufgoagsgvclaeufz.supabase.co/auth/v1/callback

Les « secrets » (Client secret Google, App secret Facebook) se collent uniquement dans Supabase.
Ils ne vont jamais dans le code de Kartouch ni sur GitHub.

## 0. Avant de commencer

- La politique de confidentialité doit être en ligne avec une adresse e-mail de contact :
  Google et Facebook demandent son lien. Exemple avec GitHub Pages :
  `https://lucifer5973.github.io/kartouch/www/confidentialite.html`
- Une adresse e-mail de contact pour Kartouch.

## 1. Supabase : adresses de retour autorisées

Supabase → projet Kartouch → **Authentication → URL Configuration → Redirect URLs** → ajouter :

    http://127.0.0.1:17839/app
    http://localhost:17839/app
    com.kartouch.arcade://auth

(1re et 2e : Kartouch sur PC. 3e : l'appli Android.)

## 2. Google

1. https://console.cloud.google.com → créer un projet « Kartouch ».
2. **Google Auth Platform** (écran de consentement OAuth) → Commencer :
   nom « Kartouch », e-mail d'assistance, audience **Externe**, e-mail de contact.
3. **Branding** : lien de la politique de confidentialité ; domaine autorisé `supabase.co`.
4. **Clients → Créer un client** → type **Application Web** →
   URI de redirection autorisé : l'adresse de retour ci-dessus.
5. Copier l'**ID client** et le **Code secret du client**.
6. Supabase → **Authentication → Sign In / Providers → Google** → activer, coller les deux → Enregistrer.
7. Google Auth Platform → **Audience** → **Publier l'application** (sinon seuls les comptes « testeurs » peuvent se connecter).
   Avec les seules informations de base (e-mail, nom, photo), Google ne demande pas de vérification longue.

## 3. Facebook

1. https://developers.facebook.com → **Mes applications → Créer une application**.
2. Cas d'usage : **« Authentifier et demander des données aux utilisateurs avec Facebook Login »**. Nom : Kartouch.
3. **Facebook Login → Paramètres** → **URI de redirection OAuth valides** : l'adresse de retour ci-dessus.
4. **Autorisations** : `email` et `public_profile` (rien d'autre).
5. **Paramètres de l'app → Général** : lien de la politique de confidentialité, lien des
   instructions de suppression des données (la même page, partie 5), catégorie « Jeux », icône.
6. Copier l'**ID de l'app** et la **Clé secrète**.
7. Supabase → **Authentication → Sign In / Providers → Facebook** → activer, coller les deux → Enregistrer.
8. Repasser l'app Facebook en mode **En ligne (Live)** (sinon seuls les comptes de développeur peuvent se connecter).

## 4. Vérifier

- PC : ⚙ → 👤 Compte & amis → « Continuer avec Google » → choisir son compte → retour dans Kartouch → choisir un pseudo.
- Android : même chose ; la connexion s'ouvre dans le navigateur du téléphone puis revient dans Kartouch.
