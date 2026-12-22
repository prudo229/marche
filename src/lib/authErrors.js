const MAP = {
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'Mot de passe incorrect.',
  'auth/user-not-found': 'Aucun compte avec cet e-mail.',
  'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail. Connectez-vous, ou utilisez « Mot de passe oublié ».',
  'auth/weak-password': 'Mot de passe trop faible (8 caractères minimum).',
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
  'auth/requires-recent-login': 'Par sécurité, reconnectez-vous puis réessayez.',
  'auth/user-disabled': 'Ce compte a été désactivé. Contactez le support.',
  'auth/network-request-failed': 'Problème de connexion internet.',
  'auth/missing-password': 'Saisissez votre mot de passe.',
  'auth/operation-not-allowed': "La connexion par e-mail n'est pas activée dans Firebase.",
  'permission-denied': "Action refusée par la base de données : les règles Firestore du dépôt ne sont pas encore publiées.",
};
export const authError = (e) => MAP[e?.code] || e?.message?.replace(/ \[\d+\]$/, '') || 'Une erreur est survenue.';
