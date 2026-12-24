# MarketDay

Plateforme qui indique aux commerçants, acheteurs et habitants du Bénin **les jours de marché**,
avec des rappels personnalisés, pour éviter les trajets inutiles.

- **Site** : React + Vite, adapté mobile / tablette / ordinateur, installable comme application (PWA).
- **Données et comptes** : Firebase (Authentication + Firestore), projet `marche-4e224`.
- **Serveur** : Cloudflare Workers, dossier `worker/` (paiement BATHOS Pay vérifié, codes de confirmation, rappels automatiques, e-mails, notifications sur le téléphone).

## Ce que contient le site

| Espace | Fonctionnalités |
|---|---|
| Visiteur | Présentation (problème, solution, offre), pages publiques des marchés (nom, lieu, rythme ; la prochaine date demande un compte), création de compte |
| Commun | Marchés classés par département, recherche par nom / ville / produit (« légumes »…), calendrier, fiches marché avec compte à rebours et carte, FAQ (10 questions), 3 thèmes (clair, sombre, wax), signalement d'erreur |
| Client | Inscription (prénom, nom, e-mail, mot de passe), confirmation de l'e-mail en 2 minutes avant toute connexion, présentation et installation de l'application à la 1ʳᵉ connexion, marchés suivis, bloc-notes d'achats, abonnement et renouvellement, historique des paiements et reçus, préférences de notification (téléphone, e-mail, application), **changement de nom, d'e-mail et de mot de passe**, mot de passe oublié |
| Admin | Tableau de bord (inscrits, abonnements actifs, revenus), gestion des marchés et des dates (confirmées / estimées / annulées), abonnés (consultation), transactions (export CSV), signalements (réponse, suppression), réglages des rappels automatiques, formules et prix, administrateurs et journal des actions |

Les dates sont affichées **« confirmée »** uniquement si un admin les a vérifiées ; celles calculées à partir
du jour habituel sont marquées **« estimée »**.

## Mise en route

### 1. Firebase : authentification
Console Firebase › **Authentication › Sign-in method** : activer **E-mail/Mot de passe**.
Pour que le nom « Let's Work » remplace « marche-4e224 » dans les e-mails de Firebase
(mot de passe oublié, lien de secours) : **Paramètres du projet › Nom public** et
**Authentication › Modèles › Nom de l'expéditeur**.

### 2. Mise en service avec `deployer.sh`
Ouvrir https://shell.cloud.google.com (rien à installer), puis :

```bash
git clone https://github.com/prudo229/marche.git
```

```bash
cd marche && bash deployer.sh
```

