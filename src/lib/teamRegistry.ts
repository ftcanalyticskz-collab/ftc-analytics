import { cached } from './cache';
import { config } from './config';
import * as events from './providers/ftcEvents';
import { COUNTRY_SENTINEL } from './regions';

/**
 * Реестр команд сезона: кто вообще есть, независимо от результатов.
 *
 * Рейтинг знает только тех, кто уже отыграл. Но поиск должен находить команду
 * и до первого турнира, а в списке стран должно быть видно, что в Китае сто
 * с лишним команд, даже если сезон там ещё не начался.
 *
 * FIRST отдаёт весь список сезона постранично -- около пятнадцати тысяч
 * записей. Он берётся один раз, кладётся в кэш и дальше обслуживает и поиск, и
 * счётчики, и списки по регионам, не трогая FIRST на каждый запрос.
 */

export interface RegistryTeam {
  number: number;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  region: string | null;
  /** Год, в котором команда вышла в FTC впервые. */
  rookieYear: number | null;
}

export async function seasonTeams(season: number): Promise<RegistryTeam[]> {
  return cached(
    `registry:${season}`,
    config.ttl.registry,
    async () => {
      const list = await events.getSeasonTeams(season).catch(() => []);

      return list.map((team) => ({
        number: team.teamNumber,
        name: team.nameShort || team.nameFull || `Team ${team.teamNumber}`,
        city: team.city,
        state: team.stateProv,
        country: team.country,
        region: team.homeRegion ?? null,
        rookieYear: team.rookieYear,
      }));
    },
    // Пустой реестр -- это отказ FIRST, а не сезон без команд: держим минуту.
    (value) => (value.length > 0 ? config.ttl.registry : 60),
  );
}

export async function teamsOfRegion(season: number, region: string): Promise<RegistryTeam[]> {
  if (!region || region === 'All') return [];
  const all = await seasonTeams(season);
  // A whole-country pick (US, Canada) is our own sentinel, not a real
  // per-team region -- same mismatch as storedTeamRows (seasonStore.ts).
  const country = COUNTRY_SENTINEL[region];
  return country ? all.filter((team) => team.country === country) : all.filter((team) => team.region === region);
}

/** Сколько команд в каждом регионе сезона. */
export async function teamCountsByRegion(season: number): Promise<Record<string, number>> {
  return cached(`registryCounts:${season}`, config.ttl.static, async () => {
    const counts: Record<string, number> = {};
    for (const team of await seasonTeams(season)) {
      if (!team.region) continue;
      counts[team.region] = (counts[team.region] ?? 0) + 1;
    }
    return counts;
  });
}
