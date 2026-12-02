import type { TeamRecordRow } from './leaderboard';
import { teamsOfRegion } from './teamRegistry';

/**
 * Команды региона -- какими бы ни были их результаты.
 *
 * Рейтинг строится по сыгранному, поэтому регион, где сезон ещё не начался,
 * не ранжирует никого, и страница говорила «пока не опубликовано» -- будто в
 * стране вообще нет команд. Они есть: в Китае их больше сотни, они просто ещё
 * не выступали.
 *
 * Здесь они берутся из официального реестра сезона, и каждая цифра оставлена
 * пустой, а не заполнена нулём: пусто -- это правда, а ноль читался бы как
 * «вышла на поле и ничего не набрала».
 */
export async function getRegisteredTeams(region: string, season: number, limit = 500): Promise<TeamRecordRow[]> {
  const teams = await teamsOfRegion(season, region).catch(() => []);

  return teams
    .slice(0, Math.max(1, limit))
    .map((team) => ({
      // Нет результата -- нет и места ни в одном рейтинге, и выдумывать его нельзя.
      place: null,
      teamNumber: team.number,
      name: team.name,
      city: team.city,
      state: team.state,
      country: team.country,
      eventCode: '',
      eventName: '',
      eventStart: null,
      eventEnd: null,
      npOpr: null,
    dpr: null,
    ccwm: null,
    epa: null,
      autoOpr: null,
      dcOpr: null,
      totalOpr: null,
      teleOpr: null,
      endgameOpr: null,
      npAvg: null,
      npMax: null,
      npDev: null,
      rank: null,
      worldRank: null,
      rankedTeams: null,
      wins: 0,
      losses: 0,
      ties: 0,
    }))
    .sort((a, b) => a.teamNumber - b.teamNumber);
}
