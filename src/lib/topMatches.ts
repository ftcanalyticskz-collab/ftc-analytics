import { scanSeason, type ScanAllianceRow } from './seasonScan';
import { storedMatchPage, type StoredMatchSort } from './seasonStore';

/**
 * Лучшие альянсы сезона, матч за матчем.
 *
 * Страница рекордов отвечает «какой рекорд», а это -- «а что дальше», второй
 * вопрос любого, кто смотрит на таблицу. Считается тем же проходом по
 * официальным результатам FIRST, что и рейтинг: сезонного списка лучших
 * матчей FIRST не публикует.
 */

export interface TopMatchRow {
  place: number | null;
  alliance: 'red' | 'blue';
  teams: { number: number; name: string | null; country: string | null }[];
  npPoints: number | null;
  totalPoints: number | null;
  autoPoints: number | null;
  telePoints: number | null;
  eventCode: string;
  eventName: string | null;
  place_: string | null;
  date: string | null;
  matchNumber: number;
  /** Место в сетке; у квалификации всегда 0. */
  series: number;
  level: string | null;
}

export interface TopMatchPage {
  rows: TopMatchRow[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export const TOP_MATCH_SORTS = ['np', 'total', 'auto', 'tele'] as const;
export type TopMatchSort = (typeof TOP_MATCH_SORTS)[number];

/** Куда смотреть: на лучшие матчи или на худшие. */
export type SortDir = 'desc' | 'asc';

export function isSortDir(value: string | undefined): value is SortDir {
  return value === 'asc' || value === 'desc';
}

export const TOP_MATCH_PAGE_SIZE = 25;

export function isTopMatchSort(value: string | undefined): value is TopMatchSort {
  return !!value && (TOP_MATCH_SORTS as readonly string[]).includes(value);
}

/** То же поле, но под именем колонки в базе. */
const STORED_FIELD: Record<TopMatchSort, StoredMatchSort> = {
  np: 'npPoints',
  total: 'totalPoints',
  auto: 'autoPoints',
  tele: 'telePoints',
};

function sortValue(row: ScanAllianceRow, sort: TopMatchSort): number | null {
  switch (sort) {
    case 'np':
      return row.npPoints;
    case 'total':
      return row.totalPoints;
    case 'auto':
      return row.autoPoints;
    case 'tele':
      return row.telePoints;
  }
}

export async function getTopMatches({
  season,
  page = 1,
  sort = 'np',
  region = 'All',
  dir = 'desc',
  codes = null,
}: {
  season: number;
  page?: number;
  sort?: TopMatchSort;
  region?: string;
  dir?: SortDir;
  /** Коды турниров, которыми ограничены рекорды, или null -- без ограничения. */
  codes?: string[] | null;
}): Promise<TopMatchPage> {
  const current = Math.max(1, Math.floor(page));
  const skip = (current - 1) * TOP_MATCH_PAGE_SIZE;

  const pageOf = (rows: TopMatchRow[], total: number): TopMatchPage => ({
    rows,
    total,
    page: current,
    pageSize: TOP_MATCH_PAGE_SIZE,
    pages: Math.max(1, Math.ceil(total / TOP_MATCH_PAGE_SIZE)),
  });

  const toRow = (row: ScanAllianceRow, index: number): TopMatchRow => ({
    place: skip + index + 1,
    alliance: row.alliance,
    teams: row.teams,
    npPoints: row.npPoints,
    totalPoints: row.totalPoints,
    autoPoints: row.autoPoints,
    telePoints: row.telePoints,
    eventCode: row.eventCode,
    eventName: row.eventName,
    place_: row.place,
    date: row.date,
    matchNumber: row.matchNumber,
    series: row.series,
    level: row.level,
  });

  /**
   * Страницу режет база: место в списке -- это позиция строки, и тащить в
   * память все матчи мира ради двадцати пяти строк незачем.
   */
  const stored = await storedMatchPage(
    season,
    region,
    STORED_FIELD[sort],
    dir === 'desc',
    skip,
    TOP_MATCH_PAGE_SIZE,
    codes,
  );
  if (stored) return pageOf(stored.rows.map(toRow), stored.total);

  // Региона в базе ещё нет -- считаем на месте, как и раньше.
  const scan = await scanSeason(season, region);

  // Альянс без нужного числа в таблицу рекордов по этому числу не попадает.
  const wanted = codes ? new Set(codes) : null;
  const ordered = scan.alliances
    .filter((row) => sortValue(row, sort) != null && (!wanted || wanted.has(row.eventCode)))
    .sort((a, b) => {
      const left = sortValue(a, sort) ?? 0;
      const right = sortValue(b, sort) ?? 0;
      if (left !== right) return dir === 'desc' ? right - left : left - right;
      return a.eventCode.localeCompare(b.eventCode) || a.matchNumber - b.matchNumber;
    });

  return pageOf(ordered.slice(skip, skip + TOP_MATCH_PAGE_SIZE).map(toRow), ordered.length);
}
