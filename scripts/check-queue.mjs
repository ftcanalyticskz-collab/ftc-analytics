/** The queue line on a real day: Astana, 21 November 2026, where a 40-minute break and a night fell between the matches. Run: `npm run check:queue` */
import assert from 'node:assert/strict';
import { queue, queueLine } from '../public/ui3/queue.js';
const zone = 'Asia/Almaty', t = (s, d = 21) => Date.parse(`2026-11-${d}T${s}:00+05:00`);
// Q14 to Q19 as FIRST planned and started them in shape: 7 minutes apart in the plan, 35 minutes late.
const day = (played) => Array.from({ length: 12 }, (_, i) => { const plan = t('17:00') + i * 7 * 6e4; return [i + 1, plan, i < played ? plan + 35 * 6e4 : 0, i < played ? 1 : 0]; });
const say = (list, mine, now) => { const q = queue(list, mine, now); return q && queueLine(q, zone).join('. '); };

assert.equal(say(day(6), [2, 11], t('18:12')), 'Q11: 4 matches before it. Likely 18:30\u201319:00. Event 35 min late. Last result Q6, 18:10');
assert.equal(say(day(6), [7], t('18:12')), 'Q7 is next. Likely 18:10\u201318:20. Event 35 min late. Last result Q6, 18:10');
assert.equal(say(day(6), [8], t('18:12')).split('.')[0], 'Q8: 1 match before it');
// The field has been quiet for 30 minutes: the likely start moves with the clock. After 90 it is not guessed at all.
assert.equal(say(day(6), [7], t('18:40')), 'Q7 is next. Likely 18:40\u201318:45. Event 35 min late. Last result Q6, 18:10');
assert.equal(say(day(6), [7], t('20:00')), 'Q7 is next. No new result since Q6, 18:10');
// Nothing left to play, nothing played yet, a team that is not here.
assert.equal(say(day(6), [2], t('18:12')), null); assert.equal(say(day(0), [2], t('17:00')), null); assert.equal(say(day(6), [], t('18:12')), null);
// Never before the plan: the event runs early.
const early = day(12).map((m, i) => [m[0], m[1], i < 6 ? m[1] - 9 * 6e4 : 0, i < 6 ? 1 : 0]);
assert.ok(queue(early, [9], t('17:27')).to >= early[8][1]); assert.match(say(early, [9], t('17:27')), /Event on time/);
// Evening, and a plan for the next day.
const eve = day(6).map((m) => [m[0], m[1] + 9e6, m[2] && m[2] + 9e6, m[3]]); assert.match(say(eve, [11], t('20:42')), /or tomorrow/);
const far = day(6).map((m) => (m[0] > 9 ? [m[0], t('09:00', 22), 0, 0] : m)); assert.equal(queue(far, [10], t('18:12')).to, 0);
// The night has passed, yesterday's matches go on.
const nxt = day(6).map((m) => [m[0], m[1] - 864e5, m[2], m[3]]); assert.match(say(nxt, [8], t('18:12')), /a day behind/);
console.log('queue ok');
