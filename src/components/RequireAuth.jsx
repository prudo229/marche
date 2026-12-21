import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RequireAuth({ children, admin = false }) {
  const { user, isAdmin, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="container section center muted">Chargement…</div>;
  if (!user) return <Navigate to="/connexion" replace state={{ from: loc.pathname }} />;
  if (admin && !isAdmin) return <div className="container section center"><h2>Accès réservé</h2><p className="muted">Cet espace est réservé aux administrateurs.</p></div>;
  return children;
}
