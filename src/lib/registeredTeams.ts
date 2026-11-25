import { cached } from './cache';
import { config } from './config';
import type { TeamRecordRow } from './leaderboard';

/**
 * The teams registered in a region, whatever they have played.
 *
 * The leaderboard ranks teams by their results, which means a region where the
 * season has not started yet ranks nobody and the page said "not published
 * yet" -- as though the country had no teams at all. It has: China has well
 * over a hundred, they simply have not competed.
 *
 * This lists them from the registry instead, with every figure left empty
 * rather than filled with a zero. A blank is the truth; a zero would read as a
 * team that scored nothing.
 */
export async function getRegisteredTeams(region: string, limit = 500): Promise<TeamRecordRow[]> {
  if (!region || region === 'All') return [];

  return cached(`registered:${region}`, config.ttl.static, async () => {
    const query = `{
      teamsSearch(region: ${region}, limit: ${Math.max(1, Math.min(1000, limit))}) {
        number
        name
        location { city state country }
      }
    }`;

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return [];

      const json = (await response.json()) as {
        data?: {
          teamsSearch?: {
            number: number;
            name: string | null;
            location?: { city: string | null; state: string | null; country: string | null } | null;
          }[];
        };
      };

      return (json.data?.teamsSearch ?? [])
        .map((team) => ({
          // No result means no place in any ranking, and none is invented.
          place: null,
          teamNumber: team.number,
          name: team.name ?? '',
          city: team.location?.city ?? null,
          state: team.location?.state ?? null,
          country: team.location?.country ?? null,
          eventCode: '',
          eventName: '',
          eventStart: null,
          eventEnd: null,
          npOpr: null,
          autoOpr: null,
          dcOpr: null,
          npAvg: null,
          eventRank: null,
          rank: null,
          worldRank: null,
          rankedTeams: null,
          wins: 0,
          losses: 0,
          ties: 0,
        }))
        .sort((a, b) => a.teamNumber - b.teamNumber);
    } catch {
      return [];
    }
  });
}
