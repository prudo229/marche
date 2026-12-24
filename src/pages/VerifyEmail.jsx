import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteUser, sendEmailVerification, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { authError } from '../lib/authErrors';
import { CONFIRM_SECONDS, clearPending, createProfile, flagExpired, getPending } from '../lib/signup';
import { useNow } from '../lib/useNow';
import { mmss } from './Signup';

// Compte créé mais adresse non confirmée : rien n'est accessible avant la confirmation.
// Après 2 minutes sans confirmation, l'inscription est annulée et tout recommence.
export default function VerifyEmail({ user }) {
  const navigate = useNavigate();
  const now = useNow();
  const [msg, setMsg] = useState(null);
  const working = useRef(false);
  const p = getPending();
  const pending = p?.email === user.email?.toLowerCase() ? p : null;
  const deadline = pending ? pending.at + CONFIRM_SECONDS * 1000 : 0;
  const expired = now >= deadline;

  const cancel = async () => {
    await user.reload().catch(() => {});
    if (user.emailVerified) return createProfile(user); // confirmé à la dernière seconde
    try {
      flagExpired();
      clearPending();
      navigate('/inscription', { replace: true }); // avant la suppression, qui démonte cet écran
      await deleteUser(user);
    } catch {
      flagExpired();
      clearPending();
      navigate('/inscription', { replace: true });
      await signOut(auth); // session trop ancienne pour supprimer : la prochaine inscription reprendra ce compte
    }
  };

  const tick = async () => {
    if (working.current) return;
    working.current = true;
    try {
      await user.reload();
      if (user.emailVerified) await createProfile(user);
      else {
        const at = getPending()?.at;
        if (pending && at && Date.now() >= at + CONFIRM_SECONDS * 1000) await cancel();
      }
    } catch (e) {
      // Compte supprimé entre-temps : on ne recrée pas de profil.
      if (['auth/user-not-found', 'auth/user-token-expired', 'auth/user-disabled'].includes(e.code)) return await signOut(auth);
      if (user.emailVerified) setMsg({ t: 'error', m: `Votre e-mail est confirmé, mais le compte n'a pas pu être ouvert : ${authError(e)}` });
    } finally {
      working.current = false;
    }
  };
  useEffect(() => {
    tick();
    const t = setInterval(tick, 3000);
    return () => clearInterval(t);
  }, [user]); // eslint-disable-line

  const resend = () => sendEmailVerification(user).then(() => setMsg({ t: 'ok', m: 'Nouveau message envoyé.' })).catch((e) => setMsg({ t: 'error', m: authError(e) }));

  return (
    <div className="container section">
      <div className="auth-box card center">
        <h1 className="h2">{user.emailVerified ? 'Ouverture de votre compte…' : 'Confirmez votre e-mail'}</h1>
        {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
        {!user.emailVerified && !expired && (
          <>
            <p>Un message vient d'être envoyé à <strong>{user.email}</strong>. Ouvrez-le et touchez le lien, puis revenez ici : votre compte s'ouvrira tout seul. Regardez aussi dans les courriers indésirables.</p>
            <div className="confirm-clock" role="timer" aria-label="Temps restant">{mmss(Math.min(deadline - now, CONFIRM_SECONDS * 1000))}</div>
            <button className="btn" onClick={resend}>Renvoyer le message</button>
          </>
        )}
        {!user.emailVerified && expired && (
          <>
            <p>Cette adresse n'a pas été confirmée dans les 2 minutes. Il faut recommencer la création du compte.</p>
            <button className="btn btn-primary" onClick={() => cancel().catch((e) => setMsg({ t: 'error', m: authError(e) }))}>Recommencer</button>
          </>
        )}
      </div>
    </div>
  );
}
