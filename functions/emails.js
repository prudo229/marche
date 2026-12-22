// Textes des e-mails professionnels, rédigés à partir du cahier des charges.
import { CONTACT_EMAIL } from './messaging.js';

export const codeEmail = (firstName, code) => ({
  subject: `Let's Work : ${code}`,
  title: `Bonjour ${firstName},`,
  paragraphs: ['Voici votre code de confirmation :'],
  code,
  after: ['Il est valable 2 minutes. Passé ce délai, recommencez la création du compte.', "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."],
});

export const resetEmail = (firstName, code) => ({
  title: `Bonjour ${firstName || ''}`.trim() + ',',
  paragraphs: ['Vous avez demandé à changer le mot de passe de votre compte MarketDay. Touchez le bouton ci-dessous pour en choisir un nouveau.'],
  cta: { label: 'Choisir un nouveau mot de passe', path: `/nouveau-mot-de-passe#code=${encodeURIComponent(code)}` },
  after: ["Ce lien est valable 1 heure et ne sert qu'une fois.", "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé."],
});

export const welcomeEmail = (u) => ({
  title: `Bienvenue ${u.firstName || ''}, votre compte est confirmé`,
  paragraphs: [
    'Nous vous remercions de votre confiance. Votre compte MarketDay est maintenant actif.',
    "MarketDay réunit en un seul endroit les jours de marché du Bénin, pour vous éviter les déplacements inutiles, les pertes de temps et les frais de transport.",
    'Votre premier mois est offert : toutes les fonctionnalités sont ouvertes pendant 30 jours, sans engagement.',
  ],
  list: [
    'Consultez le calendrier des marchés et leurs comptes à rebours.',
    "Suivez vos marchés avec l'étoile ★ pour être prévenu automatiquement avant leur ouverture.",
    'Préparez vos achats dans votre bloc-notes.',
  ],
  cta: { label: 'Choisir mes marchés', path: '/marches' },
  after: [`Une suggestion ou une difficulté ? Écrivez-nous depuis la page « Aide et suggestions » ou à ${CONTACT_EMAIL}.`],
});

export const subscriptionEmail = (u, { first, planName, amount, receipt, start, end }) => ({
  title: first ? 'Votre abonnement est activé' : 'Votre abonnement est renouvelé',
  paragraphs: [
    `Bonjour ${u.firstName || ''},`,
    'Nous confirmons la bonne réception de votre paiement. Voici votre reçu électronique :',
  ],
  rows: [
    ['Formule', planName],
    ['Montant payé', `${Number(amount).toLocaleString('fr-FR')} FCFA`],
    ['Début de la période', start],
    ['Valable jusqu’au', end],
    ['Reçu n°', receipt],
  ],
  list: [
    'Alertes automatiques avant chaque marché suivi, par e-mail et sur votre téléphone.',
    'Bloc-notes d’achats avec quantités et budget.',
    'Historique de vos paiements dans Mon espace › Paiements.',
  ],
  cta: { label: 'Ouvrir mon espace', path: '/compte' },
  after: ['Vous serez prévenu 3 jours, 1 jour et 2 heures avant l’expiration. Le renouvellement n’est jamais automatique : il se fait dans Mon espace › Abonnement, bouton « Payer ».'],
});
