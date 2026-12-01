import { cached } from './cache';
import { config } from './config';
import { storedMatchPage } from './seasonStore';

/**
 * Лучший альянсный счёт сезона в каждом регионе.
 *
 * Величина -- не OPR команды, а то, что две команды набрали в одном матче:
 * вопрос «кто сильнее» и вопрос «какая пара дала максимум» -- разные, и второй
 * в альянс-селекшене весит больше. Сильная команда с слабым напарником даёт
 * меньше, чем две средних, которые друг друга дополняют.
 *
 * Берётся из нашего же сезонного хранилища: одна страница матчей мира по
 * убыванию счёта без штрафов, из которой оставляется первая строка каждого
 * региона.
 */

export interface DuoTeam {
  teamNumber: number;
  name: string;
}

export interface DuoRow {
  /** Код региона FIRST: `CN`, `KZ`, `USMI`. */
  region: string;
  np: number;
  total: number | null;
  auto: number | null;
  teleop: number | null;
  teams: DuoTeam[];
  eventName: string | null;
  eventStart: string | null;
  city: string | null;
  country: string | null;
}

/**
 * Сколько матчей просмотреть.
 *
 * Регионов около ста тридцати, и слабые из них стоят глубоко: тысяча верхних
 * строк накрывает почти все, а те, что не попали, -- это регионы, где сезон
 * ещё толком не начался.
 */
const WINDOW = 1000;

/** Тренировка: счёт настоящий, но условия другие. */
const PRACTICE = /scrimmage|practice|skirmish/i;

/**
 * Регион для показа: страна, а у США -- штат.
 *
 * FIRST режет Техас на четыре кода, и в списке «лучшая пара региона» это дало
 * бы Техас четырьмя строками подряд с разными числами -- читается как ошибка.
 */
function displayRegion(code: string): string {
  if (code.startsWith('US') && code.length > 2) return `US${code.slice(2, 4)}`;
  return code.length > 2 ? code.slice(0, 2) : code;
}

export async function bestDuos(season: number, limit = 10): Promise<DuoRow[]> {
  return cached(`bestDuo:${season}:${limit}`, config.ttl.static, async () => {
    const page = await storedMatchPage(season, 'All', 'npPoints', true, 0, WINDOW);
    if (!page) return [];

    const seen = new Set<string>();
    const rows: DuoRow[] = [];

    for (const match of page.rows) {
      if (typeof match.npPoints !== 'number') continue;
      if (PRACTICE.test(match.eventName)) continue;
      if (match.teams.length < 2) continue;

      if (!match.region) continue;
      const region = displayRegion(match.region);
      if (seen.has(region)) continue;
      seen.add(region);

      rows.push({
        region,
        np: match.npPoints,
        total: match.totalPoints,
        auto: match.autoPoints,
        teleop: match.telePoints,
        teams: match.teams.map((team) => ({ teamNumber: team.number, name: team.name ?? '' })),
        eventName: match.eventName,
        eventStart: match.date,
        city: match.place,
        country: null,
      });

      if (rows.length >= limit) break;
    }

    return rows;
  });
}
