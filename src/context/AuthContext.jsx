import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth, SUPER_ADMIN_UID } from '../firebase';
import { store } from '../lib/store';
import { toMillis } from '../lib/dates';
import { TRIAL_MS } from '../lib/trial';
import { detachPush } from '../lib/push';

const AuthCtx = createContext(null);

const KEY = 'md-session';
const plain = (v) => (v?.toMillis ? v.toMillis() : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v);
const remember = (uid, isAdmin, profile) => { try { localStorage.setItem(KEY, JSON.stringify({ uid, isAdmin, profile: plain(profile) })); } catch { /* stockage plein ou bloqué */ } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* stockage bloqué */ } };
function remembered(uid) {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.uid === uid ? s : null; } catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false); // vrai seulement si le serveur confirme l'absence de profil

  useEffect(() => {
    let stop = () => {};
    const unsub = onAuthStateChanged(auth, (u) => {
      stop();
      let alive = true, stopProfile = () => {};
      stop = () => { alive = false; stopProfile(); };
      setUser(u);
      setProfileMissing(false);
      if (!u) {
        forget();
        setProfile(null);
        setIsAdmin(false);
        setLoading(false);
        return;
      }
      // Rôle et profil sont lus en même temps. En attendant la réponse, on affiche ceux de la dernière visite :
      // ils ne donnent aucun droit, les règles de la base vérifient tout de leur côté.
      const saved = remembered(u.uid);
      const main = u.uid === SUPER_ADMIN_UID;
      setProfile(saved?.profile || null);
      setIsAdmin(main || !!saved?.isAdmin);
      setLoading(!saved);
      const role = { done: main, known: main, admin: main };
      const prof = { done: false, data: null, missing: false };
      const settle = () => {
        if (!alive || !role.done || !prof.done) return; // déconnecté, ou réponse incomplète
        setProfileMissing(prof.missing && role.known);
        setLoading(false);
        if (role.known && (role.admin || prof.data)) remember(u.uid, role.admin, prof.data);
      };
      store().then(({ db, doc, getDoc, onSnapshot }) => {
        if (!alive) return;
        if (!main) {
          // Rôle admin : administrateur principal, ou document admins/{uid}.
          getDoc(doc(db, 'admins', u.uid))
            .then((d) => { role.known = true; role.admin = d.exists(); if (alive) setIsAdmin(role.admin); })
            .catch(() => {})
            .finally(() => { role.done = true; settle(); });
        }
        stopProfile = onSnapshot(
          doc(db, 'users', u.uid),
          (snap) => {
            prof.data = snap.exists() ? { id: snap.id, ...snap.data() } : null;
            prof.missing = !snap.exists() && !snap.metadata.fromCache;
            prof.done = true;
            if (prof.data || prof.missing) setProfile(prof.data);
            settle();
          },
          () => { prof.done = true; settle(); }
        );
      }).catch(() => { if (alive) setLoading(false); });
    });
    return () => {
      unsub();
      stop();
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
