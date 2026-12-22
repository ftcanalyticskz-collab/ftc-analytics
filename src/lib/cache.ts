/**
 * In-process TTL cache: the only cache the provider data passes through.
 *
 * Next's own data cache used to hold each provider response as well, and on
 * Vercel that cache outlives a deployment. So a release could go out and the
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

interface Entry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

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
    store.delete(key);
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

export function cacheSet<T>(key: string, value: T, ttlSeconds: number): void {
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
  store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

/** Snapshot for the admin Data Health panel -- this process's own copy only. */
export function cacheStats(): { entries: number; maxEntries: number } {
  return { entries: store.size, maxEntries: MAX_ENTRIES };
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
): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== undefined) return hit;

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const promise = build()
    .then((value) => {
      cacheSet(key, value, ttlFor ? ttlFor(value) : ttlSeconds);
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}
