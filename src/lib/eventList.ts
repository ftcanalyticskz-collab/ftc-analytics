import { parseTypes } from './eventTypes';
import { cached } from './cache';
import { config } from './config';

/**
 * Every event of a season.
 *
 * The provider has no paged event query -- only a capped search -- so the
 * season is fetched once, cached, and filtered and paged here. That is also
 * what makes independent Country and State filters possible: the region enum
 * mixes countries and US states into one list, while each event carries its
 * own location, so the filter options are built from the data itself.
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
  /** Derived from the dates, not from a provider flag the search omits. */
  activity: 'live' | 'upcoming' | 'completed';
  /** The organisers' broadcast, when they published one. Most never do. */
  stream: string | null;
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

const QUERY = `
  query SeasonEvents($season: Int!) {
    eventsSearch(season: $season, limit: 4000) {
      code
      name
      type
      start
      end
      hasMatches
      liveStreamURL
      webcasts
      location { venue city state country }
    }
  }
`;

interface RawEvent {
  code: string;
  name: string;
  type: string | null;
  start: string | null;
  end: string | null;
  hasMatches: boolean;
  liveStreamURL: string | null;
  webcasts: string[] | null;
  location?: { venue: string | null; city: string | null; state: string | null; country: string | null } | null;
}

/**
 * Every event of a season, cached.
 *
 * Exported because search reads it too: the whole season is already in memory
 * here, so matching a few hundred names against it costs nothing, while asking
 * the provider the same question takes about two seconds.
 */
export async function loadSeasonEvents(season: number): Promise<SeasonEvent[]> {
  return cached(`eventList:${season}`, config.ttl.static, async () => {
    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { season } }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return [];

      const json = (await response.json()) as { data?: { eventsSearch?: RawEvent[] | null } };
      const today = new Date().toISOString().slice(0, 10);

      return (json.data?.eventsSearch ?? [])
        .map((event) => {
          const start = event.start;
          const end = event.end ?? event.start;
          const activity: SeasonEvent['activity'] =
            start && end && start <= today && end >= today
              ? 'live'
              : start && start > today
                ? 'upcoming'
                : 'completed';

          return {
            code: event.code,
            name: event.name,
            type: event.type,
            start,
            end: event.end,
            hasMatches: event.hasMatches,
            venue: event.location?.venue ?? null,
            city: event.location?.city ?? null,
            state: event.location?.state ?? null,
            country: event.location?.country ?? null,
            activity,
            stream: event.liveStreamURL ?? event.webcasts?.[0] ?? null,
          };
        })
        .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
    } catch {
      return [];
    }
  });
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
  for (const event of filtered) {
    for (const key of ['live', 'upcoming', 'recent', 'championship'] as const) {
      if (inTab(event, key, today, horizon, floor)) counts[key] += 1;
    }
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
    // Upcoming reads forward from today; everything else newest first.
    .sort((a, b) =>
      tab === 'upcoming'
        ? (a.start ?? '').localeCompare(b.start ?? '')
        : (b.start ?? '').localeCompare(a.start ?? ''),
    );

  const current = Math.max(1, Math.floor(page));
  const pages = Math.max(1, Math.ceil(rows.length / EVENTS_PAGE_SIZE));
  const from = (Math.min(current, pages) - 1) * EVENTS_PAGE_SIZE;

  return {
    rows: rows.slice(from, from + EVENTS_PAGE_SIZE),
    counts,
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
