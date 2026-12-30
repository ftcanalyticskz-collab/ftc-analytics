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
    const [parts, events, last, mean] = await Promise.all([
      // Compact JSON, read part by part, as in storedTeamRows: findMany took over 100 MB here, and the live server ran out of memory.
      db.$queryRawUnsafe<{ j: string }[]>(
        `SELECT json_agg(json_build_array("eventCode", "matchKey", alliance,
                  (SELECT json_agg(COALESCE((x->>'number')::int, 0)) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(teams) = 'array' THEN teams ELSE '[]' END) x),
                  "npPoints", "totalPoints", date, "matchNumber", series, level))::text j
           FROM season_match_stats WHERE season = $1 GROUP BY abs(hashtext("eventCode") % 12)`, season),
      loadSeasonEvents(season),
      db.seasonTeamEpa.findMany({ where: { season: season - 1, matches: { gte: 5 } }, select: { teamNumber: true, epa: true } }),
      db.seasonMatchStat.aggregate({ where: { season: season - 1 }, _avg: { npPoints: true } }),
    ]);
    const average = (mean._avg.npPoints ?? 0) / 2;
    const prior = new Map(average > 0 ? last.map((x) => [x.teamNumber, Math.max(0, x.epa) / average] as const) : []);
    const ends = new Map(events.map((e) => [e.code, e.end ?? e.start]));
    type Row = { eventCode: string; lineup: number[]; npPoints: number | null; totalPoints: number | null; matchNumber: number; series: number };
    type Cells = [event: string, key: string, alliance: string, lineup: number[] | null, np: number | null, total: number | null, date: string | null, number: number, series: number, level: string];
    const matches = new Map<string, { at: string; quals: boolean; row: Row; red?: Row; blue?: Row }>();
    for (const { j } of parts) for (const [eventCode, matchKey, alliance, lineup, npPoints, totalPoints, date, matchNumber, series, level] of JSON.parse(j) as Cells[]) {
      const row: Row = { eventCode, lineup: lineup ?? [], npPoints, totalPoints, matchNumber, series };
      const key = `${eventCode}|${matchKey.replace(/:(red|blue)$/, '')}`;
      const match = matches.get(key) ?? { at: (ends.get(eventCode) ?? date ?? '').slice(0, 10), quals: level === 'qualification', row };
      match[alliance === 'red' ? 'red' : 'blue'] = row;
      matches.set(key, match);
    }
    const order = [...matches].sort(([, a], [, b]) =>
      a.at.localeCompare(b.at) || a.row.eventCode.localeCompare(b.row.eventCode) || Number(b.quals) - Number(a.quals) ||
      (a.quals ? 0 : a.row.series - b.row.series) || a.row.matchNumber - b.row.matchNumber);

    const epa = createEpa(prior), played = new Map<number, number>();
    const rating = (team: number): Rating | undefined => { const v = epa.get(team); return v === undefined ? undefined : [v, played.get(team) ?? 0]; };
    const before: SeasonForecast['before'] = {};
    const misses: number[] = [];
    const hits = Array.from({ length: 5 }, (): [number, number] => [0, 0]);
    let right = 0, of = 0;
    for (const [key, { red, blue }] of order) {
      if (red?.npPoints == null || blue?.npPoints == null) continue;
      const chance = redChance(red.lineup.map(rating), blue.lineup.map(rating));
      if (chance !== null) {
        const expected = [red, blue].map((side) => Math.max(0, Math.round(side.lineup.reduce((a, t) => a + rating(t)![0], 0))));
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
        epa.observe({ lineup: side.lineup, np: side.npPoints!, auto: 0, endgame: 0 });
        for (const team of side.lineup) played.set(team, (played.get(team) ?? 0) + 1);
      }
    }
    const now: Record<string, Rating> = {};
    for (const team of new Set([...prior.keys(), ...played.keys()])) { const v = rating(team); if (v) now[team] = [Math.round(v[0] * 10) / 10, v[1]]; }
    misses.sort((a, b) => a - b);
    return { before, now, right, of, off: Math.round(misses[misses.length >> 1] ?? 0), hits };
  }, (f) => (f ? 900 : 15));
}
