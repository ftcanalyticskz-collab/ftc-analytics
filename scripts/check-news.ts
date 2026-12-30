/** npx tsx scripts/check-news.ts */
import assert from 'node:assert/strict';
import { joinNames, resultTitle } from '../src/lib/newsText';

const a = { n: 1, m: 'Sigma' }, b = { n: 2, m: 'Green Lemons ' };
assert.equal(joinNames([a, b, { n: 3, m: 'QUANT' }]), 'Sigma, Green Lemons and QUANT');
assert.equal(resultTitle([a, b], 'Veghel', [200, 150], 9), 'Sigma and Green Lemons win Veghel');
assert.equal(resultTitle([a, b], 'Veghel', [120, 116], 9), 'Sigma and Green Lemons win Veghel with a 120 to 116 final');
assert.equal(resultTitle([a, b], 'Veghel', [64, 0], null), 'Sigma and Green Lemons win Veghel');
assert.equal(resultTitle([a], 'Veghel', null, null), 'Sigma wins Veghel');
assert.equal(resultTitle([a, b], 'Veghel', [120, 116], 2), 'Green Lemons win Veghel and the Inspire Award');
assert.equal(resultTitle([a, b], 'Veghel', [86, 80], 9), 'Sigma and Green Lemons win Veghel with an 86 to 80 final');
console.log('news ok');
