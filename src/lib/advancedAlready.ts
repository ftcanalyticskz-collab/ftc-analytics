import { cached } from './cache';
import { config } from './config';
import { loadSeasonEvents } from './eventList';
import { getEventPage } from './event';
import { advancePoints } from './advancePoints';
import { readAdminData } from './adminStore';
import { countryCode } from './flags';
import { eventAdvances } from './eventTypes';

/**
 * Кто в этом сезоне уже занял место на следующий этап.
 *
 * Квота даётся команде, а не турниру: команда, прошедшая с сентябрьского
 * отбора, в ноябре на следующем отборе место уже не занимает -- оно достаётся
 * той, что стоит ниже. Без этого таблица продвижения на каждом турнире заново
 * отдаёт квоту одним и тем же сильным командам, чего в жизни не происходит.
 *
 * Кто прошёл раньше, провайдер отдельным полем не отдаёт, поэтому считается
 * тем же способом, что и текущий турнир: очки продвижения прошлого турнира и
 * его верхушка. Это ровно то, что показывала бы вкладка Advance, открытая на
 * том турнире, -- значит, два места сайта не могут разойтись в ответе.
 */

/** Сколько турниров назад смотрим. */
const LOOKBACK = 10;

export async function teamsAlreadyAdvanced(
  season: number,
  event: { code: string; start: string | null; state: string | null; country: string | null },
  /** Квота по умолчанию -- для турниров, которым её не задали в админке. */
  slots: number,
): Promise<Set<number>> {
  if (!event.start || !event.country) return new Set();

  const key = `advanced:${season}:${event.country}:${event.state ?? ''}:${event.start}:${slots}`;

  return cached(key, config.ttl.static, async () => {
    const [all, admin] = await Promise.all([loadSeasonEvents(season), readAdminData()]);

    /**
     * Тот же регион и строго раньше: отборы одного региона кормят один и тот
     * же чемпионат, а турнир другой страны к нашей квоте отношения не имеет.
     *
     * Регион -- это страна, а не область: в Казахстане отборы в Астане и в
     * Бурабае ведут на один национальный чемпионат, и сравнение по области
     * выбрасывало IQanat из расчёта для Astana Regional. Исключение -- США,
     * где регионом FIRST считает штат.
     */
    const byState = countryCode(event.country) === 'US';
    const earlier = all
      .filter(
        (row) =>
          row.code !== event.code &&
          row.country === event.country &&
          (!byState || !event.state || !row.state || row.state === event.state) &&
          row.activity === 'completed' &&
          // Скримидж и показательные игры мест дальше не раздают.
          eventAdvances(row.type) &&
          !!row.start &&
          row.start < event.start!,
      )
      .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
      .slice(0, LOOKBACK)
      // Считаем по порядку календаря: кто прошёл в сентябре, тот в октябре
      // место уже не занимал.
      .reverse();

    const advanced = new Set<number>();

    const pages = await Promise.all(earlier.map((row) => getEventPage(season, row.code).catch(() => null)));

    for (const [index, page] of pages.entries()) {
      if (!page) continue;

      // У каждого турнира своя квота: на одном отборе дальше выходят двое, на
      // другом четверо. Задаёт её человек в админке, провайдер молчит.
      const own = admin.events[earlier[index].code.toUpperCase()]?.slots;
      const take = typeof own === 'number' ? own : slots;

      const points = advancePoints({
        awards: page.awards,
        alliances: page.alliances,
        matches: page.matches,
        ranking: page.teams.map((team) => ({
          teamNumber: team.teamNumber,
          rank: team.rank ?? null,
          avgScore: team.avgScore ?? null,
        })),
      });

      // Верхушка прошлого турнира, с тем же пропуском: команда, прошедшая ещё
      // раньше, и там места не занимала.
      let taken = 0;
      for (const row of points) {
        if (taken >= take) break;
        if (advanced.has(row.teamNumber)) continue;
        advanced.add(row.teamNumber);
        taken += 1;
      }
    }

    return advanced;
  });
}
