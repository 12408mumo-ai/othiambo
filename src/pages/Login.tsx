import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { checkAdminAccess } from '../lib/adminAuthorization';
import { requireClient } from '../lib/supabase';

type Step = 'credentials' | 'checking' | 'verify' | 'blocked';

/** Secrets are held only in component memory and never included in URLs or logs. */
export default function Login() {
  const { session, initialising, configured, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const from = (location.state as {from?: string} | null)?.from ?? '/dashboard';

  useEffect(() => {
    if (initialising || !session) return;
    let cancelled = false;
    const db = requireClient();
    setStep('checking'); setError(''); setCode('');
    void (async () => {
      try {
        const { data: identity, error: identityError } = await db.auth.getUser();
        if (identityError || !identity.user || identity.user.id !== session.user.id) throw new Error('identity');
        // Only administrator accounts may enter the admin sign-in flow.
        const { data: member, error: membershipError } = await db.from('admin_users').select('user_id, role').eq('user_id', identity.user.id).maybeSingle();
        if (membershipError || !member || member.user_id !== identity.user.id || !['admin', 'super_admin'].includes(member.role)) throw new Error('membership');
        const { data: assurance, error: assuranceError } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError || !assurance) throw new Error('assurance');
        const access = await checkAdminAccess(db, identity.user.id);
        if (access === 'allowed') {
          if (!cancelled) navigate(from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard', { replace: true });
          return;
        }
        if (access !== 'challenge') throw new Error('authorization');
        const { data: factors, error: factorsError } = await db.auth.mfa.listFactors();
        if (factorsError || !factors) throw new Error('factors');
        const factor = factors.all.find(f => f.factor_type === 'totp' && f.status === 'verified');
        if (!factor) throw new Error('factor unavailable');
        if (!cancelled) { setFactorId(factor.id); setStep('verify'); }
      } catch {
        if (!cancelled) { setError('Unable to verify administrator access or MFA status. Check your connection and account permissions, then try again.'); setStep('blocked'); }
      }
    })();
    return () => { cancelled = true; };
  }, [initialising, session?.access_token, session?.user.id, from, navigate]);

  const login = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true);
    try { await signIn(email, password, remember); setPassword(''); }
    catch { setError('Sign-in failed. Check your credentials and connection, then try again.'); }
    finally { setBusy(false); }
  };
  const resetPassword = async () => {
    if (!email.trim()) { setError('Enter your email address to request a reset link.'); return; }
    setBusy(true); setError('');
    try {
      const { error: resetError } = await requireClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/login` });
      if (resetError) throw resetError;
      setError('If the account is eligible, a password reset link will be sent.');
    } catch { setError('Could not request a reset link. Try again later.'); }
    finally { setBusy(false); }
  };
  const verify = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit authenticator code.'); return; }
    const id = factorId;
    if (!id) { setError('Authenticator factor unavailable. Sign in again.'); return; }
    setBusy(true);
    try {
      const db = requireClient();
      // Start a fresh challenge on every attempt, including after expiration.
      const { data: challenge, error: challengeError } = await db.auth.mfa.challenge({ factorId: id });
      if (challengeError || !challenge) throw new Error('challenge');
      const { error: verifyError } = await db.auth.mfa.verify({ factorId: id, challengeId: challenge.id, code });
      if (verifyError) throw new Error('verification');
      setCode('');
      const { data: assurance, error: assuranceError } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || assurance?.currentLevel !== 'aal2' || !session || await checkAdminAccess(db, session.user.id) !== 'allowed') throw new Error('assurance');
      navigate(from.startsWith('/') && !from.startsWith('//') ? from : '/dashboard', { replace: true });
    } catch { setCode(''); setError('Verification failed or expired. Enter a fresh code and try again. If the session expired, sign in again.'); }
    finally { setBusy(false); }
  };
  const exit = async () => {
    setCode(''); setPassword(''); setBusy(true);
    try { await signOut(); setStep('credentials'); setError(''); }
    catch { setError('Sign-out failed. Check your connection and try again.'); }
    finally { setBusy(false); }
  };
  if (!configured) return <div className="p-8">Supabase is not configured for this deployment.</div>;
  return <div className="flex min-h-screen items-center justify-center bg-navy-900 px-4 py-10"><div className="w-full max-w-md"><div className="mb-7 flex justify-center"><Logo dark size="lg" /></div><div className="rounded-2xl bg-white p-6 shadow-lg sm:p-8">
    <h1 className="font-display text-2xl font-semibold text-navy-900">{step === 'credentials' ? 'Administrator sign in' : step === 'verify' ? 'Verify your identity' : 'Account security'}</h1>
    {(initialising || step === 'checking') && <p className="mt-4 text-sm">Checking your account security…</p>}
    {step === 'credentials' && !initialising && <form onSubmit={login} className="mt-5 space-y-4"><label className="block"><span className="field-label">Email</span><input className="field-input" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><label className="block"><span className="field-label">Password</span><input className="field-input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember this session</label><button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => void resetPassword()}>Forgot password?</button></form>}
    {step === 'verify' && <form onSubmit={verify} className="mt-5 space-y-4"><label className="block"><span className="field-label">Six-digit authenticator code</span><input className="field-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label><button className="btn-primary w-full" disabled={busy}>{busy ? 'Verifying…' : 'Verify and continue'}</button></form>}
    {error && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {session && <><p className="mt-5 text-xs text-slate-500">Lost your authenticator? Contact an independent RAFNA account administrator for identity verification and recovery. Do not share passwords or codes.</p><button type="button" className="btn-ghost mt-3 w-full" onClick={() => void exit()} disabled={busy}>Sign out</button></>}
  </div></div></div>;
}
