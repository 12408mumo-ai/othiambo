/** Resolve public Supabase keys without logging their values. */
export function resolvePublicKey(publishable?: string, legacyAnon?: string): string | undefined {
  return publishable?.trim() || legacyAnon?.trim() || undefined;
}
