import { cached } from './cache';
import { config } from './config';
import { storedTeamRows } from './seasonStore';
import { getEliteTeams } from './eliteTeams';
import { getWorldsQuotas, type WorldsQuota } from './worldsQuota';

/**
 * Рейтинг стран.
 *
 * Таблица команд отвечает «кто лучший», и у страны с одной сильной командой
 * она выглядит так же, как у страны с сотней крепких. Здесь спрашивается
 * другое: сколько в стране команд, какую долю мира они составляют, сколько
 * из них в верхнем проценте и насколько глубоко поле под лидером.
 *
 * Считается из того же сезонного хранилища, что и рейтинг команд, поэтому
 * числа здесь и там не расходятся. Лишних запросов нет: один проход по
 * сезону, уже прогретый страницей рейтинга.
 */

/** Доля мирового поля, которая считается верхом. */
const ELITE_SHARE = 0.01;

export interface CountryRow {
  /** Название страны так, как его пишет FIRST. */
  country: string;
  /** Команд страны с результатом за сезон. */
  ranked: number;
  /** Доля мирового поля, 0-1. */
  share: number;
  /** Сколько из них входит в верхний процент мира по npOPR. */
  elite: number;
  /** Сколько играло на чемпионате мира -- в этом сезоне или в прошлом. */
  worlds: number;
  /** Сколько играло на национальном чемпионате своей страны -- так же, за два сезона. */
  nationals: number;
  /**
   * На скольких турнирах сезона вообще выходили команды этой страны.
   *
   * Не «турниров в стране»: строка знает страну команды, а не место
   * проведения, и выдавать одно за другое нельзя. Зато это прямо отвечает на
   * вопрос, есть ли у страны сезон или одна поездка: тридцать команд на
   * одном турнире и тридцать на девяти -- разные страны.
   */
  events: number;
  /** Лучшая команда страны. */
  best: { teamNumber: number; name: string | null; npOpr: number } | null;
  /**
   * Медианный npOPR страны.
   *
   * Средний поддаётся одной сильной команде, медиана -- нет: она говорит,
   * какова обычная команда этой страны, а не какова её лучшая.
   */
  medianOpr: number | null;
  /** Квота страны на следующий чемпионат мира в Хьюстоне, с официального отчёта FIRST. */
  worldsQuota: WorldsQuota | null;
}

export interface CountryRanking {
  rows: CountryRow[];
  /** Команд с результатом по миру -- знаменатель доли. */
  rankedWorld: number;
  /** Порог верхнего процента: npOPR, выше которого команда считается элитой. */
  eliteCutoff: number | null;
}

export type CountrySort = 'ranked' | 'share' | 'elite' | 'worlds' | 'nationals' | 'events' | 'best' | 'median' | 'quota';

const SORTS: CountrySort[] = ['ranked', 'share', 'elite', 'worlds', 'nationals', 'events', 'best', 'median', 'quota'];

