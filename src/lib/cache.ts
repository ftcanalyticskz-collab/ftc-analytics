/**
 * In-process TTL cache: the only cache the provider data passes through.
 *
 * Next's own data cache used to hold each provider response as well, and that
 * cache can outlive a deployment. So a release could go out and the
 * site would keep assembling pages from answers fetched up to fifteen minutes
 * earlier -- the change was live, but the numbers behind it were not, which
 * read as "the update only works a few minutes later". The provider fetches now
 * say no-store and this cache alone decides how long an answer is reused, which
 * makes every cache deployment-scoped: a release starts cold and is immediately
 * telling the truth.
 *
 * The cost is that each warm instance keeps its own copy instead of sharing
 * one, which is a little more provider traffic and worth it.
 */

import { getHeapStatistics } from 'node:v8';
import { CURRENT_SEASON } from './seasons';

interface Entry<T> {
  value: T;
  expiresAt: number;
  /** До этого времени просроченный ответ ещё годится, пока новый собирается. */
  staleUntil: number;
}

// One store for the whole process: a module-level Map was a copy per route in development and was lost on every recompile,
// so a page that had just opened in 0.1 s took 3-10 s again.
const shared = globalThis as unknown as { ftcCache?: { store: Map<string, Entry<unknown>>; inflight: Map<string, Promise<unknown>> } };
const { store, inflight } = (shared.ftcCache ??= { store: new Map(), inflight: new Map() });

/**
 * Сколько ответов держать.
 *
 * Ключей больше, чем кажется: одна открытая страница команды кладёт `team:`,
 * `evolution:`, `worldRank:`, `metricRanks:`, `highlights:` и ещё несколько --
 * порядка шести записей. Двухсот хватало на сорок команд, шестисот -- на сто,
 * а дальше кэш вытеснял сам себя, и следующий заход на ту же команду снова
 * платил полные двадцать три секунды.
 *
 * Поднимать TTL без этого бессмысленно: запись, которую вытеснили, протухла
 * независимо от того, на час она была положена или на пятнадцать минут.
 *
 * Цена -- память: записи разного размера, от пары килобайт на команду до
 * мегабайта на мировую таблицу, так что предел задаётся переменной, если
 * инстанс окажется тесным.
 */
const MAX_ENTRIES = Number(process.env.CACHE_MAX_ENTRIES) || 2400;

export function cacheGet<T>(key: string): T | undefined {
  const entry = store.get(key) as Entry<T> | undefined;
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    if (entry.staleUntil < Date.now()) store.delete(key);
    return undefined;
  }

  /**
   * Попадание двигает запись в конец очереди.
   *
   * `Map` помнит порядок вставки, и вытеснение ниже снимает первую запись --
   * без этой перестановки первой оказывалась самая давно *положенная*, а не
   * самая давно *нужная*. Разница была не теоретической: страница команды
   * кладёт пять новых ключей, таблица мира -- один, но дорогой, и после сорока
   * открытых команд таблица мира вылетала. Следующий заход на рейтинг снова
   * читал двадцать тысяч строк: список команд замедлялся с 80 мс до 169 мс.
   */
  store.delete(key);
  store.set(key, entry as Entry<unknown>);
  return entry.value;
}

/** Сколько отдавать вчерашнюю таблицу сезона, пока новая собирается: для больших сводок, не для живых матчей. */
export const STALE = 3600;
/** A finished season no longer changes: its tables may wait a week for a visitor and are still rebuilt in the background. */
const staleFor = (key: string) => (Number(/^concept-(?!ranks|info|career)[\w-]+:(\d{4})/.exec(key)?.[1] ?? CURRENT_SEASON) < CURRENT_SEASON ? 7 * 86400 : STALE);

let swept = 0, trimmed = 0;

