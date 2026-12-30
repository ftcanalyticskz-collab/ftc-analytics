import { parseTypes } from './eventTypes';
import { STALE, cached } from './cache';
import { config } from './config';
import { todayAt } from './eventDay';
import * as events from './providers/ftcEvents';

/**
 * Every event of a season.
 *
 * Официальный `/{сезон}/events` отдаёт сезон целиком одним ответом, без
 * страниц и без фильтров, поэтому он берётся один раз, кладётся в кэш, а
 * фильтрация и страницы делаются здесь. Это же и позволяет иметь отдельные
 * фильтры по стране и области: каждый турнир несёт своё место, и списки для
 * выпадашек строятся из самих данных.
 */

export interface SeasonEvent {
  code: string;
  name: string;
  type: string | null;
  start: string | null;
  end: string | null;
  hasMatches: boolean;
  venue: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  timezone: string | null;
  /** Официальный код региона FIRST: `KZ`, `USTX`, `CAON`. */
  region: string | null;
  /** Derived from the dates, not from a provider flag the search omits. */
  activity: 'live' | 'upcoming' | 'completed';
  /** The organisers' broadcast, when they published one. Most never do. */
  stream: string | null;
  /** League the event belongs to, by FIRST's code. */
  league: string | null;
}

export interface EventFilters {
  country?: string;
  state?: string;
  type?: string;
  /** Подстрока в названии, коде или городе турнира. */
  q?: string;
}

export type EventTab = 'live' | 'upcoming' | 'recent' | 'championship' | 'all';

export interface SeasonEventPage {
  rows: SeasonEvent[];
  /** How many events each tab holds under the current filters. */
  counts: Record<EventTab, number>;
  /**
   * Сезон целиком, без окна в тридцать дней.
   *
   * Вкладки «недавние» и «ближайшие» показывают месяц вокруг сегодня, и их
   * числа не складываются в сезон. Для счётчиков над страницей нужны именно
   * сезонные: иначе рядом с «1 694 всего» стоят числа, которые в сумме дают
   * вдвое меньше.
   */
  seasonCounts: { completed: number; future: number };
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  /** True when Live was empty and these are the next events instead. */
  /** Every value present this season, for the filter dropdowns. */
  countries: string[];
  /**
   * Events per country this season. Counted over the whole season rather than
   * only what is still to come: a country whose events have all finished is
   * not an empty country, and showing it without a number made the list look
   * half broken.
   */
  countryCounts: Record<string, number>;
  states: string[];
  types: string[];
}

export const EVENTS_PAGE_SIZE = 25;

/**
 * Every event of a season, cached.
 *
 * Exported because search reads it too: the whole season is already in memory
 * here, so matching a few hundred names against it costs nothing, while asking
 * the provider the same question takes about two seconds.
 */
