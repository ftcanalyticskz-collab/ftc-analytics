import type { AllianceSelectionRow, MatchRecord } from './types';

/**
 * The double-elimination bracket of an FTC playoff.
 *
 * A match's series is its number in the bracket; a tie is replayed inside the
 * same series. Where a winner and a loser go next was read from the 211
 * playoffs of 2026-27 and is the same in every one of them.
 */
type Feed = [from: 'W' | 'L', match: number];
interface Slot { col: number; row: number; low?: boolean; red?: Feed; blue?: Feed }
const W = (n: number): Feed => ['W', n], L = (n: number): Feed => ['L', n];
const PLANS: Record<number, { up: number; low: number; cols: number; last: number; m: Record<number, Slot> }> = {
  4: { up: 2, low: 1, cols: 3, last: 6, m: {
    1: { col: 0, row: 0 }, 2: { col: 0, row: 1 }, 4: { col: 1, row: .5, red: W(1), blue: W(2) },
    3: { col: 0, row: 0, low: true, red: L(1), blue: L(2) }, 5: { col: 1, row: 0, low: true, red: L(4), blue: W(3) } } },
  6: { up: 2, low: 2, cols: 4, last: 10, m: {
    1: { col: 0, row: 0 }, 2: { col: 0, row: 1 }, 3: { col: 1, row: 0, blue: W(1) }, 4: { col: 1, row: 1, blue: W(2) }, 7: { col: 2, row: .5, red: W(3), blue: W(4) },
    5: { col: 0, row: 0, low: true, red: L(3), blue: L(2) }, 6: { col: 0, row: 1, low: true, red: L(4), blue: L(1) }, 8: { col: 1, row: .5, low: true, red: W(6), blue: W(5) }, 9: { col: 2, row: .5, low: true, red: L(7), blue: W(8) } } },
  8: { up: 4, low: 2, cols: 5, last: 14, m: {
    1: { col: 0, row: 0 }, 2: { col: 0, row: 1 }, 3: { col: 0, row: 2 }, 4: { col: 0, row: 3 }, 7: { col: 1, row: .5, red: W(1), blue: W(2) }, 8: { col: 1, row: 2.5, red: W(3), blue: W(4) }, 11: { col: 2, row: 1.5, red: W(7), blue: W(8) },
    5: { col: 0, row: 0, low: true, red: L(1), blue: L(2) }, 6: { col: 0, row: 1, low: true, red: L(3), blue: L(4) }, 10: { col: 1, row: 0, low: true, red: L(8), blue: W(5) }, 9: { col: 1, row: 1, low: true, red: L(7), blue: W(6) }, 12: { col: 2, row: .5, low: true, red: W(10), blue: W(9) }, 13: { col: 3, row: .5, low: true, red: L(11), blue: W(12) } } },
};

interface Side { a: number | null; teams: number[]; score: number | null; won: boolean; wait: string }
export interface BracketMatch { n: number; col: number; y: number; part: 'up' | 'low' | 'final'; title: string; red: Side; blue: Side; key: string | null; replayed: boolean; champion: boolean }
export interface Bracket { cols: number; height: number; lowY: number; matches: BracketMatch[]; lines: { from: number; to: number }[] }

export const BOX = 94, SLOT = 134, HEAD = 50;

