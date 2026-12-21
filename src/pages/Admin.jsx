import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import Dashboard from './admin/Dashboard';
import MarketsAdmin from './admin/MarketsAdmin';
import UsersAdmin from './admin/UsersAdmin';
import PaymentsAdmin from './admin/PaymentsAdmin';
import ReportsAdmin from './admin/ReportsAdmin';
import NotificationsAdmin from './admin/NotificationsAdmin';
import SettingsAdmin from './admin/SettingsAdmin';
import AdminsAdmin from './admin/AdminsAdmin';

const TABS = [
  ['tableau-de-bord', 'Tableau de bord', Dashboard],
  ['marches', 'Marchés', MarketsAdmin],
  ['utilisateurs', 'Utilisateurs', UsersAdmin],
  ['paiements', 'Abonnements & paiements', PaymentsAdmin],
  ['signalements', 'Signalements', ReportsAdmin],
  ['notifications', 'Notifications', NotificationsAdmin],
  ['parametres', 'Paramètres', SettingsAdmin],
  ['administrateurs', 'Administrateurs', AdminsAdmin],
];

export default function Admin() {
  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head">
        <div className="eyebrow">Administration</div>
        <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)' }}>Espace administrateur</h1>
      </div>
      <nav className="tabs">
        {TABS.map(([p, l]) => <NavLink key={p} to={`/admin/${p}`} className={({ isActive }) => (isActive ? 'on' : '')}>{l}</NavLink>)}
      </nav>
      <Routes>
        <Route index element={<Navigate to="tableau-de-bord" replace />} />
        {TABS.map(([p, , C]) => <Route key={p} path={p} element={<C />} />)}
      </Routes>
    </div>
  );
}
