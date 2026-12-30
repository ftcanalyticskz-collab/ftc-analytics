/** The second of a match in its stream, on real events whose clock was read off the video. Run: `npm run check:video-clock` */
import assert from 'node:assert/strict';
import { isoSeconds, matchSecond, streamShift, titleNames, utcMs, youtubeId } from '../src/lib/videoClock.ts';

const video = (start: string, end: string, length: string) => ({ start: Date.parse(start), end: Date.parse(end), length: isoSeconds(length) });
const oregon = video('2026-12-12T20:56:42Z', '2026-12-12T23:37:25Z', 'PT2H40M56S');
const q8 = utcMs('2026-12-12T13:53:57.815', 'America/Los_Angeles');
assert.equal(q8, Date.parse('2026-12-12T21:53:57.815Z'));
assert.equal(matchSecond(q8, oregon), 3443.6);
assert.equal(matchSecond(utcMs('2026-12-20T13:10:26.114', 'Europe/Bucharest'), video('2026-12-20T10:38:09Z', '2026-12-20T17:06:11Z', 'PT6H28M15S')), 1944.9);
// Another day, before the broadcast, after it, still on air.
assert.equal(matchSecond(q8! - 86400e3, oregon), null);
assert.equal(matchSecond(oregon.end, oregon), null);
assert.equal(matchSecond(q8, { ...oregon, end: null }), null);
// Massachusetts: the recording lost eight minutes, so nothing is guessed until the admin gives a shift.
const cut = video('2026-12-20T15:26:52Z', '2026-12-20T23:25:16Z', 'PT7H49M49S'), late = utcMs('2026-12-20T17:21:41.566', 'America/New_York');
assert.equal(matchSecond(late, cut), null);
assert.equal(matchSecond(late, cut, -515), 24382.4);
// Summer and winter time, the night of the change, a bad zone.
assert.equal(utcMs('2026-07-01T12:00:00', 'America/New_York'), Date.parse('2026-07-01T16:00:00Z'));
assert.equal(utcMs('2026-11-01T09:00:00', 'America/New_York'), Date.parse('2026-11-01T14:00:00Z'));
assert.equal(utcMs('2026-11-01T09:00:00', 'Mars/Base'), null);
for (const u of ['https://www.youtube.com/watch?v=B3KtFsVT51A', 'https://youtube.com/live/B3KtFsVT51A?feature=share', 'https://youtu.be/B3KtFsVT51A?t=5', 'https://m.youtube.com/watch?v=B3KtFsVT51A#shift=-3']) assert.equal(youtubeId(u), 'B3KtFsVT51A');
for (const u of ['https://www.youtube.com/@club', 'https://evil.com/watch?v=B3KtFsVT51A', 'x', null]) assert.equal(youtubeId(u), null);
assert.equal(streamShift('https://youtu.be/B3KtFsVT51A#shift=-515'), -515);
assert.equal(streamShift('https://youtu.be/B3KtFsVT51A'), null);
// Kazakhstan: a title has to name the event, its division included, and not be the LEGO League part of it.
const kerei = 'Kazakhstan Central Asia Championship - Kerei Division';
assert.equal(titleNames('CENTRAL ASIA FIRST CHAMPIONSHIP 2026 / Kerei Division / 2 day', kerei), true);
assert.equal(titleNames('CENTRAL ASIA FIRST CHAMPIONSHIP 2026 / Janibek Division / 2 day', kerei), false);
assert.equal(titleNames('Astana FIRST Regional 2025 FLL Challenge Robot Game', 'Astana FIRST Regional'), false);
assert.equal(titleNames('UrSim - Digital Regional | Field #2', 'Astana FIRST Regional'), false);
console.log('video clock: ok');
