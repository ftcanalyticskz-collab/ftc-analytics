import { teamCountsByRegion } from './teamRegistry';
import { resultRegionCounts } from './seasonStore';

/**
 * Сколько команд в каждом регионе сезона -- для фильтра над рейтингом, где
 * числа должны совпадать с тем, что реально в таблице: командой с результатом,
 * а не каждой заявленной на сезон. Реестр FIRST -- запасной вариант, пока по
 * сезону ещё нет посчитанных строк (самое начало сезона, до первых турниров).
 */

export type RegionCounts = Record<string, number>;

export async function getRegionCounts(season: number): Promise<RegionCounts> {
  const results = await resultRegionCounts(season).catch(() => ({}));
  if (Object.keys(results).length > 0) return results;
  return teamCountsByRegion(season).catch(() => ({}));
}
