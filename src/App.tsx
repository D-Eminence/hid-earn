import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import {
  Building2,
  ChartNoAxesCombined,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  ReceiptText,
  Settings as SettingsIcon,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './lib/auth';
import { client, useSnapshot } from './lib/api';
import { WorkspaceContext } from './lib/workspace';
import { Alert, Button, Empty, Loading, Toast } from './components/ui';
import { AuthPage } from './pages/Auth';
import { Agreement } from './pages/Agreement';
const Overview = lazy(() => import('./pages/Overview').then((m) => ({ default: m.Overview })));
import {
  AggregatorDetails,
  Aggregators,
  Facilities,
  FacilityDetails,
  Services,
  Settings,
} from './pages/Operations';
import { Commissions, Payments } from './pages/Finance';
import { Reports } from './pages/Reports';
import { Brand } from './components/Brand';
function Shell() {
  const { profile, session, loading, error, reload } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <Navigate to="/login" replace />;
  if (error || !profile)
    return (
      <main className="access-error">
        <Alert>{error || 'Profile unavailable'}</Alert>
        <Button secondary onClick={reload}>
          Retry
        </Button>
        <Button onClick={() => client().auth.signOut()}>Sign out</Button>
      </main>
    );
  return <DataShell profile={profile} userId={session.user.id} />;
}
function DataShell({
  profile,
  userId,
}: {
  profile: import('./lib/types').Profile;
  userId: string;
}) {
  const [mobile, setMobile] = useState(false),
    [toast, setToast] = useState('');
  const cache = useQueryClient();
  const location = useLocation();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => setMobile(false), [location.pathname]);
  useEffect(() => {
    if (mobile) drawer.current?.showModal();
    else drawer.current?.close();
  }, [mobile]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  const query = useSnapshot(userId);
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <main className="access-error">
        <Alert>Could not load your workspace: {query.error.message}</Alert>
        <Button onClick={() => query.refetch()}>Retry</Button>
        <Button secondary onClick={() => client().auth.signOut()}>
          Sign out
        </Button>
      </main>
    );
  const admin = profile.role === 'admin';
  const nav = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    ...(profile.role !== 'field'
      ? [{ to: '/aggregators', label: admin ? 'Aggregators' : 'My team', icon: Users }]
      : []),
    {
      to: '/facilities',
      label: profile.role === 'field' ? 'My facilities' : 'Facilities',
      icon: Building2,
    },
    ...(admin ? [{ to: '/services', label: 'Services', icon: Network }] : []),
    { to: '/commissions', label: admin ? 'Commissions' : 'Earnings', icon: ChartNoAxesCombined },
    { to: '/payments', label: admin ? 'Payments' : 'Payment history', icon: Wallet },
    { to: '/reports', label: 'Reports', icon: ReceiptText },
  ];
  const active =
    nav.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))
      ?.label || (admin ? 'Settings' : 'Profile');
  const liveProfile = query.data.profiles.find((p) => p.id === profile.id) || profile;
  const snapshot = query.data as typeof query.data & {
    agreement_versions?: { version: string; is_active: boolean }[];
    agreement_acceptances?: { profile_id: string; agreement_version: string }[];
  };
  const versions = snapshot.agreement_versions ?? [];
  const acceptances = snapshot.agreement_acceptances ?? [];
  const activeVersion = versions.find((v) => v.is_active)?.version;
  const hasAccepted =
    !!activeVersion &&
    acceptances.some((a) => a.profile_id === profile.id && a.agreement_version === activeVersion);
  const needsAgreement = !admin && !!activeVersion && !hasAccepted;

  const content = needsAgreement && location.pathname !== '/agreement' ? <Navigate to="/agreement" replace /> : <Outlet />;

  const sidebar = (isMobile = false) => (
    <>
      <Link className="brand" to="/">
        <Brand />
        {isMobile && (
          <button
            type="button"
            aria-label="Close navigation"
            className="icon-button"
            onClick={(e) => {
              e.preventDefault();
              setMobile(false);
            }}
          >
            <X size={19} />
          </button>
        )}
      </Link>
      <div className="workspace-badge">
        <span className="workspace-icon">
          <ShieldCheck size={18} />
        </span>
        <div>
          <strong>{admin ? 'Health ID workspace' : 'Partner workspace'}</strong>
          <small>
            {admin
              ? 'Administrator'
              : profile.role === 'master'
                ? 'Master aggregator'
                : 'Field aggregator'}
          </small>
        </div>
      </div>
      <span className="nav-label">WORKSPACE</span>
      <nav aria-label="Main navigation">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}>
            <n.icon size={19} strokeWidth={1.7} />
            {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="network-note">
          <span className="small-mark">
            <Brand compact />
          </span>
          <strong>Growing together.</strong>
          <p>
            One connection at a time.
            <br />
            One healthier community.
          </p>
        </div>
        <NavLink className="settings-link" to="/settings">
          <SettingsIcon size={18} />
          {admin ? 'Settings' : 'My profile'}
        </NavLink>
        <div className="account">
          <span className="avatar">{liveProfile.full_name.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong>{liveProfile.full_name}</strong>
            <small>{liveProfile.email}</small>
          </div>
          <button
            className="icon-button"
            aria-label="Sign out"
            onClick={() => client().auth.signOut()}
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </>
  );
  return (
    <WorkspaceContext.Provider
      value={{
        db: query.data,
        profile: liveProfile,
        notify: setToast,
        refresh: async () => {
          await cache.invalidateQueries({ queryKey: ['workspace', userId] });
        },
      }}
    >
      <div className="app-shell">
        <aside className="sidebar">{sidebar()}</aside>
        <dialog className="mobile-drawer" ref={drawer} onCancel={() => setMobile(false)}>
          {sidebar(true)}
        </dialog>
        <div className="main-column">
          <header className="topbar">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb">
              Workspace <ChevronRight size={14} /> <strong>{active}</strong>
            </span>
            <div className="topbar-right">
              <span className="live-indicator">
                <i /> {admin ? 'Admin workspace' : 'Partner workspace'}
              </span>
              <Link to="/settings" className="avatar" aria-label="Your profile">
                {liveProfile.full_name.slice(0, 2).toUpperCase()}
              </Link>
            </div>
          </header>
          <main className="page-content">
            <Suspense fallback={<Loading />}>{content}</Suspense>
          </main>
          <footer className="app-footer">
            Health ID Partner Hub <span>Building a more connected healthcare ecosystem.</span>
          </footer>
        </div>
      </div>
      <Toast message={toast} />
    </WorkspaceContext.Provider>
  );
}
function Guard({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const { profile } = useAuth();
  return profile && roles.includes(profile.role) ? children : <Navigate to="/" replace />;
}
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/auth/callback" element={<AuthPage callback />} />
      <Route path="/agreement" element={<Agreement />} />
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route
          path="aggregators"
          element={
            <Guard roles={['admin', 'master']}>
              <Aggregators />
            </Guard>
          }
        />
        <Route
          path="aggregators/:id"
          element={
            <Guard roles={['admin', 'master']}>
              <AggregatorDetails />
            </Guard>
          }
        />
        <Route path="facilities" element={<Facilities />} />
        <Route path="facilities/:id" element={<FacilityDetails />} />
        <Route
          path="services"
          element={
            <Guard roles={['admin']}>
              <Services />
            </Guard>
          }
        />
        <Route path="commissions" element={<Commissions />} />
        <Route path="payments" element={<Payments />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route
          path="*"
          element={
            <Empty
              title="Page not found"
              description="Choose a page from the workspace navigation."
            />
          }
        />
      </Route>
    </Routes>
  );
}
