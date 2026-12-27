import { cached } from './cache';
import { config } from './config';
import * as events from './providers/ftcEvents';
import { fieldScore, levelFor } from './eventStrength';

/**
 * Сколько команд заявлено на каждый турнир.
 *
 * Спрашивается только про те турниры, что сейчас на экране. У FIRST заявка
 * живёт отдельным запросом на турнир, поэтому страница в двадцать пять строк
 * -- это двадцать пять запросов; они идут пачками и кладутся в кэш, так что
 * платит за них только первый заход на страницу.
 */

/**
 * Сколько заявок тянуть одновременно.
 *
 * Было 8: страница из 25 турниров шла четырьмя волнами, и при обычной
 * латентности FIRST в 2-4 с на запрос это и давало те самые ~12-24 с на
 * `/events?tab=upcoming` из аудита. 16 укладывает те же 25 турниров в две
 * волны. Выше поднимать не стал: `getSeasonTeams` рядом уже предупреждает,
 * что тридцать одновременных -- заявка на отказ по частоте у FIRST, и здесь
 * та же граница.
 */
const CONCURRENCY = 16;

export async function getEventTeamCounts(season: number, codes: string[]): Promise<Record<string, [teams: number, level: number | null]>> {
  const wanted = [...new Set(codes)].filter(Boolean);
  if (wanted.length === 0) return {};

  return cached(`eventTeamsLevel:${season}:${wanted.join(',')}`, config.ttl.static, async () => {
    const counts: Record<string, [number, number | null]> = {};
    // Уровень будущего турнира: та же шкала, что у сыгранных, по лучшему npOPR заявленных команд в этом сезоне.
    const { storedTeamRows } = await import('./seasonStore');
    const best = new Map<number, number>();
    for (const r of (await storedTeamRows(season, 'All').catch(() => null)) ?? [])
      if (r.npOpr != null) best.set(r.teamNumber, Math.max(best.get(r.teamNumber) ?? -Infinity, r.npOpr));
    let next = 0;

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, wanted.length) }, async () => {
        for (;;) {
          const index = next;
          next += 1;
          if (index >= wanted.length) return;

          const code = wanted[index];
          const roster = await events.getEventTeams(season, code).catch(() => null);
          // Отказ и пустая заявка -- разное: ноль ставится только там, где
          // FIRST ответил, но заявки ещё нет. На отказ графа остаётся пустой.
          if (!roster) continue;
          const known = roster.map((t) => best.get(t.teamNumber)).filter((x): x is number => x != null);
          // Как у сыгранных: меньше четырёх команд не состав. И меньше половины заявки -- ещё не уровень.
          counts[code] = [roster.length, known.length >= 4 && known.length * 2 >= roster.length ? levelFor(fieldScore(known)) : null];
        }
      }),
    );

    return counts;
  });
}
