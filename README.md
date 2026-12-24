# MarketDay

Site qui indique aux étudiants, acheteurs et commerçants du Bénin **quel jour se tient chaque marché**,
et qui les prévient 3 jours, 1 jour et 1 heure avant l'ouverture.

**Adresse officielle : https://marketday-benin.link229.workers.dev**

Ce dépôt est la source du site : **ne pas le supprimer**. Chaque envoi sur la branche `main` est mis en ligne
automatiquement par Cloudflare en deux ou trois minutes.

## Comment c'est construit

| Partie | Outil | Dossier |
|---|---|---|
| Site (téléphone, tablette, ordinateur, installable) | React + Vite | `src/`, `public/`, `index.html` |
| Serveur : rappels, e-mails, notifications, paiements, codes d'inscription, pages pour Google | Cloudflare Workers | `worker/` |
| Comptes et base de données | Firebase (Authentication + Firestore), projet `marche-4e224` | `firestore.rules`, `firestore.indexes.json` |
| Notifications sur le téléphone | OneSignal | `worker/onesignal.js`, `src/lib/push.js`, `public/push/` |
| E-mails | Gmail (`pionniermodeste@gmail.com`) | `worker/mail.js`, `worker/emails.js`, `worker/smtp.js` |
| Paiements | BATHOS Pay | `worker/payments.js` |

## Ce que contient le site

| Espace | Fonctionnalités |
|---|---|
| Visiteur | Présentation, pages publiques des marchés (nom, lieu, rythme ; la prochaine date demande un compte gratuit), création de compte |
| Client | Marchés par département, recherche, carte, calendrier, comptes à rebours, marchés suivis (★), bloc-notes d'achats, rappels (téléphone, e-mail, cloche), abonnement, reçus, profil, sécurité, signalement d'erreur |
| Administrateur | Tableau de bord, marchés et jours exceptionnels, abonnés (consultation), paiements (export CSV), signalements, réglages des rappels, formules et prix, comptes administrateurs |

- **Jours de marché** : un jour où le marché s'est tenu et son rythme suffisent, les suivants en sont déduits.
  « Tous les 5 jours » se compte jour du marché compris (22 → 26).
- **Mois offert** : 30 jours d'accès complet à partir de la création du compte. Une période payée commence après.
- **Administrateurs** : ils consultent les comptes clients mais ne peuvent ni les modifier ni voir un mot de passe.
  Pour supprimer un client : Firebase › Authentication. Ses données sont effacées par le serveur dans l'heure ; ses paiements sont conservés.

## Réglages en ligne

### Cloudflare
Les réglages publics sont dans `wrangler.jsonc`. Les clés secrètes se saisissent **uniquement** dans
Cloudflare › marketday-benin › Paramètres › Variables et secrets, jamais dans ce dépôt :

| Nom | Rôle |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | contenu du fichier JSON de la clé de service Firebase |
| `ONESIGNAL_API_KEY` | clé API de l'application OneSignal |
| `GMAIL_APP_PASSWORD` | mot de passe d'application du compte Gmail |
| `BATHOS_SECRET_KEY` | clé API secrète du compte marchand BATHOS Pay |
| `BATHOS_WEBHOOK_SECRET` | secret du webhook BATHOS Pay |

Webhook à déclarer chez BATHOS Pay : `https://marketday-benin.link229.workers.dev/api/paiement/bathos`

### Firebase
Après une modification de `firestore.rules` : console Firebase › Firestore › Règles, coller le fichier, **Publier**.

### Vérifier que tout marche
https://marketday-benin.link229.workers.dev/api/etat indique l'état de chaque partie du serveur.

## Limites des forfaits gratuits

| Service | Limite | Ce que fait le site |
|---|---|---|
| Cloudflare | 50 appels extérieurs par passage | le serveur compte ses appels ; la suite part 5 minutes plus tard (`worker/budget.js`) |
| Gmail | 500 e-mails par 24 heures | 350 au plus pour les rappels, le reste est gardé pour les codes et les mots de passe |
| Firestore | 50 000 lectures et 20 000 écritures par jour | recherches groupées |

## Développement

```bash
npm install
npm run dev      # site en local
npm test         # tests du serveur
npm run build    # construction, comme sur Cloudflare
```

L'anti-robots Firebase App Check est prêt : il s'active en donnant la clé de site reCAPTCHA v3 à la construction (`VITE_RECAPTCHA_SITE_KEY`).
