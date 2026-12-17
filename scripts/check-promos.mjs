import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { getTuftAndPawPromo, TUFT_AND_PAW_PROMO } from '../src/lib/promos.mjs';

const day = 86_400_000;
const lastDay = new Date(`${TUFT_AND_PAW_PROMO.expiresAt}T00:00:00Z`);
const cutoff = new Date(lastDay);
cutoff.setUTCDate(cutoff.getUTCDate() + 1);

const preExpiryDate = new Date(lastDay.getTime() - 13 * day);
const before = getTuftAndPawPromo(preExpiryDate);
assert.ok(before?.offers.length);
assert.deepEqual(before?.offers, TUFT_AND_PAW_PROMO.offers);
assert.equal(before?.cutoff, cutoff.getTime());
assert.deepEqual(getTuftAndPawPromo(new Date(cutoff.getTime() - 1)), before);
assert.equal(getTuftAndPawPromo(cutoff), null);
assert.equal(getTuftAndPawPromo(new Date(cutoff.getTime() + day / 2)), null);
assert.ok(TUFT_AND_PAW_PROMO.fallback.trim());

const patterns = TUFT_AND_PAW_PROMO.offers.flatMap(({ code }) => ['-e', code]);
const scan = spawnSync('git', [
  'grep', '--untracked', '--ignore-case', '--fixed-strings', '--files-with-matches', ...patterns,
  '--', '.', ':(exclude)src/lib/promos.mjs',
], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
assert.equal(scan.status, 1, scan.error?.message ?? (scan.stdout || scan.stderr));

console.log(`Offers available on ${preExpiryDate.toISOString().slice(0, 10)} through ${TUFT_AND_PAW_PROMO.expiresAt} UTC. No offers on ${cutoff.toISOString().slice(0, 10)} or outside the promo config in source.`);
