import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryFromRecord, categoryToRecord } from '../src/lib/categoryMapping.ts';

const row = { id: '1', name: 'Bedding', slug: 'bedding', description: null, image_path: 'categories/photo.jpg', is_visible: false, display_order: 3, created_at: 'created', updated_at: 'updated' };
test('maps actual category columns to the UI without losing visibility or ordering', () => {
  const result = categoryFromRecord(row, path => `bucket/${path}`);
  assert.equal(result.image_url, 'bucket/categories/photo.jpg');
  assert.equal(result.visible, false);
  assert.equal(result.sort_order, 3);
  assert.equal(categoryFromRecord({ ...row, image_path: null }, () => { throw new Error('unexpected'); }).image_url, null);
});
test('maps create and partial updates to real database columns', () => {
  assert.deepEqual(categoryToRecord({ name: 'Bedding', slug: 'bedding', description: null, image_url: 'url', visible: false, sort_order: 0 }, () => 'categories/photo.jpg'), {
    name: 'Bedding', slug: 'bedding', description: null, image_path: 'categories/photo.jpg', is_visible: false, display_order: 0,
  });
  assert.deepEqual(categoryToRecord({ visible: true }, () => { throw new Error('unexpected'); }), { is_visible: true });
  assert.deepEqual(categoryToRecord({ image_url: null }, () => { throw new Error('unexpected'); }), { image_path: null });
});
