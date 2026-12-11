import { cached } from './cache';
import { seasonHighlights, type StoredMatchSort } from './seasonStore';
import { config, currentSeason } from './config';
import * as events from './providers/ftcEvents';
import type { AllianceColor } from './types';

/**
 * The landing page's data layer.
 *
 * The page shows the state of the season before anyone searches for a team, so
 * everything here is team-agnostic: season totals, the events running now, and
 * the scoring records. It is one GraphQL round trip plus an event list, cached
 * for the live window, and every field degrades to null rather than failing the
 * page.
 */

export interface LandingRecord {
  /** Stable identifier, used by the record picker and never shown. */
  key: string;
  label: string;
  /**
   * Which figure this record is about: the scoreboard total (opponent
   * penalties included) or the points the alliance earned itself. Set where
   * the record is built -- deriving it from the label meant matching English
   * words in text that is also translated and displayed.
   */
  scope: 'scoreboard' | 'earned';
  /** The headline figure for this record. */
  value: number;
  /** The match total, for context under a phase record. */
  matchTotal: number | null;
  /**
   * Разбивка по периодам: автоном и то, что набрано под управлением.
   *
   * Приходила в ответе провайдера с самого начала и отбрасывалась здесь.
   * Нужна карточкам для соцсетей: «288» без «Au 56 / Te 232» -- число, по
   * которому не видно, чем матч был выигран, а это и есть содержание строки.
   * Сумма этих двух равна счёту без штрафов.
   */
  auto: number | null;
  teleop: number | null;
  pointsNoPenalty: number | null;
  penaltyPoints: number | null;
  alliance: AllianceColor;
  /** Number and name together: a number alone is not how anyone recognises a team. */
  teams: { number: number; name: string | null; country: string | null }[];
  /** The other side of the same match, so the record reads as a result. */
  opponents: { number: number; name: string | null; country: string | null }[];
  opponentTotal: number | null;
  eventName: string | null;
  eventCode: string;
  eventPlace: string | null;
  date: string | null;
  matchNumber: number;
  /** The bracket position; every elimination match reports number 1. */
  series: number;
  level: string | null;
}

export interface LandingEvent {
  season: number;
  code: string;
  name: string;
  place: string | null;
  start: string | null;
  end: string | null;
  state: 'live' | 'upcoming' | 'completed';
  /** The broadcast, when the organisers published one. */
  stream: string | null;
  country: string | null;
}

export interface LandingOverview {
  season: number;
  activeTeams: number | null;
  matchesPlayed: number | null;
  eventsTotal: number | null;
  eventsCompleted: number | null;
  liveEvents: LandingEvent[];
  upcomingEvents: LandingEvent[];
  recentEvents: LandingEvent[];
  latestCompleted: LandingEvent | null;
  records: LandingRecord[];
  featured: LandingRecord[];
  topOpr: { teamNumber: number; teamName: string | null; eventCode: string } | null;
  /** Which driver-controlled column this season's endgame record came from. */
  endgameKey: string;
  /**
   * Правда, если рекорды посчитаны по всему миру.
   *
   * Пока фоновый проход не заполнил базу, они считаются по одному региону
   * (`RECORDS_REGION`). Раньше это знал только `seasonHighlights`, а наружу
   * шла одна цифра без оговорки -- и рекорд Казахстана читался как мировой.
   * Теперь страница может сказать, что именно она показывает.
   */
  worldwide: boolean;
  stale: boolean;
}

/**
 * Две недели вокруг сегодняшнего дня -- и не меньше десяти строк.
 *
 * На главной «недавние» и «ближайшие» -- это про сейчас, а не про сезон
 * целиком: турнир, который был месяц назад, в сводке дня не нужен.
 *
 * Но затишье между этапами -- обычное дело, и колонка в две строки выглядит
 * как поломка. Поэтому, если в окно попало меньше десяти турниров, список
 * добирается ближайшими по времени: это по-прежнему самое свежее, просто
 * окно шире.
 *
 * Список приходит уже отсортированным в нужную сторону, порядок не меняется.
 */
function nearInTime(
  events: LandingEvent[],
  now: Date,
  edge: 'start' | 'end',
): LandingEvent[] {
  const FORTNIGHT = 14 * 24 * 60 * 60 * 1000;
  const MIN_ROWS = 10;

  const inside = events.filter((event) => {
    const iso = edge === 'end' ? event.end ?? event.start : event.start;
    if (!iso) return false;
    return Math.abs(new Date(`${iso}T00:00:00Z`).getTime() - now.getTime()) <= FORTNIGHT;
  });

  /**
   * Пятьдесят строк -- потолок: колонка прокручивается, и обрывать её раньше
   * значит терять турниры того же дня. На двадцати из списка выпадала Астана,
   * потому что на 21 ноября по миру приходится больше двадцати турниров, а
   * порядок внутри дня задаёт провайдер.
   */
  return (inside.length >= MIN_ROWS ? inside : events.slice(0, MIN_ROWS)).slice(0, 50);
}

function classify(start: string | null, end: string | null, now: Date): LandingEvent['state'] {
  /**
   * Официальный список турниров не несёт признаков «идёт» и «закончился»,
   * поэтому отвечают даты: турнир идёт, когда сегодня попадает в его окно.
   * Без этого однодневный турнир, который идёт прямо сейчас, попадал в
   * «ближайшие», и панель живых турниров в день этапа оставалась пустой.
   */
  const day = now.toISOString().slice(0, 10);
  if (start && start <= day && (end ?? start) >= day) return 'live';
  if (start && start > day) return 'upcoming';
  return start && start < day ? 'completed' : 'upcoming';
}

