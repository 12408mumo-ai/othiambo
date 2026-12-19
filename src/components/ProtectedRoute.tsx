import { useEffect, useState } from 'react';
import { requireClient } from '../lib/supabase';
import { checkAdminAccess, type AdminAccess } from '../lib/adminAuthorization';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './ui/primitives';
import Logo from './Logo';

/**
 * Guards every admin route: unauthenticated visitors are sent to /login,
 * preserving the page they originally requested.
 */
export default function ProtectedRoute() {
  const { initialising, session, configured } = useAuth();
  const location = useLocation();
  // Bind results to the access token, so a previous user's result cannot
  // briefly authorize a replacement session before the effect runs.
  const [result, setResult] = useState<{ token: string; path: string; status: AdminAccess } | null>(null);
  const token = session?.access_token;
  const userId = session?.user.id;
  useEffect(() => {
    let cancelled = false;
    if (!token || !userId) return;
    let sequence = 0;
    const check = () => {
      const current = ++sequence;
      setResult(null);
      void checkAdminAccess(requireClient(), userId).then(status => {
        if (!cancelled && current === sequence) setResult({ token, path: location.pathname, status });
      });
    };
    check();
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); };
  }, [token, userId, location.pathname]);

  if (initialising) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas">
        <Logo />
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
        <div className="card max-w-lg p-7">
          <Logo />
          <h1 className="mt-5 font-display text-xl font-semibold text-navy-900">Configuration required</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            This deployment is missing its Supabase environment variables. Set{' '}
            <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_URL</code> and{' '}
            <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code> (or <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_ANON_KEY</code>) in the hosting
            environment (Vercel → Project → Settings → Environment Variables), then redeploy.
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!result || result.token !== token || result.path !== location.pathname) return <Spinner label="Checking account security…" />;
  if (result.status === 'denied') return <div className="p-8">This account does not have a visible administrator role. Check your administrator membership and access permissions. <button className="underline" onClick={() => void requireClient().auth.signOut()}>Sign out</button></div>;
  if (result.status === 'error') return <div className="p-8">Unable to check administrator access. Check your connection and try again, or ask an administrator to review database permissions. <button className="underline" onClick={() => window.location.reload()}>Try again</button></div>;
  if (result.status === 'challenge') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
