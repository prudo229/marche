import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, SUPER_ADMIN_UID } from '../firebase';
import { toMillis } from '../lib/dates';
import { TRIAL_MS } from '../lib/trial';
import { detachPush } from '../lib/push';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false); // vrai seulement si le serveur confirme l'absence de profil

  useEffect(() => {
    let unsubProfile = () => {};
    const unsub = onAuthStateChanged(auth, async (u) => {
      unsubProfile();
      setUser(u);
      setProfile(null);
      setProfileMissing(false);
      if (!u) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }
      // Rôle admin : administrateur principal, ou document admins/{uid}.
      setLoading(true);
      let admin = u.uid === SUPER_ADMIN_UID;
      let roleKnown = true;
      if (!admin) {
        try {
          admin = (await getDoc(doc(db, 'admins', u.uid))).exists();
        } catch {
          roleKnown = false;
        }
      }
      if (auth.currentUser?.uid !== u.uid) return; // déconnecté entre-temps
      setIsAdmin(admin);
      unsubProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          setProfile(snap.exists() ? { id: snap.id, ...snap.data() } : null);
          setProfileMissing(!snap.exists() && !snap.metadata.fromCache && roleKnown);
          setLoading(false);
        },
        () => setLoading(false)
      );
    });
    return () => {
      unsub();
      unsubProfile();
    };
  }, []);

  const sub = profile?.subscription || null;
  const now = Date.now();
  const accessUntil = toMillis(sub?.accessUntil || sub?.expiresAt);
  const paidActive = !!accessUntil && accessUntil > now;
  // Essai gratuit d'un mois (comptes clients uniquement).
  const createdMs = toMillis(profile?.createdAt);
  const trialEndsMs = createdMs ? createdMs + TRIAL_MS : 0;
  const trialActive = !isAdmin && !!trialEndsMs && trialEndsMs > now;
  const subscription = {
    ...sub,
    expiresAtMs: toMillis(sub?.expiresAt),
    paidActive,
    trialActive,
    trialEndsMs,
    trialUsed: !!createdMs && !trialActive,
    // « active » = toutes les fonctionnalités ouvertes (essai ou abonnement payé)
    active: paidActive || trialActive,
  };

  const logout = async () => {
    if (user) await Promise.race([detachPush(user.uid), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
    await signOut(auth);
  };
  const value = { user, profile, isAdmin, loading, subscription, profileMissing, logout };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
