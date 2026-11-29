# JARVIS V30 — Account System

Cette version ajoute une interface de comptes J.A.R.V.I.S. :
- création de compte avec pseudo, e-mail et mot de passe ;
- connexion / déconnexion ;
- session persistante sur l'appareil ;
- mot de passe dérivé avec PBKDF2-SHA-256 côté navigateur ;
- profil utilisateur affichant pseudo, e-mail et date de création.

## Important
Les comptes de cette V30 sont stockés localement dans le navigateur/appareil. Cela permet de tester le parcours utilisateur immédiatement, mais ce n'est pas encore une authentification cloud : un compte créé sur un autre appareil ne sera pas disponible automatiquement.

Pour une version production avec synchronisation multi-appareils, récupération de mot de passe et comptes réellement centralisés, il faudra connecter un backend d'authentification sécurisé (par exemple Supabase/Firebase ou une API dédiée).
