# Jour de Marché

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
(par ex. `prudo229.github.io`).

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
