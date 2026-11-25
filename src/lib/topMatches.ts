import { cached } from './cache';
import { config } from './config';
import { scoreTypeFor } from './providers/ftcScout';

/**
 * The season's highest-scoring alliances, match by match.
 *
 * The records page answers "what is the record"; this answers "and what came
 * next", which is the question anyone looking at a leaderboard asks second.
 * Paged and sorted by the provider, so the ordering is its own rather than a
 * re-sort of whatever the first page happened to contain.
 */

export interface TopMatchRow {
  place: number | null;
  alliance: 'red' | 'blue';
  teams: { number: number; name: string | null; country: string | null }[];
  npPoints: number | null;
  totalPoints: number | null;
  autoPoints: number | null;
  telePoints: number | null;
  eventCode: string;
  eventName: string | null;
  place_: string | null;
  date: string | null;
  matchNumber: number;
  /** The bracket position; every elimination match reports number 1. */
  series: number;
  level: string | null;
}

export interface TopMatchPage {
  rows: TopMatchRow[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export const TOP_MATCH_SORTS = ['np', 'total', 'auto', 'tele'] as const;
export type TopMatchSort = (typeof TOP_MATCH_SORTS)[number];

/** The provider's own sort keys; an unknown one silently falls back to its default. */
const SORT_KEY: Record<TopMatchSort, string> = {
  np: 'totalPointsNp',
  total: 'totalPoints',
  auto: 'autoPoints',
  tele: 'dcPoints',
};

/**
 * Which end of the ranking to show.
 *
 * The provider sorts the whole season, so asking it for the other direction
 * gives the genuinely lowest-scoring alliances rather than the tail of the page
 * that happened to be loaded.
 */
export type SortDir = 'desc' | 'asc';

export function isSortDir(value: string | undefined): value is SortDir {
  return value === 'asc' || value === 'desc';
}

export const TOP_MATCH_PAGE_SIZE = 25;

export function isTopMatchSort(value: string | undefined): value is TopMatchSort {
  return !!value && (TOP_MATCH_SORTS as readonly string[]).includes(value);
}

interface RawRow {
  noFilterSkipRank: number;
  data: {
    alliance: 'Red' | 'Blue';
    match: {
      matchNum: number;
      series?: number;
      tournamentLevel: string | null;
      eventCode: string;
      event?: { name?: string; start?: string | null; location?: { city: string | null; country: string | null } | null } | null;
      teams: {
        teamNumber: number;
        alliance: 'Red' | 'Blue';
        team?: { name?: string; location?: { country: string | null } | null } | null;
      }[];
      scores?: Record<'red' | 'blue', Record<string, number> | null> | null;
    };
  };
}

export async function getTopMatches({
  season,
  page = 1,
  sort = 'np',
  region = 'All',
  dir = 'desc',
}: {
  season: number;
  page?: number;
  sort?: TopMatchSort;
  region?: string;
  dir?: SortDir;
}): Promise<TopMatchPage> {
  const current = Math.max(1, Math.floor(page));
  const skip = (current - 1) * TOP_MATCH_PAGE_SIZE;
  const key = `topMatches:${season}:${sort}:${dir}:${region}:${current}`;

  return cached(key, config.ttl.static, async () => {
    const empty: TopMatchPage = { rows: [], total: 0, page: current, pageSize: TOP_MATCH_PAGE_SIZE, pages: 0 };

    const query = `
      query TopMatches($season: Int!, $sortBy: String!, $sortDir: SortDir!, $region: RegionOption!, $skip: Int!, $take: Int!) {
        matchRecords(season: $season, sortBy: $sortBy, sortDir: $sortDir, region: $region, skip: $skip, take: $take) {
          count
          data {
            noFilterSkipRank
            data {
              alliance
              match {
                matchNum
                series
                tournamentLevel
                eventCode
                event { name start location { city country } }
                teams { teamNumber alliance team { name location { country } } }
                scores {
                  ... on ${scoreTypeFor(season)} {
                    red { totalPoints totalPointsNp autoPoints dcPoints }
                    blue { totalPoints totalPointsNp autoPoints dcPoints }
                  }
                }
              }
            }
          }
        }
      }
    `;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query,
          variables: {
            season,
            sortBy: SORT_KEY[sort],
            sortDir: dir === 'asc' ? 'Asc' : 'Desc',
            region,
            skip,
            take: TOP_MATCH_PAGE_SIZE,
          },
        }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return empty;

      const json = (await response.json()) as {
        data?: { matchRecords?: { count: number; data: RawRow[] } | null };
      };
      const payload = json.data?.matchRecords;
      if (!payload) return empty;

      const rows: TopMatchRow[] = payload.data.map((entry, index) => {
        const alliance = entry.data.alliance === 'Red' ? 'red' : 'blue';
        const side = entry.data.match.scores?.[alliance] ?? null;
        const match = entry.data.match;

        return {
          /**
           * The provider only ranks a descending sort -- read the other way it
           * answers 1 for every row -- so counting from the bottom is done here
           * from the row's position in the page.
           */
          place:
            dir === 'asc'
              ? skip + index + 1
              : entry.noFilterSkipRank > 0
                ? entry.noFilterSkipRank
                : null,
          alliance,
          teams: match.teams
            .filter((team) => (team.alliance === 'Red' ? 'red' : 'blue') === alliance)
            .map((team) => ({
              number: team.teamNumber,
              name: team.team?.name ?? null,
              country: team.team?.location?.country ?? null,
            })),
          npPoints: typeof side?.totalPointsNp === 'number' ? side.totalPointsNp : null,
          totalPoints: typeof side?.totalPoints === 'number' ? side.totalPoints : null,
          autoPoints: typeof side?.autoPoints === 'number' ? side.autoPoints : null,
          // `dcPoints` is the whole driver-controlled period, endgame included.
          telePoints: typeof side?.dcPoints === 'number' ? side.dcPoints : null,
          eventCode: match.eventCode,
          eventName: match.event?.name ?? null,
          place_: [match.event?.location?.city, match.event?.location?.country].filter(Boolean).join(', ') || null,
          date: match.event?.start ?? null,
          matchNumber: match.matchNum,
          series: match.series ?? 0,
          level: match.tournamentLevel,
        };
      });

      return {
        rows,
        total: payload.count,
        page: current,
        pageSize: TOP_MATCH_PAGE_SIZE,
        pages: Math.max(1, Math.ceil(payload.count / TOP_MATCH_PAGE_SIZE)),
      };
    } catch {
      return empty;
    }
  });
}
