import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Bouton flottant pour ouvrir le bloc-notes depuis n'importe quelle page.
export default function NotepadFab() {
  const { user, isAdmin } = useAuth();
  const { pathname } = useLocation();
  if (!user || isAdmin || pathname.startsWith('/bloc-notes') || pathname.startsWith('/admin') || pathname === '/compte/liste') return null;
  return <Link to="/bloc-notes" className="notepad-fab" title="Mon bloc-notes" aria-label="Ouvrir mon bloc-notes du marché"><span aria-hidden="true">📝</span><span className="fab-txt">Bloc-notes</span></Link>;
}