function toEvent(season: number, event: events.EventsEvent, now: Date): LandingEvent {
  const start = event.dateStart ? event.dateStart.slice(0, 10) : null;
  const end = event.dateEnd ? event.dateEnd.slice(0, 10) : start;

  return {
    season,
    code: event.code,
    name: event.name,
    place: [event.city, event.country].filter(Boolean).join(', ') || null,
    start,
    end,
    state: classify(start, end, now),
    stream: event.liveStreamUrl ?? null,
    country: event.country ?? null,
  };
}

/**
 * Регион, по которому считаются рекорды главной. Тот же, что по умолчанию
 * стоит в рейтинге и на странице рекордов.
 */
const RECORDS_REGION = 'KZ';

export async function getLandingOverview(season = currentSeason()): Promise<LandingOverview> {
  return cached(
    `landing:${season}`,
    config.ttl.live,
    async () => {
    const now = new Date();
    const allEvents = await events.getSeasonEvents(season);

    const list = allEvents.map((event) => toEvent(season, event, now));
    // Официальный список отсортирован по коду; странице нужна хронология.
    const byDateDesc = [...list].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
    const byDateAsc = [...list].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

    /**
     * Все, что идет сейчас, -- а не первые шесть.
     *
     * В день этапа турниров по миру заметно больше шести, и свой турнир мог
     * не попасть в список просто потому, что он оказался седьмым. Потолка
     * больше нет: число в заголовке должно совпадать со списком.
     */
    const liveEvents = list
      .filter((event) => event.state === 'live')
      .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.code.localeCompare(b.code));

    const completed = byDateDesc.filter((event) => event.state === 'completed');

    /**
     * Рекорды сезона -- наш расчёт по официальным результатам, не чужая сводка.
     *
     * Сводки сезона у FIRST нет, поэтому она считается проходом по турнирам:
     * в фоне по всему миру и в базу (`seasonStore`), а пока база не заполнена
     * -- на месте по одному региону. Какой это случай, видно по `worldwide`.
     */
    const highlights = await seasonHighlights(season, RECORDS_REGION);

    const recordOf = (
      key: string,
      label: string,
      scope: 'scoreboard' | 'earned',
      field: StoredMatchSort,
    ): LandingRecord | null => {
      const row = highlights.best[field];
      if (!row) return null;
      const value = row[field];
      if (value == null) return null;

      return {
        key,
        label,
        scope,
        value,
        matchTotal: row.totalPoints,
        auto: row.autoPoints,
        teleop: row.telePoints,
        pointsNoPenalty: row.npPoints,
        /**
         * Считаем из тех же двух чисел, что карточка и показывает.
         *
         * В базе лежат строки, записанные старым проходом, где в этой
         * колонке были фолы самого альянса. Пересчитывать весь сезон ради
         * одной подписи незачем: табло и заработанное уже в строке, а их
         * разница и есть полученное за чужие фолы.
         */
        penaltyPoints:
          row.totalPoints === null || row.npPoints === null ? null : row.totalPoints - row.npPoints,
        alliance: row.alliance,
        teams: row.teams,
        opponents: row.opponents,
        opponentTotal: row.opponentTotal,
        eventName: row.eventName,
        eventCode: row.eventCode,
        eventPlace: row.place,
        date: row.date,
        matchNumber: row.matchNumber,
        series: row.series,
        level: row.level,
      };
    };

    const records = [
      recordOf('np', 'Лучший счёт матча (без штрафов)', 'earned', 'npPoints'),
      recordOf('scoreboard', 'Лучший счёт матча (со штрафами)', 'scoreboard', 'totalPoints'),
      recordOf('auto', 'Лучшая автономка', 'earned', 'autoPoints'),
      recordOf('tele', 'Лучший телеоп', 'earned', 'telePoints'),
      recordOf('endgame', 'Лучший эндгейм', 'earned', 'endgamePoints'),
    ].filter((record): record is LandingRecord => record !== null);

    const featured: LandingRecord[] = records.slice(0, 1);
    const topOpr = highlights.topOpr;

    return {
      season,
      activeTeams: null,
      matchesPlayed: null,
      eventsTotal: list.length || null,
      eventsCompleted: completed.length || null,
      liveEvents,
      upcomingEvents: nearInTime(
        byDateAsc.filter((event) => event.state === 'upcoming'),
        now,
        'start',
      ),
      recentEvents: nearInTime(completed, now, 'end'),
      latestCompleted: completed[0] ?? null,
      records,
      featured,
      topOpr,
      endgameKey: 'dcPoints',
      worldwide: highlights.worldwide,
      stale: list.length === 0,
    };
    },
    /**
     * A degraded overview is kept for fifteen seconds, not the full period.
     * The provider refusing once should cost the home page one reload, not
     * the rest of the window.
     */
    (result) => (result.stale ? 15 : config.ttl.live),
  );
}

/** Seasons a visitor can switch between: every year the providers hold data for. */
export function selectableSeasons(now = new Date()): number[] {
  const latest = currentSeason(now);
  const seasons: number[] = [];
  // FTC Scout's traditional-event data starts at 2019.
  for (let year = latest; year >= 2019; year -= 1) seasons.push(year);
  return seasons;
}
