import { cached } from './cache';
import { config } from './config';

/**
 * Which teams reached the two events you cannot enter by registering.
 *
 * A world rank says how a team scores. This says where it got to, which is a
 * different claim and the one people actually trade in: "they went to Worlds"
 * is a fact about a season, not an average.
 *
 * Both are read off the events themselves rather than inferred from results.
 * A team is at the World Championship because it is on a division's roster, and
 * the rosters are published -- so this is a membership test, not a guess about
 * who was good enough.
 *
 * One request for the whole season, cached: a division roster is a few hundred
 * teams, small enough to hold and check numbers against.
 */

export interface EliteTeams {
  /** Teams on a FIRST World Championship division roster. */
  worlds: Set<number>;
}

/**
 * This season's rosters and last season's, together.
 *
 * The World Championship is in April, so from kickoff until then the current
 * season's roster is empty and the mark appears on nobody -- for most of the
 * year the only true thing to say is where a team got to last time. That is
 * said as its own mark rather than quietly reusing this season's, because
 * "went to Worlds" and "went to Worlds last season" are different claims.
 */
export interface EliteHistory {
  now: EliteTeams;
  previous: EliteTeams;
  previousSeason: number;
}

export async function getEliteHistory(season: number): Promise<EliteHistory> {
  const [now, previous] = await Promise.all([getEliteTeams(season), getEliteTeams(season - 1)]);
  return { now, previous, previousSeason: season - 1 };
}

/**
 * The premier rosters used to be fetched beside these and were never read.
 * Nothing on the site marked a premier team, so every Team Rating and team
 * profile load was carrying 1,805 team numbers a season -- and twice over,
 * once the previous season was added -- to throw them away. Dropping them cut
 * the answer from 52.8 KB to 14.7 KB.
 */
const EMPTY: EliteTeams = { worlds: new Set() };

export async function getEliteTeams(season: number): Promise<EliteTeams> {
  return cached(`eliteTeams:${season}`, config.ttl.static, async () => {
    const query = `query Elite($season: Int!) {
      worlds: eventsSearch(season: $season, limit: 60, type: FIRSTChampionship) { teams { teamNumber } }
    }`;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { season } }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return EMPTY;

      const json = (await response.json()) as {
        data?: {
          worlds?: { teams?: { teamNumber: number }[] | null }[] | null;
        };
      };
      if (!json.data) return EMPTY;

      const collect = (events: { teams?: { teamNumber: number }[] | null }[] | null | undefined) => {
        const set = new Set<number>();
        for (const event of events ?? []) {
          for (const entry of event.teams ?? []) set.add(entry.teamNumber);
        }
        return set;
      };

      return { worlds: collect(json.data.worlds) };
    } catch {
      return EMPTY;
    }
  });
}


/**
 * The glow a top-ranked team's number carries.
 *
 * Three steps, widest first: gold for the one team at the top of the world,
 * blue for the top five, white for the top ten. Nothing below that -- a mark
 * most rows have is not a mark.
 */
export function eliteGlow(worldRank: number | null | undefined): string {
  if (!worldRank || worldRank < 1) return '';
  if (worldRank === 1) return 'rank-first';
  if (worldRank <= 5) return 'rank-top5';
  if (worldRank <= 10) return 'rank-top10';
  return '';
}

/**
 * In the world's top ten.
 *
 * It was a share of the field -- the top one percent -- which sounded precise
 * and meant nothing to read: on the first page of a world ranking every row
 * qualified. A flat ten is a thing people already count in.
 */
export function isEliteRank(worldRank: number | null | undefined, _rankedTeams?: number | null): boolean {
  if (!worldRank || worldRank < 1) return false;
  return worldRank <= 10;
}
