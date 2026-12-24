// {prix} : prix de la formule d'un mois la moins chère, tel qu'il est réglé dans l'administration.
const LIST = [
  ['À quoi sert MarketDay ?', "À connaître à l'avance les jours de fonctionnement des marchés du Bénin, pour que tu ne te déplaces pas un jour où le marché n'est pas ouvert. L'idée est née du problème que vivent les étudiants de Lokossa."],
  ['La consultation des marchés est-elle gratuite ?', "Oui. Une fois ton compte créé, tu peux consulter les marchés, leurs localités et leurs prochaines dates. L'abonnement ajoute les rappels personnalisés et le bloc-notes d'achats."],
  ['Combien coûte l’abonnement ?', "Le premier mois est offert : à la création de ton compte, tu as 30 jours d'accès gratuit à toutes les fonctionnalités. Ensuite, l'abonnement coûte à partir de {prix} FCFA par mois ; les formules sont sur la page Tarifs. Rien n'est prélevé automatiquement."],
  ['Comment payer ?', "Par Mobile Money ou carte via notre prestataire de paiement sécurisé BATHOS Pay. Ton abonnement s'active automatiquement dès que le paiement est confirmé par le prestataire."],
  ['Comment les jours de marché sont-ils calculés ?', "À partir d'un jour où le marché s'est tenu et de son rythme (par exemple tous les 5 jours, jour du marché compris). Si un marché est annulé ou déplacé, notre équipe corrige le calendrier. Tu peux signaler une erreur depuis la fiche du marché."],
  ['Quand vais-je recevoir les rappels ?', "Pour chaque marché que tu suis (★), tu reçois une alerte sur ton téléphone et par e-mail 3 jours, 1 jour et 1 heure avant son ouverture. Tu choisis les alertes et les canaux (e-mail, téléphone, application) dans Mon espace › Notifications."],
  ['Comment recevoir les alertes sur mon téléphone ?', "Installe l'application, puis active « Notifications sur ce téléphone » dans Mon espace › Notifications. Les alertes arrivent même quand l'application est fermée."],
  ['Que se passe-t-il quand mon abonnement expire ?', "Tu es prévenu 3 jours, 1 jour et 2 heures avant. À l'expiration, les rappels et le bloc-notes sont suspendus jusqu'au renouvellement ; la consultation reste libre."],
  ['Une date est fausse, comment la signaler ?', "Depuis la fiche du marché, utilise « Signaler une erreur ». L'équipe vérifie chaque retour avant de corriger le calendrier."],
  ['Comment changer mon nom, mon e-mail ou mon mot de passe ?', "Dans « Mon espace », onglets Profil et Sécurité. Un mot de passe oublié se réinitialise depuis la page de connexion."],
];
export const FAQ_COUNT = LIST.length;
export const faq = (price) => LIST.map(([q, a]) => [q, a.replace('{prix}', price)]);
