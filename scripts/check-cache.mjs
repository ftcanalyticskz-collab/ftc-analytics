// Self-check of the "old answer while a new one is built" rule: npx tsx scripts/check-cache.mjs
import assert from 'node:assert/strict';
import { cached } from '../src/lib/cache.ts';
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
console.log('cache ok');
