import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import WelcomeIntro from './components/WelcomeIntro';
import OnboardingModal from './components/OnboardingModal';
import PushPrompt from './components/PushPrompt';
import ErrorBoundary from './components/ErrorBoundary';
import Loading from './components/Loading';
import RequireAuth from './components/RequireAuth';
import Home from './pages/Home';
import Markets from './pages/Markets';
import Calendar from './pages/Calendar';
import Pricing from './pages/Pricing';
import Faq from './pages/Faq';
import ForgotPassword from './pages/ForgotPassword';
import AuthLanding from './pages/AuthLanding';
import Welcome from './pages/Welcome';
import VerifyEmail from './pages/VerifyEmail';
import NotFound from './pages/NotFound';
import TrialBanner from './components/TrialBanner';
import { usePageMeta } from './lib/usePageMeta';

const loadAccount = () => import('./pages/Account');
const loadAdmin = () => import('./pages/Admin');
const loadNotepad = () => import('./pages/Notepad');
const loadMarket = () => import('./pages/MarketDetail');
const Account = lazy(loadAccount);
const Admin = lazy(loadAdmin);
const Notepad = lazy(loadNotepad);
const MarketDetail = lazy(loadMarket);
const PublicMarkets = lazy(() => import('./pages/PublicMarkets'));
const Install = lazy(() => import('./pages/Install'));
const NewPassword = lazy(() => import('./pages/NewPassword'));
const PaymentReturn = lazy(() => import('./pages/PaymentReturn'));
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
import NotepadFab from './components/NotepadFab';
import { useAuth } from './context/AuthContext';
import { useData } from './context/DataContext';
import { updateUser } from './lib/store';
import { refreshPush } from './lib/push';


// Pages accessibles sans compte : tout le reste demande d'abord de créer un compte ou de se connecter.
const PUBLIC = ['/connexion', '/inscription', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/confidentialite', '/conditions', '/installer'];

export default function App() {
  const { pathname: rawPath, search, state } = useLocation();
  const pathname = rawPath.replace(/(.)\/$/, '$1'); // l'hébergeur ajoute parfois une barre finale
  const { user, profile, profileMissing, loading, isAdmin } = useAuth();
  const home = state?.from || '/'; // page demandée avant la connexion
  const { general } = useData();

  // Nouvelle page : on remonte en haut. Pas en changeant d'onglet dans Mon espace ou l'administration,
  // ni avec le bouton « retour », où le navigateur retrouve sa place.
  const nav = useNavigationType();
  const last = useRef(pathname);
  useEffect(() => {
    const section = (p) => /^\/(compte|admin)\//.exec(p)?.[1];
    const same = section(pathname) && section(pathname) === section(last.current);
    last.current = pathname;
    if (nav !== 'POP' && !same) window.scrollTo(0, 0);
  }, [pathname, nav]);
  usePageMeta(pathname.startsWith('/marches') ? null : undefined);
  // Garde l'e-mail du profil aligné après un changement d'adresse confirmé.
  useEffect(() => {
    if (user && profile && user.email && profile.email !== user.email) updateUser(user.uid, { email: user.email }).catch(() => {});
  }, [user, profile]);
  const uid = user?.uid;
  // Une fois la page affichée, on télécharge d'avance les écrans du compte : ils s'ouvrent ensuite aussitôt.
  useEffect(() => {
    if (!uid || loading || navigator.connection?.saveData) return undefined;
    const t = setTimeout(() => {
      window.mdPrefetch = true; // un échec ici est sans importance (voir index.html)
      Promise.allSettled(isAdmin ? [loadAdmin()] : [loadMarket(), loadAccount(), loadNotepad()]).finally(() => { window.mdPrefetch = false; });
    }, 3000);
    return () => clearTimeout(t);
  }, [uid, loading, isAdmin]);
  useEffect(() => { if (uid) refreshPush(uid).catch(() => {}); }, [uid]);

  return (
    <>
      {pathname === '/' && <WelcomeIntro />}
      {general?.maintenanceMessage && <div className="alert alert-warn" style={{ borderRadius: 0, margin: 0, textAlign: 'center' }}>{general.maintenanceMessage}</div>}
      <Header />
      <TrialBanner />
      <main style={{ minHeight: '70vh' }}>
        {loading ? (
          <Loading cards={3} />
        ) : !user && !PUBLIC.includes(pathname) ? (
          pathname === '/' ? <Welcome /> : /^\/marches(\/|$)/.test(pathname) ? (
            <ErrorBoundary page={pathname}>
              <Suspense fallback={<Loading />}>
                <Routes>{['/marches', '/marches/:id'].map((p) => <Route key={p} path={p} element={<PublicMarkets />} />)}</Routes>
              </Suspense>
            </ErrorBoundary>
          ) : <Navigate to="/" replace state={{ from: pathname + search }} />
        ) : user && !isAdmin && profileMissing && !['/confidentialite', '/conditions', '/nouveau-mot-de-passe'].includes(pathname) ? (
          <VerifyEmail key={user.uid} user={user} />
        ) : (
        <ErrorBoundary page={pathname}>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={state?.from ? <Navigate to={home} replace /> : <Home />} />
            <Route path="/marches" element={<Markets />} />
            <Route path="/marches/:id" element={<MarketDetail />} />
            <Route path="/calendrier" element={<Calendar />} />
            <Route path="/tarifs" element={<Pricing />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/contact" element={<Navigate to="/" replace />} />
            <Route path="/installer" element={<Install />} />
            <Route path="/confidentialite" element={<Privacy />} />
            <Route path="/conditions" element={<Terms />} />
            <Route path="/connexion" element={user ? <Navigate to={home} replace /> : <AuthLanding tab="connexion" />} />
            <Route path="/inscription" element={user ? <Navigate to={home} replace /> : <AuthLanding tab="inscription" />} />
            <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
            <Route path="/nouveau-mot-de-passe" element={<NewPassword />} />
            <Route path="/paiement/retour" element={<RequireAuth><PaymentReturn /></RequireAuth>} />
            <Route path="/bloc-notes" element={<RequireAuth>{isAdmin ? <Navigate to="/admin" replace /> : <Notepad />}</RequireAuth>} />
            <Route path="/compte/*" element={<RequireAuth>{isAdmin ? <Navigate to="/admin" replace /> : <Account />}</RequireAuth>} />
            <Route path="/admin/*" element={<RequireAuth admin><Admin /></RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </ErrorBoundary>
        )}
      </main>
      <OnboardingModal />
      <PushPrompt />
      <NotepadFab />
      <Footer />
    </>
  );
}