Le script se relance sans risque. Il :
1. réserve une adresse `marketday….web.app` et y publie le site avec les règles de sécurité (**gratuit**) ;
2. si le projet est au forfait **Blaze**, installe le serveur : codes de confirmation, mot de passe oublié, e-mails de bienvenue
   et de reçu, rappels automatiques, notifications sur le téléphone, paiements, décompte des comptes supprimés.
   Il demande une adresse Gmail et son [mot de passe d'application](https://myaccount.google.com/apppasswords).

Tant que le serveur n'est pas installé, la confirmation du compte passe par un lien envoyé par Firebase
(même délai de 2 minutes) et **aucun rappel ne part**.

### 3. Paiements BATHOS Pay
- Secrets Cloudflare : `BATHOS_SECRET_KEY` et `BATHOS_WEBHOOK_SECRET`.
- Webhook à déclarer chez BATHOS Pay : `https://marketday-benin.link229.workers.dev/api/paiement/bathos`
- Le dossier `functions/` est l'ancienne version (Firebase, FedaPay) : il n'est plus utilisé.

### 4. Marchés
Le site affiche le calendrier de `src/lib/markets.js` (copie identique dans `functions/markets.js`).
Pour modifier les marchés depuis l'administration : **Admin › Marchés › « Importer… »**.

**Adresse officielle : https://marketday-benin.link229.workers.dev** (Cloudflare). Chaque envoi sur `main` y est publié automatiquement. Serveur et rappels : dossier `worker/`, tests : `npm test`.

GitHub Pages reste publié à chaque envoi sur `main` (Settings › Pages › Source : **GitHub Actions**).
L'adresse `marketday….web.app` se met à jour en relançant `deployer.sh`.

## Sécurité
- Un abonnement n'est **jamais** activé par le navigateur : le serveur relit la transaction chez BATHOS Pay,
  vérifie le montant, et n'enregistre le paiement qu'une fois (idempotent).
- Les règles Firestore empêchent un client de modifier son abonnement ou de se donner un rôle admin.
- Nouveaux administrateurs : créés par un admin, avec ressaisie de son propre mot de passe, action journalisée.
- Code de confirmation : 6 chiffres, 2 minutes, 5 essais, nombre d'envois limité. Recommandé : activer l'authentification à deux facteurs (Identity Platform) pour les admins.

## Développement

```bash
npm install
npm run dev
```

## Checklist de mise en ligne (points 5 et 19 devenus sans objet)

| # | Point | Où c'est fait |
|---|---|---|
| 1 | Politique de confidentialité | page `/confidentialite` (identité de l'éditeur à compléter dans Admin › Paramètres) |
| 2 | Conditions générales | page `/conditions` + case à cocher obligatoire à l'inscription |
| 3 | Clés secrètes hors du front-end | clés BATHOS Pay et messagerie dans les secrets Cloudflare ; la clé web Firebase est publique par nature (à restreindre aux domaines du site dans Google Cloud › Identifiants) |
| 4 | Forcer le HTTPS | redirection automatique dans `index.html` ; GitHub Pages : cocher « Enforce HTTPS » |
| 5 | Bandeau de consentement cookies | inutile : aucun cookie publicitaire ni mesure d'audience, seulement le stockage indispensable au site |
| 6 | Titres et descriptions méta | une page HTML générée par adresse (`scripts/postbuild.mjs`) + mise à jour à la navigation |
| 7 | Image d'aperçu réseaux sociaux | `public/og-image.jpg` (1200×630) + balises Open Graph / Twitter |
| 8 | Favicon | `favicon.ico`, `favicon.svg`, icônes 192/512, icône iPhone |
| 9 | Sitemap + robots.txt | générés au build |
| 10 | Textes alternatifs | toutes les images informatives ont un `alt` (vérifié automatiquement) |
| 11 | Images compressées | photos en WebP, chargement différé |
| 12 | Vitesse de chargement | code découpé (admin, espace client et carte chargés à la demande), polices locales, cache hors ligne |
| 13 | Contraste des couleurs | ratio ≥ 4,5:1 dans les 3 thèmes |
| 14 | Site adapté aux mobiles | conception mobile d'abord, testé sur Pixel 5 |
| 15 | Page 404 personnalisée | `/404.html` + page « Ce marché est fermé… » avec recherche |
| 16 | Liens cassés | toutes les pages publiques parcourues automatiquement : 0 lien cassé |
| 17 | Formulaires validés | nom, mot de passe (lettre + chiffre), longueurs maximales, règles Firestore côté serveur |
| 18 | Protection anti-spam | champs pièges invisibles, limite d'un signalement par minute, Firebase App Check (reCAPTCHA v3) prêt à activer |
| 19 | Mesure d'audience | retirée à la demande de l'équipe |
| 20 | Appel à l'action clair | la première page présente l'offre et mène à « Créer mon compte » ; « Payer » sur chaque formule |

### Activer l'anti-robots (App Check)
1. Créer une clé reCAPTCHA v3 sur https://www.google.com/recaptcha/admin pour le domaine du site.
2. Console Firebase › App Check : enregistrer l'application web avec la clé secrète reCAPTCHA.
3. Dépôt GitHub › Settings › Secrets and variables › Actions › Variables : créer `RECAPTCHA_SITE_KEY` (la clé de site).
4. Une fois le trafic vérifié dans App Check, activer l'application stricte pour Firestore et Functions.

## Mois gratuit et rôle des administrateurs

- **Mois offert** : chaque compte client a 30 jours d'accès complet à partir de sa création (`users/{uid}.createdAt`, imposé à l'heure du serveur par les règles). Un bandeau en haut du site affiche le compte à rebours. Une période payée commence à la fin du mois gratuit. Des rappels partent 3 jours et 1 jour avant la fin.
- **Administrateurs** : ils consultent les abonnés (qui a payé, combien, jusqu'à quand) et les paiements. Ils ne peuvent ni modifier ni supprimer un compte client, et ne gèrent aucun mot de passe.
- **Créer un administrateur** : Admin › Administrateurs › « Créer un compte administrateur ». Cela crée un nouveau compte de connexion réservé à l'administration (sans profil client). ⚠️ Republiez `firestore.rules` après cette mise à jour.
