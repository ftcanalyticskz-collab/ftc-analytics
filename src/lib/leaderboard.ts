import { cached } from './cache';
import { config } from './config';

/**
 * Season performance records: every team's best event of the season, ranked.
 *
 * This is the provider's own ranking table rather than anything computed here,
 * so a row says exactly what the official analytics say. The list is paged on
 * the server -- a season carries well over a thousand rows and sending them
 * all would be a megabyte of HTML nobody reads.
 */

export interface TeamRecordRow {
  /**
   * Position in the whole ranking (region-relative when a region is chosen),
   * or null for a team's second and further events: the ranking counts each
   * team once, by its best result, but still lists the rest.
   */
  place: number | null;
  teamNumber: number;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  eventCode: string;
  eventName: string;
  eventStart: string | null;
  eventEnd: string | null;
  /** OPR with penalty points excluded -- what the providers rank on. */
  npOpr: number | null;
  autoOpr: number | null;
  dcOpr: number | null;
  /** Average match score, penalties excluded. */
  npAvg: number | null;
  rank: number | null;
  /** Season rank worldwide, and how many teams are ranked at all. */
  worldRank: number | null;
  rankedTeams: number | null;
  /**
   * Null for a remote event, where a team played alone and no win-loss record
   * exists -- distinct from an honest 0-0-0.
   */
  wins: number | null;
  losses: number | null;
  ties: number | null;
}