/** Entries differ in weight a thousand times (a season table, a team), so a count alone let the tables of old seasons fill the server's 240 MB. */
function trimToMemory(): void {
  if (Date.now() - trimmed < 1000) return;
  const { used_heap_size: used, heap_size_limit: limit } = getHeapStatistics();
  if (used < limit * 0.6) return;
  trimmed = Date.now();
  // The least recently used go first: cacheGet moves what it returns to the end.
  let left = Math.ceil(store.size / 4);
  for (const key of store.keys()) { if (left-- <= 0) break; store.delete(key); }
}

export function cacheSet<T>(key: string, value: T, ttlSeconds: number, staleSeconds = 0): void {
  // Answers past their last use left only when the store was full: every event anyone had opened stayed in memory.
  if (Date.now() - swept > 30_000) {
    swept = Date.now();
    for (const [old, entry] of store) if (entry.staleUntil < swept) store.delete(old);
  }
  trimToMemory();
  if (store.size >= MAX_ENTRIES) {
    /**
     * Сначала отдаём просроченное, и только потом трогаем живое: протухшая
     * запись бесполезна по определению, а самая давняя из живых может быть
     * той самой таблицей мира, которую дороже всего собрать заново.
     */
    const now = Date.now();
    let dropped = false;
    for (const [candidate, entry] of store) {
      if (entry.expiresAt < now) {
        store.delete(candidate);
        dropped = true;
        break;
      }
    }

    if (!dropped) {
      const oldest = store.keys().next();
      if (!oldest.done) store.delete(oldest.value);
    }
  }

  // Переложить, а не перезаписать: иначе обновлённая запись осталась бы на
  // своём старом месте в очереди и вылетела бы первой, едва протухнув.
  store.delete(key);
  const expiresAt = Date.now() + ttlSeconds * 1000;
  store.set(key, { value, expiresAt, staleUntil: expiresAt + staleSeconds * 1000 });
}

/** Snapshot for the admin Data Health panel -- this process's own copy only. */
export function cacheStats(): { entries: number; maxEntries: number } {
  return { entries: store.size, maxEntries: MAX_ENTRIES };
}

/** Marks answers as out of date: the next request still gets the old one at once and starts a rebuild. */
export function cacheExpire(keys: RegExp): void {
  for (const [key, entry] of store) if (keys.test(key)) entry.expiresAt = 0;
}

export function cacheInvalidate(prefix: string): number {
  let dropped = 0;
  for (const key of [...store.keys()]) {
    if (key.startsWith(prefix)) {
      store.delete(key);
      dropped += 1;
    }
  }
  return dropped;
}

/**
 * Cache-aside with request coalescing: concurrent misses for the same key share
 * one build instead of each firing its own provider fan-out.
 */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  build: () => Promise<T>,
  /**
   * How long to keep *this* answer, given what it turned out to be.
   *
   * Without it a degraded answer is kept exactly as long as a good one. One
   * refused request to the provider left the home page saying "season figures
   * could not be loaded" for the full fifteen minutes -- the provider was
   * answering again seconds later, and the page went on reporting the failure
   * because the failure was in the cache. A caller that can tell a poor answer
   * from a good one says so here and the poor one is dropped quickly.
   */
  ttlFor?: (value: T) => number,
  /** Столько секунд после срока отдавать прежний ответ сразу и собирать новый в фоне. Живым данным (короткий срок) -- нисколько. */
  staleSeconds = ttlSeconds >= 300 ? staleFor(key) : 0,
): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== undefined) return hit;

  const old = store.get(key) as Entry<T> | undefined;
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return old ? old.value : pending;

  const promise = build()
    .then((value) => {
      const life = ttlFor ? ttlFor(value) : ttlSeconds;
      // Неполный ответ (короткий срок) после срока не отдаём: его и держат недолго, чтобы скорее заменить.
      cacheSet(key, value, life, life < ttlSeconds ? 0 : staleSeconds);
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  if (!old) return promise;
  // Обновление в фоне не удалось -- прежний ответ остаётся до следующей попытки.
  promise.catch(() => {});
  return old.value;
}
