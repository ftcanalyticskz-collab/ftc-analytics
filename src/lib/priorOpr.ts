import { cached } from './cache';
import { config } from './config';
import { oprFromMatches } from './eventAnalytics';
import type { PriorOpr } from './opr';
import * as events from './providers/ftcEvents';
import { loadMatches, newSyncStats } from './sync';

/**
 * Чем команды приехали на турнир, который ещё не начался.
 *
 * До первых матчей своего OPR у турнира нет, и показывать в таблице пустоту
 * бессмысленно: вся её польза до начала -- понять, кто сильный. Берём OPR
 * каждой команды с её прошлого турнира этого же сезона, посчитанный нами из
 * официальных результатов, и подписываем, с какого именно турнира цифра.
 *
 * Считается по турнирам, а не по командам: тридцать команд обычно приезжают с
 * трёх-четырёх прошлых отборов, так что расчёт идёт на каждый такой турнир
 * один раз, а не тридцать.
 */
export async function getEventPriorOpr(season: number, code: string): Promise<Map<number, PriorOpr>> {
  return cached(`priorOpr:${season}:${code}`, config.ttl.static, async () => {
    const result = new Map<number, PriorOpr>();

    const [event, roster] = await Promise.all([
      events.getEvent(season, code),
      events.getEventTeams(season, code),
    ]);
    if (!event || roster.length === 0) return result;

    const start = event.dateStart?.slice(0, 10) ?? null;
    if (!start) return result;

    const teamNumbers = roster.map((team) => team.teamNumber);

    /**
     * Какие турниры каждая команда отыграла раньше. Список турниров команды --
     * один запрос, и он кэшируется: тот же список нужен её собственной
     * странице.
     */
    const histories = await Promise.all(
      teamNumbers.map(async (teamNumber) => {
        const all = await events.getTeamEvents(season, teamNumber).catch(() => []);
        const earlier = all
          .filter((entry) => entry.code !== code && entry.dateStart && entry.dateStart.slice(0, 10) < start)
          .sort((a, b) => (b.dateStart ?? '').localeCompare(a.dateStart ?? ''));
        return { teamNumber, latest: earlier[0]?.code ?? null };
      }),
    );

    const wanted = [...new Set(histories.map((entry) => entry.latest).filter((value): value is string => Boolean(value)))];
    if (wanted.length === 0) return result;

    const stats = newSyncStats();
    const byEvent = new Map<string, ReturnType<typeof oprFromMatches>>();
    await Promise.all(
      wanted.map(async (eventCode) => {
        const matches = await loadMatches(stats, season, eventCode).catch(() => []);
        byEvent.set(eventCode, oprFromMatches(matches));
      }),
    );

    for (const { teamNumber, latest } of histories) {
      if (!latest) continue;
      const row = byEvent.get(latest)?.get(teamNumber);
      if (!row) continue;
      result.set(teamNumber, {
        eventCode: latest,
        npOpr: row.npOpr,
        autoOpr: row.autoOpr,
        teleOpr: row.teleOpr,
        matches: row.matches,
      });
    }

    return result;
  });
}