export function isCountrySort(value: string | undefined): value is CountrySort {
  return SORTS.includes(value as CountrySort);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

export async function getCountryRanking(season: number): Promise<CountryRanking> {
  // Пусто -- короткий TTL: фоновый проход может ещё не дойти ни до одного
  // турнира сезона, и без этого "Not published yet" держалось бы все
  // пятнадцать минут статичного кэша вместо нескольких секунд.
  return cached(`countryRank:${season}`, config.ttl.static, async () => {
    const [rows, eliteNow, elitePrev, worldsQuotas] = await Promise.all([
      storedTeamRows(season, 'All'),
      getEliteTeams(season),
      getEliteTeams(season - 1),
      getWorldsQuotas(season).catch(() => new Map<string, WorldsQuota>()),
    ]);

    if (!rows || rows.length === 0) return { rows: [], rankedWorld: 0, eliteCutoff: null };

    /**
     * Команда стоит по лучшему своему турниру -- ровно как в рейтинге команд.
     * Страна берётся оттуда же, из лучшей строки: команда, переехавшая между
     * турнирами, числится там, где показала свой результат.
     */
    /** Коды турниров, на которых выходила хоть одна команда страны. */
    const eventsOf = new Map<string, Set<string>>();

    const best = new Map<number, { npOpr: number; country: string; name: string | null }>();
    for (const row of rows) {
      if (row.country && row.eventCode) {
        let seen = eventsOf.get(row.country);
        if (!seen) eventsOf.set(row.country, (seen = new Set()));
        seen.add(row.eventCode);
      }
      if (typeof row.npOpr !== 'number' || !row.country) continue;
      const prev = best.get(row.teamNumber);
      if (!prev || row.npOpr > prev.npOpr) {
        best.set(row.teamNumber, { npOpr: row.npOpr, country: row.country, name: row.name ?? null });
      }
    }

    const rankedWorld = best.size;
    if (rankedWorld === 0) return { rows: [], rankedWorld: 0, eliteCutoff: null };

    // Порог верха считается по миру, а не внутри страны: иначе «элита» у
    // каждой страны значила бы своё, и колонки нельзя было бы сравнивать.
    const sortedWorld = [...best.values()].map((entry) => entry.npOpr).sort((a, b) => b - a);
    const cutIndex = Math.max(0, Math.ceil(rankedWorld * ELITE_SHARE) - 1);
    const eliteCutoff = sortedWorld[cutIndex] ?? null;

    const byCountry = new Map<string, { oprs: number[]; elite: number; best: CountryRow['best'] }>();

    for (const [teamNumber, entry] of best) {
      let bucket = byCountry.get(entry.country);
      if (!bucket) {
        bucket = { oprs: [], elite: 0, best: null };
        byCountry.set(entry.country, bucket);
      }

      bucket.oprs.push(entry.npOpr);
      if (eliteCutoff !== null && entry.npOpr >= eliteCutoff) bucket.elite += 1;
      if (!bucket.best || entry.npOpr > bucket.best.npOpr) {
        bucket.best = { teamNumber, name: entry.name, npOpr: entry.npOpr };
      }
    }

    /**
     * Сколько команд страны доехало -- факт про состав турнира, а не про
     * то, играют ли они и в этом сезоне. Команда, прошедшая в прошлом
     * сезоне и ещё не сыгравшая в этом, всё равно там была: раньше это
     * число совпадало со строками выше и получалось в разы меньше
     * настоящего -- для Казахстана 35 вместо примерно 80 на национальном
     * чемпионате, потому что считало только тех, кто уже отметился в
     * текущем сезоне.
     */
    const countOf = (country: string, by: Map<string, Set<number>>, other: Map<string, Set<number>>): number => {
      const merged = new Set(by.get(country));
      for (const team of other.get(country) ?? []) merged.add(team);
      return merged.size;
    };

    const list: CountryRow[] = [...byCountry.entries()].map(([country, bucket]) => ({
      country,
      ranked: bucket.oprs.length,
      share: bucket.oprs.length / rankedWorld,
      elite: bucket.elite,
      worlds: countOf(country, eliteNow.worldsByCountry, elitePrev.worldsByCountry),
      nationals: countOf(country, eliteNow.nationalsByCountry, elitePrev.nationalsByCountry),
      events: eventsOf.get(country)?.size ?? 0,
      best: bucket.best,
      medianOpr: median(bucket.oprs),
      worldsQuota: worldsQuotas.get(country) ?? null,
    }));

    return { rows: list, rankedWorld, eliteCutoff };
  }, (value) => (value.rows.length === 0 ? config.ttl.live : config.ttl.static));
}

/** Сортировка страниц: по выбранной колонке, равные -- по числу команд. */
export function sortCountries(rows: CountryRow[], sort: CountrySort, desc: boolean): CountryRow[] {
  const key = (row: CountryRow): number => {
    switch (sort) {
      case 'share':
        return row.share;
      case 'elite':
        return row.elite;
      case 'worlds':
        return row.worlds;
      case 'nationals':
        return row.nationals;
      case 'events':
        return row.events;
      case 'best':
        return row.best?.npOpr ?? -1;
      case 'median':
        return row.medianOpr ?? -1;
      case 'quota':
        return row.worldsQuota?.houston ?? -1;
      default:
        return row.ranked;
    }
  };

  return [...rows].sort((a, b) => {
    const diff = key(b) - key(a);
    const ordered = desc ? diff : -diff;
    return ordered || b.ranked - a.ranked || a.country.localeCompare(b.country);
  });
}
