// Titres et descriptions de chaque page (utilisés par le navigateur ET par le
// script de build qui génère une page HTML par adresse pour les moteurs de recherche).
import { LIST_INTRO, marketText } from './publicMarket.js';

export const APP = 'MarketDay';
export const DEFAULT_DESC = 'Tu ne connais pas le jour du marché de ta localité ? Calendrier des marchés du Bénin et alertes sur ton téléphone 3 jours, 1 jour et 1 heure avant chaque marché.';

export const PAGES = {
  '/': { title: `Jours de marché au Bénin : calendrier et rappels | ${APP}`, description: DEFAULT_DESC },
  '/marches': { title: `Quel jour est le marché ? Les marchés du Bénin | ${APP}`, description: `${LIST_INTRO} Dantokpa, Ouando, Lokossa, Comè, Glazoué, Savè, Parakou…` },
  '/calendrier': { title: `Calendrier des jours de marché | ${APP}`, description: 'Tous les jours de marché des 7, 14 ou 30 prochains jours au Bénin.', noindex: true },
  '/tarifs': { title: `Abonnement à partir de 200 FCFA / mois | ${APP}`, description: "Active les rappels de marché par e-mail et sur ton téléphone, avec ton bloc-notes d'achats, à partir de 200 FCFA par mois.", noindex: true },
  '/faq': { title: `Questions fréquentes | ${APP}`, description: 'Comment fonctionnent les rappels, le paiement, les jours de marché : toutes les réponses.', noindex: true },
  '/installer': { title: `Installer l'application | ${APP}`, description: "Installez MarketDay sur votre téléphone Android ou iPhone, ou sur votre ordinateur, en quelques secondes." },
  '/confidentialite': { title: `Politique de confidentialité | ${APP}`, description: 'Quelles données MarketDay collecte, pourquoi, combien de temps et comment exercer vos droits.' },
  '/conditions': { title: `Conditions générales | ${APP}`, description: "Conditions générales d'utilisation et de vente de MarketDay : service, abonnement, paiement, résiliation." },
  '/bloc-notes': { title: `Mon bloc-notes du marché | ${APP}`, description: "Notez ce que vous voulez acheter au marché, avec quantités et budget.", noindex: true },
  '/connexion': { title: `Connexion | ${APP}`, description: 'Connectez-vous à votre espace MarketDay.', noindex: true },
  '/mot-de-passe-oublie': { title: `Mot de passe oublié | ${APP}`, description: 'Recevez un lien pour réinitialiser votre mot de passe MarketDay.', noindex: true },
  '/nouveau-mot-de-passe': { title: `Nouveau mot de passe | ${APP}`, description: 'Choisissez un nouveau mot de passe MarketDay.', noindex: true },
  '/compte': { title: `Mon espace | ${APP}`, description: '', noindex: true },
  '/admin': { title: `Administration | ${APP}`, description: '', noindex: true },
  '/paiement': { title: `Paiement | ${APP}`, description: '', noindex: true },
  '/inscription': { title: `Créer un compte gratuit | ${APP}`, description: 'Crée ton compte MarketDay gratuitement et suis tes marchés préférés.' },
};

export function marketMeta(m) {
  const t = marketText(m);
  return { title: `${t.title} | ${APP}`, description: `${t.intro} ${t.about} Reçois une alerte avant le prochain jour de marché.`.replace(/\s+/g, ' ').slice(0, 300) };
}
