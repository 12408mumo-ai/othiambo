import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminAccess = 'allowed' | 'challenge' | 'denied' | 'error';

/**
 * Verify the identity with Supabase, complete MFA if needed, then ask the
 * database for this user's own role. The DB/RLS remains the security boundary.
 * A missing (or RLS-hidden) row is denied; database errors are not treated as
 * a definitive absence of membership.
 */
export async function checkAdminAccess(client: SupabaseClient, expectedUserId: string): Promise<AdminAccess> {
  try {
    const { data: identity, error: identityError } = await client.auth.getUser();
    if (identityError || !identity.user) return 'error';
    if (identity.user.id !== expectedUserId) return 'error';

    const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || !assurance) return 'error';
    if (assurance.currentLevel === 'aal1') {
      const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
      if (factorsError || !factors || !Array.isArray(factors.all)) return 'error';
      if (factors.all.some(factor => factor.status === 'verified') || assurance.nextLevel === 'aal2') return 'challenge';
      if (assurance.nextLevel !== 'aal1') return 'error';
    } else if (assurance.currentLevel !== 'aal2') return 'error';

    const { data: membership, error: membershipError } = await client
      .from('admin_users')
      .select('user_id, role')
      .eq('user_id', identity.user.id)
      .maybeSingle();
    if (membershipError) return 'error';
    if (!membership || membership.user_id !== identity.user.id) return 'denied';
    return membership.role === 'admin' || membership.role === 'super_admin' ? 'allowed' : 'denied';
  } catch {
    return 'error';
  }
}
