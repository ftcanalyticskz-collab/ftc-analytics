import * as events from './providers/ftcEvents';
import { rankedCounts } from './seasonStore';

/**
 * Цифры в шапке над рейтингом: «лучший из скольких».
 *
 * Таблица отвечает «кто лучше», а это -- «из скольких», чего таблица сказать
 * не может. Числа берутся из фонового прохода по сезону, а не со строк на
 * экране, поэтому листание страниц их не меняет.
 */

export interface RegionSummary {
  /** Команд этого региона с опубликованным результатом за сезон. */
  ranked: number;
  /** Команд с результатом по миру -- знаменатель доли. */
  rankedWorld: number;
  /**
   * Сколько команд числится за сезоном у FIRST.
   *
   * Его собственный счёт из списка команд сезона, а не наша оценка: он
   * считает всех, кто зарегистрирован, включая тех, чей первый турнир ещё
   * впереди. Поэтому он заметно больше, чем «команд с результатами».
   */
  activeWorld: number | null;
  /** Доля региона в мировом поле, 0-1. */
  share: number | null;
}

export async function getRegionSummary(season: number, region: string): Promise<RegionSummary | null> {
  const [counts, activeWorld] = await Promise.all([
    rankedCounts(season, region && region !== 'All' ? region : 'All').catch(() => null),
    events.getSeasonTeamCount(season).catch(() => null),
  ]);
  if (!counts) return null;

  return {
    ranked: counts.ranked,
    rankedWorld: counts.rankedWorld,
    activeWorld,
    share: counts.rankedWorld > 0 ? counts.ranked / counts.rankedWorld : null,
  };
}
