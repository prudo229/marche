import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { updateUser } from '../lib/store';
import { useAuth } from '../context/AuthContext';

export default function FollowButton({ marketId, small }) {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const following = profile?.followedMarkets?.includes(marketId);
  const toggle = async () => {
    if (!user) return navigate('/inscription');
    setBusy(true);
    try {
      await updateUser(user.uid, (s) => ({ followedMarkets: following ? s.arrayRemove(marketId) : s.arrayUnion(marketId) }));
    } catch {
      alert("L'enregistrement a échoué. Vérifiez votre connexion, puis réessayez.");
    } finally {
      setBusy(false);
    }
  };
  if (isAdmin) return null; // un administrateur n'a pas de marchés suivis
  return (
    <button className={`btn ${following ? 'btn-accent' : 'btn-primary'} ${small ? 'btn-sm' : ''}`} onClick={toggle} disabled={busy} aria-pressed={!!following}>
      {following ? '★ Suivi' : '☆ Suivre'}
    </button>
  );
}
