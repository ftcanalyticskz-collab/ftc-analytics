import { redChance, type Rating } from '../../public/ui3/chance.js';
import { cached } from './cache';
import { conceptDb } from './db';
import { createEpa } from './epa';
import { loadSeasonEvents } from './eventList';

export interface SeasonForecast {
  /** `event|level:series:number` of a played match: the red chance and both expected scores before it. */
  before: Record<string, [chance: number, red: number, blue: number]>;
  /** Every team's rating after its latest match; a team yet to play this season has the one it starts from. */
  now: Record<string, Rating>;
  right: number;
  of: number;
  /** Half of the alliances finished within this many points of the expected score. */
  off: number;
  /** How stated chances came true: favourites given 50-59%, 60-69%, ... 90-99% as [won, matches]. */
  hits: [won: number, of: number][];
}

export async function getSeasonForecast(season: number): Promise<SeasonForecast | null> {
  return cached(`forecast:v4:${season}`, 900, async () => {
    const db = conceptDb();
    if (!db) return null;
    const [rows, events, last, mean] = await Promise.all([
      db.seasonMatchStat.findMany({
        where: { season },
        select: { eventCode: true, matchKey: true, alliance: true, teams: true, npPoints: true, totalPoints: true, date: true, matchNumber: true, series: true, level: true },
      }),
      loadSeasonEvents(season),
      db.seasonTeamEpa.findMany({ where: { season: season - 1, matches: { gte: 5 } }, select: { teamNumber: true, epa: true } }),
      db.seasonMatchStat.aggregate({ where: { season: season - 1 }, _avg: { npPoints: true } }),
    ]);
    const average = (mean._avg.npPoints ?? 0) / 2;
    const prior = new Map(average > 0 ? last.map((x) => [x.teamNumber, Math.max(0, x.epa) / average] as const) : []);
    const ends = new Map(events.map((e) => [e.code, e.end ?? e.start]));
    type Row = (typeof rows)[number];
    const matches = new Map<string, { at: string; quals: boolean; row: Row; red?: Row; blue?: Row }>();
    for (const row of rows) {
      const key = `${row.eventCode}|${row.matchKey.replace(/:(red|blue)$/, '')}`;
      const match = matches.get(key) ?? { at: (ends.get(row.eventCode) ?? row.date ?? '').slice(0, 10), quals: row.level === 'qualification', row };
      match[row.alliance === 'red' ? 'red' : 'blue'] = row;
      matches.set(key, match);
    }
    const order = [...matches].sort(([, a], [, b]) =>
      a.at.localeCompare(b.at) || a.row.eventCode.localeCompare(b.row.eventCode) || Number(b.quals) - Number(a.quals) ||
      (a.quals ? 0 : a.row.series - b.row.series) || a.row.matchNumber - b.row.matchNumber);

    const epa = createEpa(prior), played = new Map<number, number>();
    const lineup = (row: Row) => (row.teams as { number: number }[]).map((t) => Number(t.number));
    const rating = (team: number): Rating | undefined => { const v = epa.get(team); return v === undefined ? undefined : [v, played.get(team) ?? 0]; };
    const before: SeasonForecast['before'] = {};
    const misses: number[] = [];
    const hits = Array.from({ length: 5 }, (): [number, number] => [0, 0]);
    let right = 0, of = 0;
    for (const [key, { red, blue }] of order) {
      if (red?.npPoints == null || blue?.npPoints == null) continue;
      const chance = redChance(lineup(red).map(rating), lineup(blue).map(rating));
      if (chance !== null) {
        const expected = [red, blue].map((side) => Math.max(0, Math.round(lineup(side).reduce((a, t) => a + rating(t)![0], 0))));
        before[key] = [chance, expected[0], expected[1]];
        misses.push(Math.abs(red.npPoints - expected[0]), Math.abs(blue.npPoints - expected[1]));
        const margin = (red.totalPoints ?? 0) - (blue.totalPoints ?? 0);
        if (margin && chance !== 50) {
          const won = chance > 50 === margin > 0, bin = hits[Math.floor(Math.max(chance, 100 - chance) / 10) - 5];
          of += 1; bin[1] += 1;
          if (won) { right += 1; bin[0] += 1; }
        }
      }
      for (const side of [red, blue]) {
        epa.observe({ lineup: lineup(side), np: side.npPoints!, auto: 0, endgame: 0 });
        for (const team of lineup(side)) played.set(team, (played.get(team) ?? 0) + 1);
      }
    }
    const now: Record<string, Rating> = {};
    for (const team of new Set([...prior.keys(), ...played.keys()])) { const v = rating(team); if (v) now[team] = [Math.round(v[0] * 10) / 10, v[1]]; }
    misses.sort((a, b) => a - b);
    return { before, now, right, of, off: Math.round(misses[misses.length >> 1] ?? 0), hits };
  }, (f) => (f ? 900 : 15));
}
