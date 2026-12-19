import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('manifest names the app and references correctly sized PNG icons', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.name, 'RafnaStore');
  assert.equal(manifest.short_name, 'RafnaStore');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  for (const icon of manifest.icons) {
    const image = readFileSync(`public${icon.src}`);
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(image.readUInt32BE(16), width);
    assert.equal(image.readUInt32BE(20), height);
  }
});

test('service worker registers no fetch handler or cache operations', () => {
  const handlers: string[] = [];
  const source = readFileSync('public/sw.js', 'utf8');
  runInNewContext(source, { self: { addEventListener: (type: string) => handlers.push(type) } });
  assert.deepEqual(handlers.sort(), ['activate', 'install']);
  assert.doesNotMatch(source, /\bcaches\s*\./);
});
