import { cached } from './cache';
import { config } from './config';
import { getRegions } from './leaderboard';

/**
 * How many teams each region has this season.
 *
 * A country picker that only lists names makes you open each one to find out
 * whether it has 1,300 teams or four. The provider will not return this as a
 * list, but it answers a count per region, and GraphQL aliases let all 128 of
 * them travel in a single request -- about a second, cached for the day, rather
 * than 128 round trips.
 */

export type RegionCounts = Record<string, number>;

export async function getRegionCounts(season: number): Promise<RegionCounts> {
  return cached(`regionCounts:${season}`, config.ttl.static, async () => {
    const regions = (await getRegions()).filter((region) => region !== 'All');
    if (regions.length === 0) return {};

    // `tepRecords` is asked for one row purely to read its `count`.
    const query = `query RegionCounts($season: Int!) {
      ${regions
        .map(
          (region, index) =>
            `r${index}: tepRecords(season: $season, region: ${region}, sortBy: "totalPointsNpOpr", sortDir: Desc, skip: 0, take: 1) { count }`,
        )
        .join('\n      ')}
    }`;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { season } }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return {};

      const json = (await response.json()) as { data?: Record<string, { count?: number } | null> };
      if (!json.data) return {};

      const counts: RegionCounts = {};
      regions.forEach((region, index) => {
        const count = json.data?.[`r${index}`]?.count ?? 0;
        // A region with nothing in it is left out rather than shown as zero.
        if (count > 0) counts[region] = count;
      });
      return counts;
    } catch {
      return {};
    }
  });
}
