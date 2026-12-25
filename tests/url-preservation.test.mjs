import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { builtFile } from '../scripts/verify-redirects.mjs';

test('every baseline URL is built or has an approved redirect', (t) => {
  const live = JSON.parse(readFileSync(new URL('./fixtures/live-urls-2026-12-25.json', import.meta.url)));
  const approved = JSON.parse(readFileSync(new URL('./fixtures/approved-redirects.json', import.meta.url)));
  const redirects = new Set(approved.map(({ source }) => source));
  assert.equal(live.filter((url) => url.startsWith('/blog/')).length, 183);
  assert.equal(new Set(live).size, live.length);
  const redirected = live.filter((url) => redirects.has(url));
  assert.equal(redirected.length, 99);
  assert.deepEqual(live.filter((url) => !redirects.has(url) && !builtFile(url)), []);
  assert.ok(builtFile('/guides/is-it-safe-for-cats'));
  t.diagnostic(`${live.length} baseline URLs preserved, including ${redirected.length} redirects`);
});
