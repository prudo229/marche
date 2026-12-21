# MarketDay

Plateforme qui indique aux commerçants, acheteurs et habitants du Bénin **les jours de marché**,
avec des rappels personnalisés, pour éviter les trajets inutiles.

- **Site** : React + Vite, adapté mobile / tablette / ordinateur, installable comme application (PWA).
- **Données et comptes** : Firebase (Authentication + Firestore), projet `marche-4e224`.
- **Serveur** : Cloud Functions (paiement FedaPay vérifié, rappels planifiés, e-mails, SMS).

## Ce que contient le site

| Espace | Fonctionnalités |
|---|---|
| Public | Accueil avec animation 3D de bienvenue et carrousel 3D, marchés classés par département, recherche par nom / ville / produit (« légumes »…), calendrier, fiches marché avec compte à rebours et carte, FAQ (10 questions), 4 thèmes (clair, sombre, wax, contraste élevé), signalement d'erreur |
| Client | Inscription (prénom, nom, e-mail, mot de passe), vérification de l'e-mail, présentation et installation de l'application à la 1ʳᵉ connexion, marchés suivis, liste d'achats, abonnement et renouvellement, historique des paiements et reçus, préférences de notification (application, e-mail, SMS), **changement de nom, d'e-mail et de mot de passe**, mot de passe oublié |
| Admin | Tableau de bord (inscrits, abonnements actifs, revenus, visites), gestion des marchés et des dates (confirmées / estimées / annulées), utilisateurs (consultation, désactivation, prolongation d'abonnement), transactions (export CSV), signalements, réglages des rappels et canaux, envoi de messages, formules et prix, administrateurs et journal des actions |

Les dates sont affichées **« confirmée »** uniquement si un admin les a vérifiées ; celles calculées à partir
du jour habituel sont marquées **« estimée »**.

## Mise en route (à faire une fois)

### 1. Firebase : authentification
Console Firebase → **Authentication → Sign-in method** → activer **E-mail/Mot de passe**.
Dans **Authentication → Paramètres → Domaines autorisés**, ajouter le domaine du site
(`prudo229.github.io`).

### 2. Firebase : règles de sécurité
Installer l'outil (`npm i -g firebase-tools`), se connecter (`firebase login`), puis à la racine du dépôt :

```bash
firebase deploy --only firestore
```

(À défaut, copier le contenu de `firestore.rules` dans Console → Firestore → Règles.)

### 3. Importer les marchés
Se connecter sur le site avec le compte administrateur principal → **Admin → Marchés →
« Importer les 8 marchés initiaux et les réglages »**. Tant que ce n'est pas fait, le site
affiche le calendrier du cahier des charges.

### 4. Publier le site
- **GitHub Pages** (automatique) : dépôt → Settings → Pages → Source : **GitHub Actions**.
  Chaque envoi sur `main` publie le site.
- **ou Firebase Hosting** : `npm run build` puis `firebase deploy --only hosting`.

### 5. Paiements, rappels, e-mails (Cloud Functions)
Nécessite le forfait Firebase **Blaze** (paiement à l'usage).

```bash
cd functions && npm install && cp .env.example .env && cd ..
firebase functions:secrets:set FEDAPAY_SECRET_KEY
firebase functions:secrets:set FEDAPAY_WEBHOOK_SECRET
firebase deploy --only functions
```

- Dans le tableau de bord FedaPay, déclarer le webhook :
  `https://europe-west1-marche-4e224.cloudfunctions.net/fedapayWebhook`
- Passer `FEDAPAY_ENV=live` dans `functions/.env` pour encaisser réellement.
- **E-mails** : installer l'extension Firebase « Trigger Email from Firestore » sur la collection `mail`.
  1. Console Firebase › **Extensions** › « Trigger Email from Firestore » › Installer (plan Blaze requis).
  2. Collection : `mail`. Serveur SMTP : par exemple Brevo (300 e-mails/jour gratuits) — `smtps://IDENTIFIANT:MOT_DE_PASSE@smtp-relay.brevo.com:465` — ou un compte Gmail avec un « mot de passe d'application ».
  3. Adresse d'expédition : `MarketDay <votre-adresse@domaine>`.
  4. Les alertes de marché partent alors automatiquement par e-mail **3 jours, 1 jour et 1 heure avant l'ouverture** de chaque marché suivi (réglable dans Admin › Notifications ; chaque utilisateur choisit ses alertes dans Mon espace › Notifications).
- **SMS** : renseigner `SMS_API_URL` (et le secret `SMS_API_KEY`) d'un fournisseur SMS ; sinon les SMS restent en file dans la collection `sms`.

## Sécurité
- Un abonnement n'est **jamais** activé par le navigateur : le serveur relit la transaction chez FedaPay,
  vérifie le montant, et n'enregistre le paiement qu'une fois (idempotent).
- Les règles Firestore empêchent un client de modifier son abonnement ou de se donner un rôle admin.
- Nouveaux administrateurs : promotion d'un compte existant par un admin, avec ressaisie de son mot de passe,
  journalisée. Recommandé : activer l'authentification à deux facteurs (Identity Platform) pour les admins.

## Développement

```bash
npm install
npm run dev
```

## Checklist de mise en ligne (20/20)

| # | Point | Où c'est fait |
|---|---|---|
| 1 | Politique de confidentialité | page `/confidentialite` (identité de l'éditeur à compléter dans Admin › Paramètres) |
| 2 | Conditions générales | page `/conditions` + case à cocher obligatoire à l'inscription |
| 3 | Clés secrètes hors du front-end | clés FedaPay et SMS dans les secrets Cloud Functions ; la clé web Firebase est publique par nature (à restreindre aux domaines du site dans Google Cloud › Identifiants) |
| 4 | Forcer le HTTPS | redirection automatique dans `index.html` ; GitHub Pages : cocher « Enforce HTTPS » |
| 5 | Bandeau de consentement cookies | `CookieBanner` ; la mesure d'audience ne démarre qu'après acceptation ; lien « Gérer les cookies » en pied de page |
| 6 | Titres et descriptions méta | une page HTML générée par adresse (`scripts/postbuild.mjs`) + mise à jour à la navigation |
| 7 | Image d'aperçu réseaux sociaux | `public/og-image.jpg` (1200×630) + balises Open Graph / Twitter |
| 8 | Favicon | `favicon.ico`, `favicon.svg`, icônes 192/512, icône iPhone |
| 9 | Sitemap + robots.txt | générés au build |
| 10 | Textes alternatifs | toutes les images informatives ont un `alt` (vérifié automatiquement) |
| 11 | Images compressées | photos en WebP, chargement différé |
| 12 | Vitesse de chargement | code découpé (admin, espace client et carte chargés à la demande), polices locales, cache hors ligne |
| 13 | Contraste des couleurs | ratio ≥ 4,5:1 dans les 4 thèmes |
| 14 | Site adapté aux mobiles | conception mobile d'abord, testé sur Pixel 5 |
| 15 | Page 404 personnalisée | `/404.html` + page « Ce marché est fermé… » avec recherche |
| 16 | Liens cassés | toutes les pages publiques parcourues automatiquement : 0 lien cassé |
| 17 | Formulaires validés | nom, mot de passe (lettre + chiffre), téléphone, longueurs maximales, règles Firestore côté serveur |
| 18 | Protection anti-spam | champs pièges invisibles, limite d'un signalement par minute, Firebase App Check (reCAPTCHA v3) prêt à activer |
| 19 | Mesure d'audience | visites et pages vues par jour, anonymes, dans le tableau de bord admin |
| 20 | Appel à l'action clair | la première page est « Créer un compte / Se connecter » ; « Payer » sur chaque formule |

### Activer l'anti-robots (App Check)
1. Créer une clé reCAPTCHA v3 sur https://www.google.com/recaptcha/admin pour le domaine du site.
2. Console Firebase › App Check : enregistrer l'application web avec la clé secrète reCAPTCHA.
3. Dépôt GitHub › Settings › Secrets and variables › Actions › Variables : créer `RECAPTCHA_SITE_KEY` (la clé de site).
4. Une fois le trafic vérifié dans App Check, activer l'application stricte pour Firestore et Functions.

## Mois gratuit et rôle des administrateurs

- **Mois offert** : chaque compte client a 30 jours d'accès complet à partir de sa création (`users/{uid}.createdAt`, imposé à l'heure du serveur par les règles). Un bandeau en haut du site affiche le compte à rebours. Une période payée commence à la fin du mois gratuit. Des rappels partent 3 jours et 1 jour avant la fin.
- **Administrateurs** : ils consultent les abonnés (qui a payé, combien, jusqu'à quand) et les paiements. Ils ne peuvent ni modifier ni supprimer un compte client, et ne gèrent aucun mot de passe.
- **Créer un administrateur** : Admin › Administrateurs › « Créer un compte administrateur ». Cela crée un nouveau compte de connexion réservé à l'administration (sans profil client). ⚠️ Republiez `firestore.rules` après cette mise à jour.
