import { Navigate, useLocation } from 'react-router-dom';
import Loading from './Loading';
import { useAuth } from '../context/AuthContext';

export default function RequireAuth({ children, admin = false }) {
  const { user, isAdmin, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/connexion" replace state={{ from: loc.pathname + loc.search }} />;
  if (admin && !isAdmin) return <div className="container section center"><h1 className="h2">Accès réservé</h1><p className="muted">Cet espace est réservé aux administrateurs.</p></div>;
  return children;
}
