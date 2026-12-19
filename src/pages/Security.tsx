import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '../components/ui/primitives';
import { useAuth, authErrorMessage } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { requireClient } from '../lib/supabase';
import { fetchSecurityEvents, recordSecurityEvent } from '../lib/security';
import type { SecurityEvent } from '../lib/types';

export default function Security() {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [factors, setFactors] = useState<{id:string; friendly_name?:string}[]>([]);
  const [enrollment, setEnrollment] = useState<{id:string; qr:string; secret:string} | null>(null);
  const [code, setCode] = useState('');
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [loadError, setLoadError] = useState('');
  const load = useCallback(async () => {
    try {
      const { data, error } = await requireClient().auth.mfa.listFactors();
      if (error) throw error;
      setFactors(data.totp);
      setEvents(await fetchSecurityEvents());
      setLoadError('');
    } catch (e) { setLoadError(authErrorMessage(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || password !== confirm) { toast.error('Use at least 8 characters and make sure both passwords match.'); return; }
    setBusy(true);
    try { const { error } = await requireClient().auth.updateUser({ password }); if (error) throw error; setPassword(''); setConfirm(''); await recordSecurityEvent('password_changed'); toast.success('Password updated.'); }
    catch (err) { toast.error(authErrorMessage(err)); } finally { setBusy(false); }
  };
  const enroll = async () => {
    setBusy(true);
    try { const { data, error } = await requireClient().auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator' }); if (error) throw error; setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }); }
    catch (err) { toast.error(authErrorMessage(err)); } finally { setBusy(false); }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault(); if (!enrollment) return; setBusy(true);
    try { const { error } = await requireClient().auth.mfa.challengeAndVerify({ factorId: enrollment.id, code }); if (error) throw error; setEnrollment(null); setCode(''); await recordSecurityEvent('mfa_enabled'); toast.success('Authenticator enabled.'); await load(); }
    catch (err) { toast.error(authErrorMessage(err)); } finally { setBusy(false); }
  };
  const cancelEnrollment = async () => { if (!enrollment) return; const {error} = await requireClient().auth.mfa.unenroll({factorId: enrollment.id}); if (error) toast.error(authErrorMessage(error)); else setEnrollment(null); };
  const otherSessions = async () => { setBusy(true); try { await signOut('others'); await recordSecurityEvent('other_sessions_signed_out'); toast.success('Other sessions signed out.'); } catch (err) { toast.error(authErrorMessage(err)); } finally { setBusy(false); } };
  return <><PageHeader title="Security" subtitle="Protect your administrator account." />
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card p-6"><h2 className="section-title">Account information</h2><p className="mt-3 text-sm text-slate-500">Signed in as</p><p className="break-all text-sm font-medium text-navy-900">{user?.email}</p></section>
      <section className="card p-6"><h2 className="section-title">Sessions</h2><p className="mt-2 text-sm text-slate-500">Sign out other devices. Your current session stays active.</p><button className="btn-secondary mt-4" disabled={busy} onClick={() => void otherSessions()}>Sign out other sessions</button></section>
      <section className="card p-6"><h2 className="section-title">Change password</h2><form onSubmit={changePassword} className="mt-4 space-y-4"><label className="block"><span className="field-label">New password</span><input className="field-input" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/></label><label className="block"><span className="field-label">Confirm password</span><input className="field-input" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={8}/></label><button className="btn-primary" disabled={busy}>Update password</button></form></section>
      <section className="card p-6"><h2 className="section-title">Authenticator app</h2><p className="mt-2 text-sm text-slate-500">Add an authenticator app for a second sign-in step. Enable MFA enforcement in Supabase policies before relying on it for access control.</p>{factors.length > 0 && <p className="mt-3 text-sm text-green-700">Authenticator enabled.</p>}{!enrollment && factors.length === 0 && <button className="btn-secondary mt-4" disabled={busy} onClick={() => void enroll()}>Set up authenticator</button>}{enrollment && <form onSubmit={verify} className="mt-4 space-y-3"><p className="text-sm text-slate-600">Scan this code in your authenticator, then enter its six-digit code.</p><img className="h-48 w-48" src={enrollment.qr} alt="Authenticator setup QR code"/><p className="break-all text-xs text-slate-500">Manual setup key: {enrollment.secret}</p><label className="block"><span className="field-label">Verification code</span><input className="field-input" value={code} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label><div className="flex gap-2"><button className="btn-primary" disabled={busy}>Verify and enable</button><button className="btn-secondary" type="button" onClick={() => void cancelEnrollment()}>Cancel</button></div></form>}</section>
      <section className="card p-6 lg:col-span-2"><h2 className="section-title">Recent administrator activity</h2><p className="mt-1 text-xs text-slate-500">Entries from the administrator activity log; this is not a complete authentication audit log. Browser actions are not currently recorded by this app.</p>{loadError && <p className="mt-3 text-sm text-red-700">{loadError} <button className="underline" onClick={() => void load()}>Retry</button></p>}{!loadError && events.length === 0 && <p className="mt-4 text-sm text-slate-500">No activity recorded yet.</p>}<ul className="mt-3 divide-y divide-line">{events.map(event=><li key={event.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="text-navy-900">{event.action.replaceAll('_',' ')}</span><time className="text-slate-500">{new Date(event.created_at).toLocaleString()}</time></li>)}</ul></section>
    </div></>;
}
