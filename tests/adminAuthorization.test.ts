import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAdminAccess } from '../src/lib/adminAuthorization.ts';
import type { SupabaseClient } from '@supabase/supabase-js';

const id = 'authenticated-user';
function client(options: { role?: string | null; membershipId?: string; identityId?: string; dbError?: boolean; authError?: boolean; unconfirmed?: boolean; challenge?: boolean; noFactor?: boolean; assuranceError?: boolean; factorError?: boolean; fail?: boolean } = {}) {
  const calls: unknown[] = [];
  const mock = {
    auth: {
      getUser: async () => options.fail ? Promise.reject(new Error('network')) : ({ data: { user: options.authError ? null : { id: options.identityId ?? id, email_confirmed_at: options.unconfirmed ? null : 'confirmed' } }, error: options.authError ? {} : null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: options.challenge || options.noFactor ? 'aal1' : 'aal2', nextLevel: options.challenge ? 'aal2' : options.noFactor ? 'aal1' : 'aal2' }, error: options.assuranceError ? {} : null }), listFactors: async () => ({ data: { all: options.challenge ? [{ status: 'verified', factor_type: 'totp' }] : [] }, error: options.factorError ? {} : null }) },
    },
    from: (table: string) => { calls.push(table); return { select: (columns: string) => { calls.push(columns); return { eq: (field: string, value: string) => { calls.push([field, value]); return { maybeSingle: async () => ({ data: options.role ? { user_id: options.membershipId ?? id, role: options.role } : null, error: options.dbError ? { message: 'permission denied' } : null }) }; } }; } }; },
  };
  return { db: mock as unknown as SupabaseClient, calls };
}
for (const role of ['admin', 'super_admin']) {
  test(`${role} with matching membership is allowed`, async () => {
    const {db,calls} = client({role});
    assert.equal(await checkAdminAccess(db,id), 'allowed');
    assert.deepEqual(calls, ['admin_users', 'user_id, role', ['user_id', id]]);
  });
}
test('missing or RLS-hidden membership is denied', async () => assert.equal(await checkAdminAccess(client().db,id), 'denied'));
test('unrecognized role is denied', async () => assert.equal(await checkAdminAccess(client({role:'viewer'}).db,id), 'denied'));
test('membership with a different ID is denied', async () => assert.equal(await checkAdminAccess(client({role:'admin',membershipId:'someone-else'}).db,id), 'denied'));
test('different server identity fails closed', async () => assert.equal(await checkAdminAccess(client({role:'admin',identityId:'other'}).db,id), 'error'));
test('query error is not misreported as non-membership', async () => assert.equal(await checkAdminAccess(client({dbError:true}).db,id), 'error'));
test('unauthenticated and network failures fail closed', async () => {
  assert.equal(await checkAdminAccess(client({authError:true}).db,id), 'error');
  assert.equal(await checkAdminAccess(client({fail:true}).db,id), 'error');
});
test('role access does not depend on a frontend email confirmation check', async () => assert.equal(await checkAdminAccess(client({role:'admin',unconfirmed:true}).db,id), 'allowed'));
test('MFA challenge comes before membership query', async () => {
  const {db,calls} = client({role:'admin',challenge:true});
  assert.equal(await checkAdminAccess(db,id), 'challenge');
  assert.deepEqual(calls, []);
});

test('AAL1 admin without a verified factor is allowed', async () => assert.equal(await checkAdminAccess(client({role:'admin', noFactor:true}).db,id), 'allowed'));
test('AAL1 without factor lookup fails closed', async () => assert.equal(await checkAdminAccess(client({role:'admin', noFactor:true, factorError:true}).db,id), 'error'));
test('AAL1 non-admin without a factor remains denied', async () => assert.equal(await checkAdminAccess(client({noFactor:true}).db,id), 'denied'));
test('assurance failures fail closed', async () => assert.equal(await checkAdminAccess(client({role:'admin',assuranceError:true}).db,id), 'error'));
