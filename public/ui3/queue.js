/* One team's place in the qualification queue of a live event. Matches start late far more often than on time, so the count of matches comes first. */

const MIN = 6e4;
/** Matches ahead, then how many minutes early and late 8 of 10 real starts were: 2,506 matches of 108 events, September to December 2026. */
const OFF = [[1, 4, 2], [3, 8, 6], [5, 11, 11], [8, 15, 22], [12, 18, 26]];

/**
 * `list`: every qualification match in order as [number, planned start, real start or 0, played]; `mine`: the numbers this team plays.
 * The likely start is the last start plus the pace of the last five matches, never before the plan or before now.
 */
export function queue(list, mine, now) {
  const next = list.find((m) => !m[3] && mine.includes(m[0])), run = list.filter((m) => m[3] && m[2]).sort((a, b) => a[2] - b[2]), last = run.at(-1);
  if (!next || !last) return null;
  const before = list.filter((m) => !m[3] && m[0] < next[0]).length, out = { no: next[0], before, last: last[0], start: last[2], late: Math.round((last[2] - last[1]) / MIN), quiet: now - last[2] > 90 * MIN, from: 0, to: 0 };
  const off = OFF.find((x) => before + 1 <= x[0]);
  // A match planned for another day says nothing about today, and neither does an event that has gone quiet.
  if (out.quiet || !off || run.length < 3 || next[1] - last[2] > 8 * 60 * MIN) return out;
  const gaps = run.slice(-6).map((m, i, a) => (i ? m[2] - a[i - 1][2] : 0)).slice(1).sort((a, b) => a - b), pace = Math.min(15 * MIN, Math.max(4 * MIN, gaps[gaps.length >> 1]));
  const at = Math.max(last[2] + (before + 1) * pace, next[1], now + before * pace), five = 5 * MIN;
  out.from = Math.max(Math.floor((at - off[1] * MIN) / five) * five, Math.floor(now / five) * five); out.to = Math.ceil((at + off[2] * MIN) / five) * five;
  return out;
}

/** The same as a sentence, in the time of the event. */
export function queueLine(q, zone) {
  const hm = (t) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(t), len = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
  const main = q.before ? `Q${q.no}: ${q.before} match${q.before > 1 ? 'es' : ''} before it` : `Q${q.no} is next`;
  if (q.quiet) return [main, `No new result since Q${q.last}, ${hm(q.start)}`];
  return [main, q.to && `Likely ${hm(q.from)}\u2013${hm(q.to)}${+hm(q.to).slice(0, 2) >= 20 ? ' or tomorrow' : ''}`, q.late > 360 ? 'Event is a day behind' : q.late > 5 ? `Event ${len(q.late)} late` : 'Event on time', `Last result Q${q.last}, ${hm(q.start)}`].filter(Boolean);
}
