import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import Logo from '../components/Logo';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { requireClient } from '../lib/supabase';
import { recordSecurityEvent } from '../lib/security';

type Step = 'credentials' | 'mfa';

/** Dedicated administrator login page at /login. */
export default function Login() {
  const { session, initialising, configured, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [step, setStep] = useState<Step>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // MFA state
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  useEffect(() => {
    if (step === 'mfa') codeRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (initialising || !session || busy || step !== 'credentials') return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await requireClient().auth.mfa.getAuthenticatorAssuranceLevel();
        if (error) throw error;
        if (cancelled) return;
        if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
          const result = await requireClient().auth.mfa.listFactors();
          if (result.error) throw result.error;
          const factor = result.data.totp[0];
          if (!factor) throw new Error('Authenticator factor unavailable.');
          const challenge = await requireClient().auth.mfa.challenge({ factorId: factor.id });
          if (challenge.error) throw challenge.error;
          if (!cancelled) { setFactorId(factor.id); setChallengeId(challenge.data.id); setStep('mfa'); }
        } else navigate(from, { replace: true });
      } catch (err) { if (!cancelled) setError(authErrorMessage(err)); }
    })();
    return () => { cancelled = true; };
  }, [initialising, session, busy, step, from, navigate]);

  const startMfaChallenge = async (fid: string) => {
    const db = requireClient();
    const { data, error } = await db.auth.mfa.challenge({ factorId: fid });
    if (error) throw error;
    setFactorId(fid);
    setChallengeId(data.id);
    setStep('mfa');
  };

  const handleCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password to continue.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password, remember);

      // If an authenticator-app factor is enrolled, require the 6-digit code
      // before entering the dashboard (two-factor authentication).
      const db = requireClient();
      const { data: factors, error: factorsError } = await db.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      const verified = factors.all.find((f) => f.factor_type === 'totp' && f.status === 'verified');
      if (verified) {
        await startMfaChallenge(verified.id);
      } else {
        toast.success('Welcome back.');
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || code.trim().length < 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    if (!factorId || !challengeId) {
      setError('The security challenge expired. Please sign in again.');
      setStep('credentials');
      return;
    }
    setBusy(true);
    try {
      const db = requireClient();
      const { error } = await db.auth.mfa.verify({ factorId, challengeId, code: code.trim() });
      if (error) {
        if (error.code === 'mfa_challenge_expired') {
          await startMfaChallenge(factorId);
          setError('That code expired. A new code was requested — try again.');
          return;
        }
        throw error;
      }
      await recordSecurityEvent('mfa_verified', undefined, email);
      toast.success('Two-factor verified. Welcome back.');
      navigate(from, { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const sendReset = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Enter your email address first, then request a reset link.');
      return;
    }
    setBusy(true);
    try {
      const db = requireClient();
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setInfo('Password reset link sent. Check your inbox and follow the link to set a new password.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!configured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
        <div className="card max-w-lg p-7">
          <Logo />
          <h1 className="mt-5 font-display text-xl font-semibold text-navy-900">Configuration required</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Set <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_URL</code> and{' '}
            <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs">VITE_SUPABASE_ANON_KEY</code> in the hosting
            environment, then redeploy.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-navy-900 px-4 py-10">
      {/* Ambient brand backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 420px at 15% -10%, rgba(201,168,106,0.16), transparent 60%), radial-gradient(700px 500px at 110% 110%, rgba(39,80,127,0.35), transparent 55%)',
        }}
      />

      <div className="relative w-full max-w-[26rem]">
        <div className="mb-7 flex justify-center">
          <Logo dark size="lg" />
        </div>

        <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-[var(--shadow-lift)] sm:p-8">
          {step === 'credentials' ? (
            <>
              <p className="text-[11px] font-semibold tracking-[0.22em] text-champagne-600 uppercase">
                Administrator access
              </p>
              <h1 className="mt-1.5 font-display text-2xl font-semibold text-navy-900">Welcome back.</h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Sign in to manage the RAFNA INVESTMENTS catalogue.
              </p>

              <form onSubmit={handleCredentials} className="mt-6 space-y-4" noValidate>
                <div>
                  <label htmlFor="email" className="field-label">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      size={16}
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      className="field-input pl-10!"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className="field-label">
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      size={16}
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden
                    />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="field-input px-10!"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-navy-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 accent-navy-900"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    Remember this device
                  </label>
                  <button
                    type="button"
                    onClick={sendReset}
                    disabled={busy}
                    className="text-sm font-medium text-navy-700 underline-offset-2 hover:text-champagne-600 hover:underline disabled:opacity-60"
                  >
                    Forgot password?
                  </button>
                </div>

                {error && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </p>
                )}
                {info && (
                  <p
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
                  >
                    {info}
                  </p>
                )}

                <button type="submit" className="btn-primary w-full py-3!" disabled={busy}>
                  {busy ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      Sign in to dashboard
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-champagne-100 text-champagne-700">
                <ShieldCheck size={20} aria-hidden />
              </div>
              <p className="text-[11px] font-semibold tracking-[0.22em] text-champagne-600 uppercase">
                Two-factor authentication
              </p>
              <h1 className="mt-1.5 font-display text-2xl font-semibold text-navy-900">Enter your code.</h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Open your authenticator app and enter the 6-digit code for RAFNA INVESTMENTS.
              </p>

              <form onSubmit={handleMfa} className="mt-6 space-y-4" noValidate>
                <div>
                  <label htmlFor="otp" className="field-label">
                    Authentication code
                  </label>
                  <input
                    ref={codeRef}
                    id="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    className="field-input text-center font-mono text-xl tracking-[0.5em]"
                    placeholder="000000"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                  />
                </div>

                {error && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn-primary w-full py-3!" disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify and continue'}
                </button>
                <button
                  type="button"
                  className="btn-ghost w-full"
                  disabled={busy}
                  onClick={() => {
                    setStep('credentials');
                    setCode('');
                    setError(null);
                  }}
                >
                  Back to sign in
                </button>
              </form>
            </>
          )}
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
          <KeyRound size={12} aria-hidden />
          Private administration for RAFNA INVESTMENTS · rafnainvestment.store
        </p>
      </div>
    </div>
  );
}
