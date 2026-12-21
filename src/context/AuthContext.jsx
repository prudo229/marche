import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, SUPER_ADMIN_UID } from '../firebase';
import { toMillis } from '../lib/dates';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubProfile = () => {};
    const unsub = onAuthStateChanged(auth, async (u) => {
      unsubProfile();
      setUser(u);
      setProfile(null);
      if (!u) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }
      // Rôle admin : administrateur principal, ou document admins/{uid}.
      let admin = u.uid === SUPER_ADMIN_UID;
      if (!admin) {
        try {
          admin = (await getDoc(doc(db, 'admins', u.uid))).exists();
        } catch {
          admin = false;
        }
      }
      setIsAdmin(admin);
      unsubProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          setProfile(snap.exists() ? { id: snap.id, ...snap.data() } : null);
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
  const accessUntil = toMillis(sub?.accessUntil || sub?.expiresAt);
  const subscription = {
    ...sub,
    expiresAtMs: toMillis(sub?.expiresAt),
    active: !!accessUntil && accessUntil > Date.now(),
  };

  const value = { user, profile, isAdmin, loading, subscription, logout: () => signOut(auth) };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
