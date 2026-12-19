import { requireClient } from './supabase';
import type { SecurityEvent } from './types';
import { mapDbError } from './databaseErrors';

/** Browser-originated events are not an authoritative audit record. */
export async function recordSecurityEvent(_action: string, _detail?: Record<string, unknown>, _actor?: string | null): Promise<void> {
  console.warn('Client activity event was not recorded; trusted audit integration is not configured.');
}

/** Admin activity is shown as activity, not classified as authentication history. */
export async function fetchSecurityEvents(limit = 50): Promise<SecurityEvent[]> {
  const { data, error } = await requireClient().from('admin_activity_log')
    .select('id, admin_id, action, entity_type, entity_id, details, created_at')
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(mapDbError(error.message, error.code));
  return (data ?? []).map((row) => ({ id: String(row.id), actor: row.admin_id == null ? null : String(row.admin_id), action: row.action, detail: row.details, created_at: row.created_at }));
}
