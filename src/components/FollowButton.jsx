import { arrayRemove, arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

export default function FollowButton({ marketId, small }) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const following = profile?.followedMarkets?.includes(marketId);
  const toggle = async () => {
    if (!user) return navigate('/inscription');
    await updateDoc(doc(db, 'users', user.uid), {
      followedMarkets: following ? arrayRemove(marketId) : arrayUnion(marketId),
    });
  };
  return (
    <button className={`btn ${following ? 'btn-accent' : 'btn-primary'} ${small ? 'btn-sm' : ''}`} onClick={toggle} aria-pressed={!!following}>
      {following ? '★ Suivi' : '☆ Suivre'}
    </button>
  );
}
