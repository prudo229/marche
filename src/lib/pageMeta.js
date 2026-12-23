// Titres et descriptions de chaque page (utilisés par le navigateur ET par le
// script de build qui génère une page HTML par adresse pour les moteurs de recherche).
export const APP = 'MarketDay';
export const DEFAULT_DESC = 'Les jours de marché du Bénin en un seul endroit : calendrier, comptes à rebours et alertes sur votre téléphone 3 jours, 1 jour et 1 heure avant chaque marché.';

export const PAGES = {
  '/': { title: `${APP} — Les jours de marché du Bénin`, description: DEFAULT_DESC },
  '/marches': { title: `Marchés du Bénin par département | ${APP}`, description: 'Trouvez un marché par ville, département ou produit (légumes, céréales, igname…) et consultez ses prochaines dates.', noindex: true },
  '/calendrier': { title: `Calendrier des jours de marché | ${APP}`, description: 'Tous les jours de marché des 7, 14 ou 30 prochains jours au Bénin.', noindex: true },
  '/tarifs': { title: `Abonnement à partir de 200 FCFA / mois | ${APP}`, description: "Activez les rappels de marché par e-mail et sur votre téléphone, avec votre bloc-notes d'achats, à partir de 200 FCFA par mois.", noindex: true },
  '/faq': { title: `Questions fréquentes | ${APP}`, description: 'Comment fonctionnent les rappels, le paiement, les jours de marché : toutes les réponses.', noindex: true },
  '/installer': { title: `Installer l'application | ${APP}`, description: "Installez MarketDay sur votre téléphone Android ou iPhone, ou sur votre ordinateur, en quelques secondes." },
  '/confidentialite': { title: `Politique de confidentialité | ${APP}`, description: 'Quelles données MarketDay collecte, pourquoi, combien de temps et comment exercer vos droits.' },
  '/conditions': { title: `Conditions générales | ${APP}`, description: "Conditions générales d'utilisation et de vente de MarketDay : service, abonnement, paiement, résiliation." },
  '/bloc-notes': { title: `Mon bloc-notes du marché | ${APP}`, description: "Notez ce que vous voulez acheter au marché, avec quantités et budget.", noindex: true },
  '/contact': { title: `Aide et suggestions | ${APP}`, description: "Une question, un problème ou une idée ? Écrivez à l'équipe de MarketDay." },
  '/connexion': { title: `Connexion | ${APP}`, description: 'Connectez-vous à votre espace MarketDay.', noindex: true },
  '/mot-de-passe-oublie': { title: `Mot de passe oublié | ${APP}`, description: 'Recevez un lien pour réinitialiser votre mot de passe MarketDay.', noindex: true },
  '/nouveau-mot-de-passe': { title: `Nouveau mot de passe | ${APP}`, description: 'Choisissez un nouveau mot de passe MarketDay.', noindex: true },
  '/compte': { title: `Mon espace | ${APP}`, description: '', noindex: true },
  '/admin': { title: `Administration | ${APP}`, description: '', noindex: true },
  '/paiement': { title: `Paiement | ${APP}`, description: '', noindex: true },
  '/inscription': { title: `Créer un compte gratuit | ${APP}`, description: 'Créez votre compte MarketDay gratuitement et suivez vos marchés préférés.' },
};

export function marketMeta(m) {
  return {
    title: `${m.name} (${m.locality}) — jours de marché | ${APP}`,
    noindex: true,
    description: `Prochaines dates du ${m.name} à ${m.locality} (${m.department}) : compte à rebours, localisation et rappels. ${m.description || ''}`.slice(0, 300),
  };
}
