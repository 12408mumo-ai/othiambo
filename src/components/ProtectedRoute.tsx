import { useEffect, useState } from 'react';
import { ADMIN_EMAIL, requireClient } from '../lib/supabase';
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
  const [assurance, setAssurance] = useState<'checking' | 'allowed' | 'challenge' | 'denied' | 'error'>('checking');
  useEffect(() => {
    let cancelled = false;
    if (!session) { setAssurance('checking'); return; }
    setAssurance('checking');
    // getUser verifies the access token with Supabase rather than trusting a
    // cached session alone. Database RLS remains the authorization boundary.
    void (async () => {
      try {
        const client = requireClient();
        const { data: identity, error: userError } = await client.auth.getUser();
        if (cancelled) return;
        if (userError || !identity.user) { setAssurance('error'); return; }
        if (identity.user.id !== session.user.id || identity.user.email?.toLowerCase() !== ADMIN_EMAIL.trim().toLowerCase() || !identity.user.email_confirmed_at) {
          setAssurance('denied'); return;
        }
        const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
        if (cancelled) return;
        if (error) setAssurance('error');
        else setAssurance(data.nextLevel === 'aal2' && data.currentLevel !== 'aal2' ? 'challenge' : 'allowed');
      } catch { if (!cancelled) setAssurance('error'); }
    })();
    return () => { cancelled = true; };
  }, [session]);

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
            <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_ANON_KEY</code> in the hosting
            environment (Vercel → Project → Settings → Environment Variables), then redeploy.
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (assurance === 'denied') return <div className="p-8">This account is not authorised. <button className="underline" onClick={() => void requireClient().auth.signOut()}>Sign out</button></div>;
  if (assurance === 'checking') return <Spinner label="Checking account security…" />;
  if (assurance === 'error') return <div className="p-8">Unable to verify account security. Please reload and try again.</div>;
  if (assurance === 'challenge') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
