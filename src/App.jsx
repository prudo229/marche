import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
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

const Account = lazy(() => import('./pages/Account'));
const Admin = lazy(() => import('./pages/Admin'));
import { useAuth } from './context/AuthContext';
import { useData } from './context/DataContext';
import { db } from './firebase';
import { trackVisit } from './lib/visits';

function NotFound() {
  return <div className="container section center"><h2>Page introuvable</h2><a href="#/">Retour à l'accueil</a></div>;
}

export default function App() {
  const { pathname } = useLocation();
  const { user, profile } = useAuth();
  const { general } = useData();

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { trackVisit(); }, []);
  // Garde l'e-mail du profil aligné après un changement d'adresse confirmé.
  useEffect(() => {
    if (user && profile && user.email && profile.email !== user.email) updateDoc(doc(db, 'users', user.uid), { email: user.email }).catch(() => {});
  }, [user, profile]);

  return (
    <>
      <WelcomeIntro />
      {general?.maintenanceMessage && <div className="alert alert-warn" style={{ borderRadius: 0, margin: 0, textAlign: 'center' }}>{general.maintenanceMessage}</div>}
      <Header />
      <main style={{ minHeight: '70vh' }}>
        <Suspense fallback={<div className="container section center muted">Chargement…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/marches" element={<Markets />} />
          <Route path="/marches/:id" element={<MarketDetail />} />
          <Route path="/calendrier" element={<Calendar />} />
          <Route path="/tarifs" element={<Pricing />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/connexion" element={<Login />} />
          <Route path="/inscription" element={<Signup />} />
          <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
          <Route path="/paiement/retour" element={<RequireAuth><PaymentReturn /></RequireAuth>} />
          <Route path="/compte/*" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="/admin/*" element={<RequireAuth admin><Admin /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      <OnboardingModal />
      <Footer />
    </>
  );
}
