import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePublicKey } from '../src/lib/publicConfig.ts';
import { dashboardQueryError, mapDbError } from '../src/lib/databaseErrors.ts';

test('accepts the configured publishable key', () => assert.equal(resolvePublicKey(' public-value ', undefined), 'public-value'));
test('supports the legacy anon key and prefers publishable when both set', () => {
  assert.equal(resolvePublicKey(undefined, 'legacy-value'), 'legacy-value');
  assert.equal(resolvePublicKey('publishable-value', 'legacy-value'), 'publishable-value');
  assert.equal(resolvePublicKey('  ', 'legacy-value'), 'legacy-value');
  assert.equal(resolvePublicKey(undefined, undefined), undefined);
});
test('distinguishes schema, permission, and network errors', () => {
  assert.match(mapDbError('column missing', '42703'), /column is missing/);
  assert.match(mapDbError('missing', 'PGRST204'), /column is missing/);
  assert.match(mapDbError('missing', '42P01'), /table is missing/);
  assert.match(mapDbError('denied', '42501'), /permissions/);
  assert.match(mapDbError('Failed to fetch'), /connection/);
});
test('dashboard error includes safe query context without raw server messages', () => {
  const original = console.error; console.error = () => {};
  try {
    const error = dashboardQueryError('Recently updated products', {code:'42703',message:'sensitive raw response'});
    assert.match(error.message, /Recently updated products/);
    assert.match(error.message, /42703/);
    assert.doesNotMatch(error.message, /sensitive raw response/);
    assert.doesNotMatch(dashboardQueryError('Products', {code:'unsafe content',message:'secret'}).message, /unsafe content|secret/);
  } finally { console.error = original; }
});
