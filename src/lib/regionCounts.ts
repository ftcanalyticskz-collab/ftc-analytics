import { teamCountsByRegion } from './teamRegistry';

/**
 * Сколько команд в каждом регионе сезона.
 *
 * Список стран, где только названия, заставляет открыть каждую, чтобы понять,
 * тысяча там команд или четыре. Числа берутся из официального реестра сезона
 * по коду региона самой команды -- одним списком на весь сезон, а не
 * запросом на каждую страну.
 */

export type RegionCounts = Record<string, number>;

export async function getRegionCounts(season: number): Promise<RegionCounts> {
  return teamCountsByRegion(season).catch(() => ({}));
}
