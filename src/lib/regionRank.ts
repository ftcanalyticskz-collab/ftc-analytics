import { cached } from './cache';
import { config } from './config';

/**
 * Where a team stands inside its country and its own region.
 *
 * The provider publishes a worldwide rank per team and nothing finer, and its
 * record filter rejects a per-team condition (the server answers with an
 * internal error however the filter is shaped). So a regional rank has to be
 * read off the regional ranking itself: one page of it, and the team's position
 * in it.
 *
 * That page is capped, which is the honest limit of this: a team outside the
 * top of a very large region gets no figure rather than a guessed one.
 */

export interface RegionStanding {
  /** Rank inside the region, or null when it is outside the fetched window. */
  rank: number | null;
  /** How many teams the region has ranked at all. */
  total: number | null;
}

const WINDOW = 300;

const QUERY = `
  query RegionRank($season: Int!, $region: RegionOption!, $take: Int!) {
    tepRecords(season: $season, region: $region, sortBy: "totalPointsNpOpr", sortDir: Desc, skip: 0, take: $take) {
      count
      data {
        filterSkipRank
        data { teamNumber team { location { state } } }
      }
    }
  }
`;

/**
 * Rank inside a region, and -- from the same page -- inside one state of it.
 *
 * Only US subdivisions exist in the provider's region list, so a state like
 * AKM or ALA cannot be queried directly. It can still be counted: the country's
 * ranking carries each team's state, so the position among its own state's
 * teams falls out of a page already being fetched.
 */
export async function getRegionStanding(
  season: number,
  region: string,
  teamNumber: number,
  withinState?: string | null,
): Promise<RegionStanding> {
  if (!region) return { rank: null, total: null };

  return cached(`regionRank:${season}:${region}:${teamNumber}:${withinState ?? ''}`, config.ttl.static, async () => {
    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { season, region, take: WINDOW } }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return { rank: null, total: null };

      const json = (await response.json()) as {
        data?: {
          tepRecords?: {
            count: number;
            data: {
              filterSkipRank: number;
              data: { teamNumber: number; team?: { location?: { state: string | null } | null } | null };
            }[];
          } | null;
        };
      };
      const payload = json.data?.tepRecords;
      if (!payload) return { rank: null, total: null };

      const ranked = payload.data.filter((row) => row.filterSkipRank > 0);

      if (withinState) {
        const inState = ranked.filter(
          (row) => (row.data.team?.location?.state ?? '').toUpperCase() === withinState.toUpperCase(),
        );
        const index = inState.findIndex((row) => row.data.teamNumber === teamNumber);
        return index === -1 ? { rank: null, total: inState.length || null } : { rank: index + 1, total: inState.length };
      }

      const found = ranked.find((row) => row.data.teamNumber === teamNumber);
      return { rank: found?.filterSkipRank ?? null, total: payload.count };
    } catch {
      return { rank: null, total: null };
    }
  });
}