/** Null when the event does not follow a known plan: then the list of matches is all there is to show. */
export function buildBracket(playoff: MatchRecord[], alliances: AllianceSelectionRow[]): Bracket | null {
  const plan = PLANS[alliances.length];
  if (!plan) return null;
  const of = new Map<number, number>();
  for (const a of alliances) for (const t of [a.captain, ...a.picks, a.backup]) if (t) of.set(t, a.number);
  const games = new Map<number, MatchRecord[]>();
  for (const m of playoff) games.set(m.series, [...(games.get(m.series) ?? []), m]);
  if ([...games.keys()].some((n) => !plan.m[n] && n !== plan.last && n !== plan.last + 1)) return null;

  const won = new Map<number, number>(), lost = new Map<number, number>();
  const line = (m: MatchRecord | undefined, c: 'red' | 'blue') => (m?.participants ?? []).filter((x) => x.alliance === c).sort((a, b) => a.station - b.station).map((x) => x.teamNumber);
  const lowY = HEAD + plan.up * SLOT + 8;
  const make = (n: number, s: Slot, part: BracketMatch['part'], y: number, title: string): BracketMatch | null => {
    const list = (games.get(n) ?? []).sort((a, b) => a.matchNumber - b.matchNumber), m = list.filter((x) => x.played).at(-1) ?? list.at(-1);
    const done = !!m?.played && m.red.total != null && m.blue.total != null && m.red.total !== m.blue.total;
    const side = (c: 'red' | 'blue'): Side | null => {
      const teams = line(m, c), feed = s[c], due = feed && (feed[0] === 'W' ? won : lost).get(feed[1]);
      const a = teams.length ? of.get(teams[0]) ?? null : due ?? null;
      // Another plan than ours: say nothing rather than draw a wrong line.
      if (teams.length && (a === null || (due != null && due !== a))) return null;
      const alliance = alliances.find((x) => x.number === a);
      return { a, teams: teams.length ? teams : alliance ? [alliance.captain, ...alliance.picks].filter((x): x is number => !!x).slice(0, 2) : [], score: m?.played ? m[c].total : null, won: done && (c === 'red' ? m!.red.total! > m!.blue.total! : m!.blue.total! > m!.red.total!), wait: feed ? `${feed[0] === 'W' ? 'Winner' : 'Loser'} of match ${feed[1]}` : 'To be decided' };
    };
    const red = side('red'), blue = side('blue');
    if (!red || !blue) return null;
    if (done && red.a !== null && blue.a !== null) { won.set(n, red.won ? red.a : blue.a); lost.set(n, red.won ? blue.a : red.a); }
    return { n, col: s.col, y, part, title, red, blue, key: m ? `playoff:${m.series ?? 0}:${m.matchNumber}` : null, replayed: list.length > 1, champion: false };
  };

  const matches: BracketMatch[] = [];
  for (const n of Object.keys(plan.m).map(Number).sort((a, b) => a - b)) {
    const s = plan.m[n], x = make(n, s, s.low ? 'low' : 'up', (s.low ? lowY + HEAD : HEAD) + s.row * SLOT, `Match ${n}`);
    if (!x) return null;
    matches.push(x);
  }
  const by = (n: number) => matches.find((x) => x.n === n)!;
  const ups = matches.filter((x) => x.part === 'up').at(-1)!.n, lows = matches.filter((x) => x.part === 'low').at(-1)!.n;
  const slot: Slot = { col: plan.cols - 1, row: 0, red: W(ups), blue: W(lows) }, second = games.has(plan.last + 1);
  const mid = (by(ups).y + by(lows).y) / 2, first = make(plan.last, slot, 'final', second ? mid - SLOT / 2 : mid, second ? 'Final 1' : 'Final');
  if (!first) return null;
  matches.push(first);
  if (second) {
    const x = make(plan.last + 1, { col: slot.col, row: 0 }, 'final', mid + SLOT / 2, 'Final 2');
    if (!x) return null;
    matches.push(x);
  }
  // The upper side has a life to spare: beaten once in the final, it plays a second match.
  const end = matches.at(-1)!, title = won.get(end.n);
  end.champion = title != null && (second || title === won.get(ups));
  const lines = matches.flatMap((x) => { const s = x.n === plan.last ? slot : plan.m[x.n]; return s ? [s.red, s.blue].filter((f): f is Feed => f?.[0] === 'W').map((f) => ({ from: f[1], to: x.n })) : []; });
  return { cols: plan.cols, height: lowY + HEAD + plan.low * SLOT - (SLOT - BOX) + 24, lowY, matches, lines };
}
