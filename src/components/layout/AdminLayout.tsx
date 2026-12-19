import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  ShoppingBag,
  MoreHorizontal,
  Package,
  FolderTree,
  Boxes,
  Home,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import Logo from '../Logo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authErrorMessage } from '../../context/AuthContext';
import { PUBLIC_SITE_URL } from '../../lib/supabase';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/categories', label: 'Categories', icon: FolderTree },
  { to: '/stock', label: 'Stock Management', icon: Boxes },
  { to: '/homepage', label: 'Homepage Content', icon: Home },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/security', label: 'Security', icon: ShieldCheck },
];

function NavList({ onNavigate, email }: { onNavigate?: () => void; email: string }) {
  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin navigation">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-champagne-400/15 text-champagne-300'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`
          }
        >
          <Icon size={17} aria-hidden className="shrink-0" />
          <span>{label}</span>
        </NavLink>
      ))}

      <div className="my-4 border-t border-white/10" />

      <a
        href={PUBLIC_SITE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
      >
        <ExternalLink size={17} aria-hidden className="shrink-0" />
        <span>View Live Website</span>
      </a>

      <div className="mt-6 rounded-xl bg-white/5 px-3.5 py-3">
        <p className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">Signed in</p>
        <p className="mt-1 truncate text-sm text-slate-200" title={email}>
          {email}
        </p>
      </div>
    </nav>
  );
}

function SignOutButton({ onDone }: { onDone?: () => void }) {
  const { signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const handle = async () => {
    setBusy(true);
    try {
      await signOut('local');
      toast.success('You have been signed out.');
      navigate('/login', { replace: true });
      onDone?.();
    } catch (err) {
      toast.error(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handle}
      disabled={busy}
      className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-60"
    >
      <LogOut size={17} aria-hidden className="shrink-0" />
      {busy ? 'Signing out…' : 'Logout'}
    </button>
  );
}

/** Shell for all protected pages: fixed sidebar on desktop, drawer on mobile. */
export default function AdminLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ordersNotice, setOrdersNotice] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const email = user?.email ?? 'Administrator';

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen && !ordersNotice) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setDrawerOpen(false); setOrdersNotice(false); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen, ordersNotice]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) { setDrawerOpen(false); setOrdersNotice(false); } };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-navy-900 lg:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <Logo dark />
        </div>
        <NavList email={email} />
        <div className="border-t border-white/10 px-4 py-4">
          <SignOutButton />
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setDrawerOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 flex w-[17.5rem] max-w-[85vw] flex-col bg-navy-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <Logo dark />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X size={20} />
              </button>
            </div>
            <NavList email={email} onNavigate={() => setDrawerOpen(false)} />
            <div className="border-t border-white/10 px-4 py-4">
              <SignOutButton onDone={() => setDrawerOpen(false)} />
            </div>
          </div>
        </div>
      )}

      {/* Content column */}
      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="-ml-1.5 rounded-lg p-2 text-navy-800 hover:bg-navy-50"
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
          >
            <Menu size={20} />
          </button>
          <Logo compact size="sm" />
          <a
            href={PUBLIC_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg p-2 text-navy-700 hover:bg-navy-50"
            aria-label="Open the live RAFNA website"
          >
            <ExternalLink size={18} />
          </a>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-white/95 px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(11,31,58,0.08)] backdrop-blur lg:hidden">
        {[{ to: '/dashboard', label: 'Home', icon: LayoutDashboard }, { to: '/products', label: 'Products', icon: Package }].map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({isActive}) => `flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium ${isActive ? 'text-navy-900' : 'text-slate-500'}`}><Icon size={20} aria-hidden /><span>{label}</span></NavLink>)}
        <button type="button" onClick={() => setOrdersNotice(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-slate-500" aria-label="Orders, not available"><ShoppingBag size={20} aria-hidden /><span>Orders</span></button>
        <button type="button" onClick={() => setDrawerOpen(true)} aria-expanded={drawerOpen} aria-label="More navigation" className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium ${drawerOpen || !['/dashboard', '/products'].some(path => location.pathname === path || location.pathname.startsWith(`${path}/`)) ? 'text-navy-900' : 'text-slate-500'}`}><MoreHorizontal size={20} aria-hidden /><span>More</span></button>
      </nav>
      {ordersNotice && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-navy-950/50 p-4" role="presentation" onClick={() => setOrdersNotice(false)}><div role="dialog" aria-modal="true" aria-labelledby="orders-title" className="card w-full max-w-sm p-6" onClick={event => event.stopPropagation()}><h2 id="orders-title" className="section-title">Orders</h2><p className="mt-2 text-sm text-slate-600">Orders management is not available in this admin application.</p><button type="button" className="btn-primary mt-5 w-full" onClick={() => setOrdersNotice(false)}>Close</button></div></div>}
    </div>
  );
}
