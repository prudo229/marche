import { useEffect, useRef } from 'react';
import { NavLink, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Profile from './account/Profile';
import Security from './account/Security';
import Subscription from './account/Subscription';
import Payments from './account/Payments';
import Notepad from './Notepad';
import Followed from './account/Followed';
import NotificationPrefs from './account/NotificationPrefs';
import { formatDateTime } from '../lib/dates';

const ShoppingList = () => <Notepad embedded />;

const TABS = [
  ['marches', 'Mes marchés', Followed],
  ['liste', '📝 Bloc-notes', ShoppingList],
  ['abonnement', 'Abonnement', Subscription],
  ['paiements', 'Paiements', Payments],
  ['notifications', 'Notifications', NotificationPrefs],
  ['profil', 'Profil', Profile],
  ['securite', 'Sécurité', Security],
];

export default function Account() {
  const { user, profile, subscription } = useAuth();
  // Sur téléphone, l'onglet ouvert reste visible dans la barre qui défile.
  const tabs = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const on = tabs.current?.querySelector('.on');
    if (on) tabs.current.scrollLeft = on.offsetLeft - (tabs.current.clientWidth - on.offsetWidth) / 2;
  }, [pathname]);
  const soon = subscription.paidActive && subscription.expiresAtMs - Date.now() < 3 * 86400000;
  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head">
        <div className="eyebrow">Mon espace</div>
        <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)' }}>Bonjour {profile?.firstName || user.displayName || ''} 👋</h1>
        <div className="row">
          {subscription.paidActive ? <span className="badge badge-ok">Abonné jusqu'au {formatDateTime(subscription.expiresAt)}</span> : subscription.trialActive ? <span className="badge badge-ok">🎁 Mois gratuit jusqu'au {formatDateTime(subscription.trialEndsMs)}</span> : <span className="badge badge-warn">Mode gratuit limité</span>}
          {!user.emailVerified && <span className="badge badge-warn">E-mail non vérifié</span>}
        </div>
        {soon && <div className="alert alert-warn" style={{ marginTop: '1rem' }}>Votre abonnement expire bientôt. <NavLink to="/compte/abonnement">Renouveler maintenant</NavLink></div>}
      </div>
      <nav className="tabs tabs-slide" ref={tabs}>
        {TABS.map(([path, label]) => <NavLink key={path} to={`/compte/${path}`} className={({ isActive }) => (isActive ? 'on' : '')}>{label}</NavLink>)}
      </nav>
      <Routes>
        <Route index element={<Navigate to="marches" replace />} />
        {TABS.map(([path, , C]) => <Route key={path} path={path} element={<C />} />)}
      </Routes>
    </div>
  );
}
