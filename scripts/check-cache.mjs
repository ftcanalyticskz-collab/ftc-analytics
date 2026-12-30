// Self-check of the "old answer while a new one is built" rule: npx tsx scripts/check-cache.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cached, cacheGet, cacheSet } from '../src/lib/cache.ts';
// Heavy answers leave before the memory ends, and the one in use stays: 200 MB pass through a 120 MB process.
if (process.argv[2] === 'heavy') {
  for (let i = 0; i < 40; i++) { cacheSet(`t:${i}`, Array.from({ length: 640_000 }, (_, k) => k + .5), 600); cacheSet('hot', 1, 600); await new Promise((r) => setTimeout(r, 250)); assert.equal(cacheGet('hot'), 1); }
  process.exit(0);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const slow = async () => { await wait(60); return ++n; };
assert.equal(await cached('a', 0.05, slow, undefined, 5), 1);
await wait(80);
let t = Date.now();
assert.equal(await cached('a', 0.05, slow, undefined, 5), 1); // expired: old answer at once
assert.ok(Date.now() - t < 40);
await wait(70);
assert.equal(await cached('a', 0.05, slow, undefined, 5), 2); // the new one arrived
await wait(80);
assert.equal(await cached('a', 0.05, async () => { throw new Error('down'); }, undefined, 5), 2); // failed refresh keeps the old
await wait(20);
await cached('b', 0.05, slow); await wait(80);
assert.equal(await cached('b', 0.05, slow), 4); // without the option: wait for the new answer
await cached('c', 5, async () => 'poor', () => 0.02, 5); await wait(40);
assert.equal(await cached('c', 5, async () => 'good', undefined, 5), 'good'); // a poor answer is never kept past its time
// The refresh drops tables by name: a key renamed in conceptData would leave old records on the site.
const [store, data] = ['src/lib/seasonStore.ts', 'src/lib/conceptData.ts'].map((f) => fs.readFileSync(f, 'utf8'));
for (const [, key] of store.match(/for \(const key of \[(.*?)\]\) cacheInvalidate\(`concept-/)[1].matchAll(/'([\w-]+)'/g)) assert.ok(data.includes(`\`concept-${key}:`), key);
const heavy = spawnSync(process.execPath, ['--max-old-space-size=120', '--max-semi-space-size=8', ...process.execArgv, process.argv[1], 'heavy'], { encoding: 'utf8' });
assert.equal(heavy.status, 0, heavy.stderr.slice(-600));
console.log('cache ok');
