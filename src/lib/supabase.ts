import { createClient } from '@supabase/supabase-js';
import { resolvePublicKey } from './publicConfig';

/**
 * Centralised Supabase client for the RAFNA INVESTMENTS admin.
 *
 * Only the publishable (anon) key is ever used here — the service-role key
 * must never appear in frontend code. All privileged writes are enforced by
 * Row Level Security policies in the database.
 */
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = resolvePublicKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined, import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/** Throws a friendly error when the deployment is missing its environment. */
export function requireClient() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in the deployment environment.',
    );
  }
  return supabase;
}

export const PUBLIC_SITE_URL = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? 'https://rafnainvestment.store';