export interface TeamRecordsPage {
  rows: TeamRecordRow[];
  /** Rows in the whole ranking, after the region filter. */
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export const RECORD_SORTS = ['npOpr', 'autoOpr', 'dcOpr', 'npAvg', 'rank', 'record'] as const;
export type RecordSort = (typeof RECORD_SORTS)[number];

/**
 * UI column -> the provider's sort key.
 *
 * These are the exact strings its own records table sends. An unrecognised key
 * is not an error there: the response comes back silently sorted by the
 * default column, so a plausible-looking guess like "opr.autoPoints" produces
 * a table that simply ignores the header you clicked.
 */
const SORT_KEY: Record<RecordSort, string> = {
  npOpr: 'totalPointsNpOpr',
  autoOpr: 'autoPointsOpr',
  dcOpr: 'dcPointsOpr',
  npAvg: 'totalPointsNpAvg',
  rank: 'eventRank',
  record: 'eventRecord',
};

export const PAGE_SIZE = 50;

export function isRecordSort(value: string | undefined): value is RecordSort {
  return !!value && (RECORD_SORTS as readonly string[]).includes(value);
}

/**
 * Match stats are a union with one member per season, because the scoring
 * changes every year. Only the season on screen can appear in the response, so
 * the query asks for that member alone.
 */
function statsTypes(season: number): string[] {
  if (season === 2020 || season === 2021) {
    return [`TeamEventStats${season}Trad`, `TeamEventStats${season}Remote`];
  }
  return [`TeamEventStats${season}`];
}

function buildQuery(season: number): string {
  // Every season's group exposes these four totals under the same names; the
  // game-specific fields below them are what differ. Remote events of the 2020
  // and 2021 seasons have no win-loss record at all -- a team played alone --
  // and asking for one is a query error, not an empty column.
  const fragments = statsTypes(season)
    .map(
      (type) => `
        ... on ${type} {
          rank
          ${type.endsWith('Remote') ? '' : 'wins losses ties'}
          opr { autoPoints dcPoints totalPointsNp }
          avg { totalPointsNp }
        }`,
    )
    .join('\n');

  return `
    query TeamRecords($season: Int!, $sortBy: String!, $sortDir: SortDir!, $region: RegionOption!, $skip: Int!, $take: Int!) {
      tepRecords(
        season: $season
        sortBy: $sortBy
        sortDir: $sortDir
        region: $region
        skip: $skip
        take: $take
      ) {
        count
        data {
          filterSkipRank
          data {
            teamNumber
            eventCode
            team {
              name
              location { city state country }
              quickStats(season: $season) { count tot { rank } }
            }
            event { name start end }
            stats { ${fragments} }
          }
        }
      }
    }
  `;
}

interface RawRow {
  /** 0 marks a row that the ranking skipped -- not this team's best event. */
  filterSkipRank: number;
  data: {
    teamNumber: number;
    eventCode: string;
    team?: {
      name?: string;
      location?: { city: string | null; state: string | null; country: string | null } | null;
      quickStats?: { count?: number; tot?: { rank: number } | null } | null;
    } | null;
    event?: { name?: string; start?: string | null; end?: string | null } | null;
    stats?: {
      rank?: number;
      wins?: number;
      losses?: number;
      ties?: number;
      opr?: { autoPoints: number; dcPoints: number; totalPointsNp: number } | null;
      avg?: { totalPointsNp: number } | null;
    } | null;
  };
}

export interface TeamRecordsQuery {
  season: number;
  page?: number;
  sort?: RecordSort;
  desc?: boolean;
  region?: string;
}

export async function getTeamRecords({
  season,
  page = 1,
  sort = 'npOpr',
  desc = true,
  region = 'All',
}: TeamRecordsQuery): Promise<TeamRecordsPage> {
  const current = Math.max(1, Math.floor(page));
  const skip = (current - 1) * PAGE_SIZE;
  const key = `records:${season}:${sort}:${desc ? 'd' : 'a'}:${region}:${current}`;

  return cached(key, config.ttl.static, async () => {
    const empty: TeamRecordsPage = { rows: [], total: 0, page: current, pageSize: PAGE_SIZE, pages: 0 };

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: buildQuery(season),
          variables: {
            season,
            sortBy: SORT_KEY[sort],
            sortDir: desc ? 'Desc' : 'Asc',
            region,
            skip,
            take: PAGE_SIZE,
          },
        }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return empty;

      const json = (await response.json()) as {
        data?: { tepRecords?: { count: number; data: RawRow[] } | null };
      };
      const payload = json.data?.tepRecords;
      if (!payload) return empty;

      const rows: TeamRecordRow[] = payload.data.map((entry) => {
        const row = entry.data;
        const stats = row.stats ?? null;

        return {
          place: entry.filterSkipRank > 0 ? entry.filterSkipRank : null,
          teamNumber: row.teamNumber,
          name: row.team?.name ?? `Team ${row.teamNumber}`,
          city: row.team?.location?.city ?? null,
          state: row.team?.location?.state ?? null,
          country: row.team?.location?.country ?? null,
          eventCode: row.eventCode,
          eventName: row.event?.name ?? row.eventCode,
          eventStart: row.event?.start ?? null,
          eventEnd: row.event?.end ?? null,
          npOpr: stats?.opr?.totalPointsNp ?? null,
          autoOpr: stats?.opr?.autoPoints ?? null,
          dcOpr: stats?.opr?.dcPoints ?? null,
          npAvg: stats?.avg?.totalPointsNp ?? null,
          rank: stats?.rank ?? null,
          worldRank: row.team?.quickStats?.tot?.rank ?? null,
          rankedTeams: row.team?.quickStats?.count ?? null,
          wins: stats?.wins ?? null,
          losses: stats?.losses ?? null,
          ties: stats?.ties ?? null,
        };
      });

      return {
        rows,
        total: payload.count,
        page: current,
        pageSize: PAGE_SIZE,
        pages: Math.max(1, Math.ceil(payload.count / PAGE_SIZE)),
      };
    } catch {
      return empty;
    }
  });
}

/**
 * The provider's region codes, read from the schema rather than hardcoded so
 * the filter cannot drift out of date as regions are added.
 */
export async function getRegions(): Promise<string[]> {
  return cached('regions', config.ttl.static, async () => {
    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: '{ __type(name: "RegionOption") { enumValues { name } } }' }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return ['All'];

      const json = (await response.json()) as {
        data?: { __type?: { enumValues?: { name: string }[] } | null };
      };
      const values = json.data?.__type?.enumValues?.map((entry) => entry.name) ?? [];
      return values.length > 0 ? values : ['All'];
    } catch {
      return ['All'];
    }
  });
}
