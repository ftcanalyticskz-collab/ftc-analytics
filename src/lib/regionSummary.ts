import { cached } from './cache';
import { config } from './config';

/**
 * The headline figures for whichever region is being looked at.
 *
 * A ranking table answers "who is best"; this answers "best out of how many",
 * which is the question the table cannot. Both numbers come from the provider's
 * own counts rather than from the rows on screen, so paging through the table
 * never changes them.
 */

export interface RegionSummary {
  /** Teams in this region with a published result this season. */
  ranked: number;
  /** Teams with a result worldwide, the denominator for the share. */
  rankedWorld: number;
  /** Every team registered for the season, worldwide. */
  activeWorld: number;
  /** This region's share of the ranked field, 0-1. */
  share: number | null;
}

export async function getRegionSummary(season: number, region: string): Promise<RegionSummary | null> {
  const scope = region && region !== 'All' ? region : 'All';

  return cached(`regionSummary:${season}:${scope}`, config.ttl.static, async () => {
    const query = `query RegionSummary($season: Int!) {
      world: tepRecords(season: $season, region: All, sortBy: "totalPointsNpOpr", sortDir: Desc, skip: 0, take: 1) {
        count
      }
      here: tepRecords(season: $season, region: ${scope}, sortBy: "totalPointsNpOpr", sortDir: Desc, skip: 0, take: 1) {
        count
      }
      active: activeTeamsCount(season: $season)
    }`;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { season } }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return null;

      const json = (await response.json()) as {
        data?: { world?: { count: number } | null; here?: { count: number } | null; active?: number | null };
      };
      if (!json.data) return null;

      const ranked = json.data.here?.count ?? 0;
      const rankedWorld = json.data.world?.count ?? 0;

      return {
        ranked,
        rankedWorld,
        activeWorld: json.data.active ?? 0,
        share: rankedWorld > 0 ? ranked / rankedWorld : null,
      };
    } catch {
      return null;
    }
  });
}
