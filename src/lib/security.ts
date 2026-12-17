import { requireClient } from './supabase';
import type { SecurityEvent } from './types';
import { mapDbError } from './products';

/**
 * Record a security-relevant event in the activity log.
 * Failures are swallowed so logging never breaks the user's action.
 */
export async function recordSecurityEvent(
  action: string,
  detail?: Record<string, unknown>,
  actor?: string | null,
): Promise<void> {
  try {
    const db = requireClient();
    const { error } = await db.from('security_events').insert({
      action,
      detail: detail ?? null,
      actor: actor ?? null,
    });
    if (error) console.warn('security event not recorded:', error.message);
  } catch (err) {
    console.warn('security event not recorded:', err);
  }
}

export async function fetchSecurityEvents(limit = 50): Promise<SecurityEvent[]> {
  const db = requireClient();
  const { data, error } = await db
    .from('security_events')
    .select('id, actor, action, detail, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(mapDbError(error.message, error.code));
  return (data ?? []) as SecurityEvent[];
}

export async function clearSecurityEvents(): Promise<void> {
  const db = requireClient();
  const { error } = await db.from('security_events').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) throw new Error(mapDbError(error.message, error.code));
}
