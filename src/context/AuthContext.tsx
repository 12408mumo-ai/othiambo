import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { ADMIN_EMAIL, isSupabaseConfigured, requireClient, supabase } from '../lib/supabase';
import { recordSecurityEvent } from '../lib/security';

const REMEMBER_KEY = 'rafna.remember_session';
const VISITED_KEY = 'rafna.session_visited';

interface AuthContextValue {
  /** Null while the initial session is still resolving. */
  initialising: boolean;
  session: Session | null;
  user: User | null;
  configured: boolean;
  signIn: (email: string, password: string, remember: boolean) => Promise<void>;
  signOut: (scope?: 'local' | 'global' | 'others') => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Friendly, non-leaky authentication error messages.
 * Never reveals whether an account exists.
 */
export function authErrorMessage(err: unknown): string {
  const e = err as { message?: string; code?: string; status?: number } | undefined;
  const message = (e?.message ?? '').toLowerCase();
  if (e?.code === 'mfa_required' || e?.code === 'otp_required') {
    return 'Enter the 6-digit code from your authenticator app.';
  }
  if (message.includes('invalid login credentials')) {
    return 'Email or password is incorrect. Please try again.';
  }
  if (message.includes('email not confirmed')) {
    return 'This email address has not been confirmed. Check your inbox for the confirmation link.';
  }
  if (message.includes('rate limit') || message.includes('too many') || e?.status === 429) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (message.includes('network') || message.includes('failed to fetch')) {
    return 'Could not reach the authentication service. Check your connection and try again.';
  }
  if (message.includes('password should be at least')) {
    return 'The new password must be at least 8 characters long.';
  }
  if (message.includes('same as the old password')) {
    return 'The new password must be different from your current password.';
  }
  if (message.includes('signups') || message.includes('sign-ups') || message.includes('disabled')) {
    return 'Account creation is disabled. Only authorised administrators can sign in.';
  }
  if (message.includes('session not found') || message.includes('jwt expired')) {
    return 'Your session has expired. Please sign in again.';
  }
  if (message.includes('supabase is not configured')) {
    return e?.message ?? 'Supabase is not configured.';
  }
  if (message.includes('invalid') && message.includes('token')) {
    return 'The password reset link is invalid or has expired. Request a new one.';
  }
  return e?.message || 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialising, setInitialising] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!supabase) {
      setInitialising(false);
      return;
    }

    let cancelled = false;

    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      let active = data.session;

      // "Do not remember this device": the session survives until the page is
      // reloaded or closed. On the next load we sign the local session out.
      if (active && localStorage.getItem(REMEMBER_KEY) === '0' && localStorage.getItem(VISITED_KEY) === '1') {
        localStorage.removeItem(REMEMBER_KEY);
        localStorage.removeItem(VISITED_KEY);
        await requireClient().auth.signOut({ scope: 'local' });
        active = null;
      }
      if (active) localStorage.setItem(VISITED_KEY, '1');
      if (!cancelled) {
        setSession(active);
        setInitialising(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      if (next && localStorage.getItem(REMEMBER_KEY) === '0') {
        localStorage.setItem(VISITED_KEY, '1');
      }
      setSession(next);
      setInitialising(false);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string, remember: boolean) => {
    const db = requireClient();
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    localStorage.removeItem(VISITED_KEY);

    const { data, error } = await db.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      localStorage.removeItem(REMEMBER_KEY);
      throw error;
    }
    // Supabase has verified the credentials. A valid account is not necessarily
    // the business administrator: reject all other accounts and end the session.
    if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL.trim().toLowerCase() || !data.user.email_confirmed_at) {
      await db.auth.signOut({ scope: 'local' });
      localStorage.removeItem(REMEMBER_KEY);
      localStorage.removeItem(VISITED_KEY);
      throw new Error('This account is not authorised to access the admin dashboard.');
    }
    if (remember) localStorage.setItem(VISITED_KEY, '1');
    await recordSecurityEvent('signed_in', { remember }, data.user?.email ?? email);
  }, []);

  const signOut = useCallback(async (scope: 'local' | 'global' | 'others' = 'local') => {
    if (!supabase) return;
    const email = session?.user?.email ?? null;
    const { error } = await supabase.auth.signOut({ scope });
    if (error) throw error;
    if (scope !== 'others') {
      localStorage.removeItem(REMEMBER_KEY);
      localStorage.removeItem(VISITED_KEY);
    }
    await recordSecurityEvent(scope === 'others' ? 'other_sessions_signed_out' : 'signed_out', undefined, email);
  }, [session]);

  const refreshSession = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.refreshSession();
    setSession(data.session);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      initialising,
      session,
      user: session?.user ?? null,
      configured: isSupabaseConfigured,
      signIn,
      signOut,
      refreshSession,
    }),
    [initialising, session, signIn, signOut, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