export async function loadSeasonEvents(season: number): Promise<SeasonEvent[]> {
  /**
   * Отказ провайдера сюда не ловится -- и это главное, что тут есть.
   *
   * Раньше `catch` возвращал пустой список, и сезон, в котором тысяча
   * турниров, выглядел как сезон без единого. Пустота уезжала в кэш на
   * четверть часа, фоновый проход читал её и честно отчитывался «0 событий,
   * 0 команд», а рейтинг команд писал «ещё не опубликовано». Нигде не было
   * видно, что официальный сервер просто не ответил: отказ выглядел как
   * достоверный ответ о пустом сезоне.
   *
   * Поэтому ошибка летит наверх. Те, кому пустой список не страшен -- лента,
   * поиск, постеры -- ловят её у себя, и там это осознанное решение, а не
   * общее правило.
   */
  return cached(`eventList:${season}`, config.ttl.static, async () => {
    const all = await events.getSeasonEvents(season);
    const days = new Map<string | null, string>();
    const dayOf = (zone: string | null) => days.get(zone) ?? days.set(zone, todayAt(zone)).get(zone)!;

    return all
      .map((event): SeasonEvent => {
        const start = event.dateStart ? event.dateStart.slice(0, 10) : null;
        const end = event.dateEnd ? event.dateEnd.slice(0, 10) : start;

        const today = dayOf(event.timezone);
        const activity: SeasonEvent['activity'] =
          start && end && start <= today && end >= today
            ? 'live'
            : start && start > today
              ? 'upcoming'
              : 'completed';

        return {
          code: event.code,
          name: event.name,
          /**
           * Название типа, а не его номер.
           *
           * В официальном списке рядом лежат `type` ("0") и `typeName`
           * ("Non-Advancement"). Раньше сюда попадал номер, и в таблице в
           * графе «Тип турнира» стоял ноль.
           */
          type: event.typeName ?? event.type,
          start,
          end,
          /**
           * Признака «есть матчи» официальный список не несёт. Считаем, что
           * они есть у всего, что уже началось: до начала матчей не бывает,
           * а после начала их отсутствие -- редкий случай отменённого
           * турнира, и он виден по пустой таблице, а не по этому флагу.
           */
          hasMatches: activity !== 'upcoming',
          venue: event.venue,
          city: event.city,
          state: event.stateprov,
          country: event.country,
          timezone: event.timezone,
          region: event.regionCode,
          activity,
          stream: event.liveStreamUrl,
          league: event.leagueCode || null,
        };
      })
      .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  }, undefined, STALE);
}

/**
 * Which events a tab holds.
 *
 * Upcoming and Recent are bounded to a month either side: "every event still
 * to come this season" is a list nobody reads, and the question people have at
 * a competition is what is happening around now.
 */
const WINDOW_DAYS = 30;

function inTab(event: SeasonEvent, tab: EventTab, today: string, horizon: string, floor: string): boolean {
  if (tab === 'all') return true;
  if (tab === 'championship') return /championship/i.test(event.type ?? '');
  if (tab === 'live') return event.activity === 'live';
  if (tab === 'upcoming') return !!event.start && event.start > today && event.start <= horizon;
  return !!event.start && event.start < today && (event.end ?? event.start) >= floor;
}

function shiftDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function getSeasonEventPage(
  season: number,
  { page = 1, filters = {}, tab = 'all' }: { page?: number; filters?: EventFilters; tab?: EventTab } = {},
): Promise<SeasonEventPage> {
  const all = await loadSeasonEvents(season);

  // Option lists come from the unfiltered season, so choosing a country never
  // empties the country list it was chosen from.
  const countries = [...new Set(all.map((event) => event.country).filter((value): value is string => !!value))].sort();

  // Counted on the whole season rather than the current tab: the number is
  // there to help choose a country, so it must not change as tabs change.
  const countryCounts: Record<string, number> = {};
  for (const event of all) {
    if (!event.country) continue;
    countryCounts[event.country] = (countryCounts[event.country] ?? 0) + 1;
  }
  const types = [...new Set(all.map((event) => event.type).filter((value): value is string => !!value))].sort();

  const inCountry = filters.country ? all.filter((event) => event.country === filters.country) : all;
  const states = [
    ...new Set(inCountry.map((event) => event.state).filter((value): value is string => !!value)),
  ].sort();

  /**
   * The type filter holds a list, not one value: "official events" is a group
   * of types, and choosing one at a time could not express it. An empty list
   * means no type filter at all.
   */
  const wantedTypes = parseTypes(filters.type);
  /**
   * Турнир помнят по-разному: по названию, по коду из расписания, по городу.
   * Поиск смотрит во все три, иначе половина попыток кончается пустым
   * списком при том, что турнир в сезоне есть.
   */
  const needle = (filters.q ?? '').trim().toLowerCase();
  const matches = (event: SeasonEvent): boolean =>
    needle.length === 0 ||
    event.name.toLowerCase().includes(needle) ||
    event.code.toLowerCase().includes(needle) ||
    (event.city ?? '').toLowerCase().includes(needle);

  const filtered = inCountry.filter(
    (event) =>
      (!filters.state || event.state === filters.state) &&
      (wantedTypes.length === 0 || (event.type !== null && wantedTypes.includes(event.type))) &&
      matches(event),
  );

  /**
   * Every tab is counted from the same filtered set, so choosing a country
   * scopes all of them. The tabs used to come from a season-wide overview,
   * which meant picking Canada still showed a live event in Michigan.
   */
  const today = new Date().toISOString().slice(0, 10);
  const horizon = shiftDays(WINDOW_DAYS);
  const floor = shiftDays(-WINDOW_DAYS);

  const counts = {
    live: 0,
    upcoming: 0,
    recent: 0,
    championship: 0,
    all: filtered.length,
  } as Record<EventTab, number>;
  const seasonCounts = { completed: 0, future: 0 };

  for (const event of filtered) {
    for (const key of ['live', 'upcoming', 'recent', 'championship'] as const) {
      if (inTab(event, key, today, horizon, floor)) counts[key] += 1;
    }

    if (event.activity === 'completed') seasonCounts.completed += 1;
    else if (event.activity === 'upcoming') seasonCounts.future += 1;
  }

  /**
   * A tab shows its own tab and nothing else.
   *
   * An empty Live tab used to quietly serve the upcoming rows instead, which
   * put events dated next Saturday under a heading that says today. The dead
   * end it was avoiding is handled where it belongs -- the page lands on the
   * first tab that has something in it, so you only reach an empty Live tab by
   * asking for it, and then an empty answer is the honest one.
   */
  const rows = filtered
    .filter((event) => inTab(event, tab, today, horizon, floor))
    // Upcoming and Live read forward from today -- what's happening now comes
    // first, then what's next; "newest first" belongs to results, where the
    // most recent finish is what's asked about. Live sorted newest-first used
    // to put a currently-running event dated a day earlier at the bottom of
    // the list, under events days further out.
    .sort((a, b) =>
      tab === 'upcoming' || tab === 'live'
        ? (a.start ?? '').localeCompare(b.start ?? '')
        : (b.start ?? '').localeCompare(a.start ?? ''),
    );

  const current = Math.max(1, Math.floor(page));
  const pages = Math.max(1, Math.ceil(rows.length / EVENTS_PAGE_SIZE));
  const from = (Math.min(current, pages) - 1) * EVENTS_PAGE_SIZE;

  return {
    rows: rows.slice(from, from + EVENTS_PAGE_SIZE),
    counts,
    seasonCounts,
    total: rows.length,
    page: Math.min(current, pages),
    pageSize: EVENTS_PAGE_SIZE,
    pages,
    countries,
    countryCounts,
    states,
    types,
  };
}

/**
 * Типы турниров, которые в сезоне действительно есть -- для фильтра рекордов.
 *
 * Тот же список, что у страницы турниров, и из того же кэша: сезон читается
 * один раз за TTL, сколько бы страниц его ни спросило.
 */
export async function seasonEventTypes(season: number): Promise<string[]> {
  const all = await loadSeasonEvents(season);
  return [...new Set(all.map((event) => event.type).filter((value): value is string => !!value))].sort();
}

/**
 * Коды турниров выбранных типов, или null -- значит фильтра нет.
 *
 * Рекорды лежат по командам и матчам, а тип турнира -- только в списке
 * турниров: своего поля для него в этих таблицах нет. Поэтому фильтр
 * превращается в список кодов, и рекорды режутся по нему.
 */
export async function eventCodesOfTypes(season: number, types: string[]): Promise<string[] | null> {
  if (types.length === 0) return null;
  const all = await loadSeasonEvents(season);
  const wanted = new Set(types);
  return all.filter((event) => event.type !== null && wanted.has(event.type)).map((event) => event.code);
}
