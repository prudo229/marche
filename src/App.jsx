import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import Header from './components/Header';
import Footer from './components/Footer';
import WelcomeIntro from './components/WelcomeIntro';
import OnboardingModal from './components/OnboardingModal';
import RequireAuth from './components/RequireAuth';
import Home from './pages/Home';
import Markets from './pages/Markets';
import MarketDetail from './pages/MarketDetail';
import Calendar from './pages/Calendar';
import Pricing from './pages/Pricing';
import Faq from './pages/Faq';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import PaymentReturn from './pages/PaymentReturn';
import Install from './pages/Install';
import AuthLanding from './pages/AuthLanding';
import NotFound from './pages/NotFound';
import { Privacy, Terms } from './pages/Legal';
import CookieBanner from './components/CookieBanner';
import TrialBanner from './components/TrialBanner';
import { usePageMeta } from './lib/usePageMeta';

const Account = lazy(() => import('./pages/Account'));
const Admin = lazy(() => import('./pages/Admin'));
const Notepad = lazy(() => import('./pages/Notepad'));
import NotepadFab from './components/NotepadFab';
import { useAuth } from './context/AuthContext';
import { useData } from './context/DataContext';
import { db } from './firebase';
import { trackPageView } from './lib/visits';


// Pages accessibles sans compte : tout le reste demande d'abord de créer un compte ou de se connecter.
const PUBLIC = ['/connexion', '/inscription', '/mot-de-passe-oublie', '/confidentialite', '/conditions', '/installer'];

export default function App() {
  const { pathname } = useLocation();
  const { user, profile, loading, isAdmin } = useAuth();
  const { general } = useData();

  useEffect(() => { window.scrollTo(0, 0); trackPageView(); }, [pathname]);
  useEffect(() => {
    const h = () => trackPageView();
    window.addEventListener('jdm-consent-change', h);
    return () => window.removeEventListener('jdm-consent-change', h);
  }, []);
  usePageMeta(pathname.startsWith('/marches/') ? null : undefined);
  // Garde l'e-mail du profil aligné après un changement d'adresse confirmé.
  useEffect(() => {
    if (user && profile && user.email && profile.email !== user.email) updateDoc(doc(db, 'users', user.uid), { email: user.email }).catch(() => {});
  }, [user, profile]);

  return (
    <>
      <WelcomeIntro />
      {general?.maintenanceMessage && <div className="alert alert-warn" style={{ borderRadius: 0, margin: 0, textAlign: 'center' }}>{general.maintenanceMessage}</div>}
      <Header />
      <TrialBanner />
      <main style={{ minHeight: '70vh' }}>
        {loading ? (
          <div className="container section center muted">Chargement…</div>
        ) : !user && !PUBLIC.includes(pathname) ? (
          pathname === '/' ? <AuthLanding /> : <Navigate to="/" replace state={{ from: pathname }} />
        ) : (
        <Suspense fallback={<div className="container section center muted">Chargement…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/marches" element={<Markets />} />
            <Route path="/marches/:id" element={<MarketDetail />} />
            <Route path="/calendrier" element={<Calendar />} />
            <Route path="/tarifs" element={<Pricing />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/installer" element={<Install />} />
            <Route path="/confidentialite" element={<Privacy />} />
            <Route path="/conditions" element={<Terms />} />
            <Route path="/connexion" element={user ? <Navigate to="/" replace /> : <AuthLanding initial="connexion" />} />
            <Route path="/inscription" element={user ? <Navigate to="/" replace /> : <AuthLanding initial="inscription" />} />
            <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
            <Route path="/paiement/retour" element={<RequireAuth><PaymentReturn /></RequireAuth>} />
            <Route path="/bloc-notes" element={<RequireAuth>{isAdmin ? <Navigate to="/admin" replace /> : <Notepad />}</RequireAuth>} />
            <Route path="/compte/*" element={<RequireAuth>{isAdmin ? <Navigate to="/admin" replace /> : <Account />}</RequireAuth>} />
            <Route path="/admin/*" element={<RequireAuth admin><Admin /></RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        )}
      </main>
      <OnboardingModal />
      <NotepadFab />
      <CookieBanner />
      <Footer />
    </>
  );
}
