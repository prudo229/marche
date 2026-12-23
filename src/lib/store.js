// Accès à la base sans retarder l'affichage : la bibliothèque est téléchargée une seule fois, à la première demande.
let ready;
export const store = () => (ready ||= import('../db').catch((e) => { ready = undefined; throw e; }));

/** Modifie la fiche du client connecté. `patch` : champs, ou fonction recevant les outils de la base. */
export async function updateUser(uid, patch) {
  const s = await store();
  await s.updateDoc(s.doc(s.db, 'users', uid), typeof patch === 'function' ? patch(s) : patch);
}
