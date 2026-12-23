import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import NotificationBell from './NotificationBell';
import { useAuth } from '../context/AuthContext';
import { THEMES, useTheme } from '../context/ThemeContext';
import InstallButton from './InstallButton';

export default function Header() {
  const { user, isAdmin, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  return (
    <header className="header">
      <div className="container container-wide header-inner">
        <Logo />
        <span className="spacer" />
        <nav className={`nav ${open ? 'open' : ''}`} onClick={close}>
          {user && (
            <>
              <NavLink to="/" end className={({ isActive }) => `only-menu ${isActive ? 'active' : ''}`}>Accueil</NavLink>
              <NavLink to="/marches">Marchés</NavLink>
              <NavLink to="/calendrier">Calendrier</NavLink>
              {!isAdmin && <NavLink to="/bloc-notes">Bloc-notes</NavLink>}
              <NavLink to="/tarifs">Tarifs</NavLink>
              <NavLink to="/faq">FAQ</NavLink>
            </>
          )}
          {!isAdmin && <NavLink to="/contact">Aide</NavLink>}
          {user && !isAdmin && <NavLink to="/compte">Mon espace</NavLink>}
          {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          {user ? (
            <a href="/" onClick={(e) => { e.preventDefault(); logout().then(() => navigate('/')); }}>Déconnexion</a>
          ) : (
            <>
              <NavLink to="/connexion">Connexion</NavLink>
              <NavLink to="/inscription" className="btn btn-primary btn-sm" style={{ color: 'var(--primary-ink)' }}>Créer un compte</NavLink>
            </>
          )}
          <select className="theme-select" aria-label="Thème d'affichage" value={theme} onClick={(e) => e.stopPropagation()} onChange={(e) => setTheme(e.target.value)}>
            {THEMES.map((t) => <option key={t.id} value={t.id}>🎨 {t.label}</option>)}
          </select>
        </nav>
        <InstallButton className="btn btn-accent btn-sm install-pill" label={<><span className="ico" aria-hidden="true">📲 </span>Installer</>} />
        {user && <NotificationBell />}
        <button className="btn btn-sm menu-btn" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} aria-expanded={open} aria-label="Menu">{open ? '✕' : '☰'}</button>
      </div>
    </header>
  );
}
