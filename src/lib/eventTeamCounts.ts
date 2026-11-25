import { cached } from './cache';
import { config } from './config';

/**
 * How many teams are registered at each event.
 *
 * Asked only for the events actually on screen. The provider will return the
 * whole season's team lists in one request, but that takes twelve seconds and
 * a quarter of a megabyte -- for a column. Twenty-five events come back in
 * under a second, and the answer is cached per page.
 */
export async function getEventTeamCounts(season: number, codes: string[]): Promise<Record<string, number>> {
  const wanted = [...new Set(codes)].filter(Boolean);
  if (wanted.length === 0) return {};

  return cached(`eventTeams:${season}:${wanted.join(',')}`, config.ttl.static, async () => {
    const query = `query EventTeamCounts {
      ${wanted
        .map((code, index) => `e${index}: eventByCode(season: ${season}, code: ${JSON.stringify(code)}) {
          code
          teams { teamNumber }
        }`)
        .join('\n      ')}
    }`;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return {};

      const json = (await response.json()) as {
        data?: Record<string, { code: string; teams?: { teamNumber: number }[] } | null>;
      };

      const counts: Record<string, number> = {};
      for (const entry of Object.values(json.data ?? {})) {
        if (entry?.code) counts[entry.code] = entry.teams?.length ?? 0;
      }
      return counts;
    } catch {
      // The column simply stays empty; it is not worth failing a page for.
      return {};
    }
  });
}
