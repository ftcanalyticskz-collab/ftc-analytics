import { cached } from './cache';
import { config, currentSeason } from './config';
import * as scout from './providers/ftcScout';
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
  stale: boolean;
}

function allianceOf(value: string | undefined | null): AllianceColor {
  return value?.toLowerCase() === 'blue' ? 'blue' : 'red';
}

function toRecord(
  key: string,
  label: string,
  entry: { alliance: 'Red' | 'Blue'; match: scout.ScoutRecordMatch } | null,
  pick: (side: Record<string, number>) => number | null,
  scope: LandingRecord['scope'] = 'earned',
): LandingRecord | null {
  if (!entry?.match) return null;
  const alliance = allianceOf(entry.alliance);
  const side = (alliance === 'red' ? entry.match.scores?.red : entry.match.scores?.blue) as
    | Record<string, number>
    | null
    | undefined;
  if (!side) return null;

  const value = pick(side);
  if (value === null || value === undefined) return null;

  const other = (alliance === 'red' ? entry.match.scores?.blue : entry.match.scores?.red) as
    | Record<string, number>
    | null
    | undefined;

  const total = typeof side.totalPoints === 'number' ? side.totalPoints : null;
  const noPen = typeof side.totalPointsNp === 'number' ? side.totalPointsNp : null;
  const auto = typeof side.autoPoints === 'number' ? side.autoPoints : null;
  const teleop = typeof side.dcPoints === 'number' ? side.dcPoints : null;

  return {
    key,
    label,
    scope,
    value,
    matchTotal: total,
    auto,
    teleop,
    pointsNoPenalty: noPen,
    penaltyPoints: total !== null && noPen !== null ? total - noPen : null,
    alliance,
    teams: entry.match.teams
      .filter((team) => allianceOf(team.alliance) === alliance)
      .map((team) => ({
        number: team.teamNumber,
        name: team.team?.name ?? null,
        country: team.team?.location?.country ?? null,
      })),
    opponents: entry.match.teams
      .filter((team) => allianceOf(team.alliance) !== alliance)
      .map((team) => ({
        number: team.teamNumber,
        name: team.team?.name ?? null,
        country: team.team?.location?.country ?? null,
      })),
    opponentTotal: typeof other?.totalPoints === 'number' ? other.totalPoints : null,
    eventName: entry.match.event?.name ?? null,
    eventCode: entry.match.eventCode,
    eventPlace: [entry.match.event?.location?.city, entry.match.event?.location?.country].filter(Boolean).join(', ') || null,
    date: entry.match.event?.start ?? null,
    matchNumber: entry.match.matchNum,
    series: entry.match.series ?? 0,
    level: entry.match.tournamentLevel,
  };
}

/** A world record query returns a match, not an alliance -- the winner is the higher side. */
function fromWorldRecord(
  key: string,
  label: string,
  match: scout.ScoutRecordMatch | null,
  byScoreboard: boolean,
): LandingRecord | null {
  if (!match) return null;
  const red = byScoreboard ? match.scores?.red?.totalPoints : match.scores?.red?.totalPointsNp;
  const blue = byScoreboard ? match.scores?.blue?.totalPoints : match.scores?.blue?.totalPointsNp;
  const alliance: 'Red' | 'Blue' = (red ?? 0) >= (blue ?? 0) ? 'Red' : 'Blue';
  return toRecord(
    key,
    label,
    { alliance, match },
    (side) => (byScoreboard ? side.totalPoints ?? null : side.totalPointsNp ?? null),
    byScoreboard ? 'scoreboard' : 'earned',
  );
}

function classify(event: scout.ScoutOverviewEvent, now: Date): LandingEvent['state'] {
  if (event.ongoing) return 'live';
  if (event.finished) return 'completed';

  /**
   * The season-wide list carries no `ongoing` flag, so the dates have to
   * answer it: an event is running when today falls inside its window. Without
   * this a one-day event happening right now was filed as "upcoming", which is
   * how the live panel stayed empty on competition days.
   */
  const day = now.toISOString().slice(0, 10);
  if (event.start && event.start <= day && (event.end ?? event.start) >= day) return 'live';

  if (event.start && event.start > day) return 'upcoming';
  if (event.started) return 'live';
  return event.start && event.start < day ? 'completed' : 'upcoming';
}

function toEvent(event: scout.ScoutOverviewEvent, now: Date): LandingEvent {
  return {
    season: event.season,
    code: event.code,
    name: event.name,
    place: [event.location?.city, event.location?.country].filter(Boolean).join(', ') || null,
    start: event.start,
    end: event.end,
    state: classify(event, now),
    stream: event.liveStreamURL ?? event.webcasts?.[0] ?? null,
    country: event.location?.country ?? null,
  };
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

export async function getLandingOverview(season = currentSeason()): Promise<LandingOverview> {
  return cached(
    `landing:${season}`,
    config.ttl.live,
    async () => {
    const now = new Date();
    const [overview, allEvents] = await Promise.all([
      scout.getSeasonOverview(season, now),
      scout.getSeasonEvents(season),
    ]);

    const events = allEvents.map((event) => toEvent(event, now));
    // The API orders events by code; chronology is what the page needs.
    const byDateDesc = [...events].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
    const byDateAsc = [...events].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

    // Events reported for today, which is the only true "live" signal available.
    const today = (overview?.events ?? []).map((event) => toEvent(event, now));
    /**
     * Все, что идет сейчас, -- а не первые шесть.
     *
     * Колонка держала потолок в шесть строк, оставшийся с тех пор, когда она
     * росла вниз и ломала страницу. В день этапа турниров по миру идет
     * заметно больше -- 21 ноября их было 73, -- и свой турнир мог не попасть
     * в список просто потому, что провайдер отдал его седьмым. Потолка больше нет:
     * число в заголовке должно совпадать со списком, а колонка прокручивается.
     */
    const liveEvents = [...today.filter((event) => event.state === 'live'), ...events.filter((event) => event.state === 'live')]
      .filter((event, index, list) => list.findIndex((other) => other.code === event.code) === index)
      .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.code.localeCompare(b.code));

    const completed = byDateDesc.filter((event) => event.state === 'completed');
    const endKey = overview?.endgameKey ?? 'dcPoints';

    const records = [
      fromWorldRecord('scoreboard', 'Highest match score (with penalties)', overview?.worldRecordWithPenalties ?? null, true),
      fromWorldRecord('np', 'Highest match score (no penalties)', overview?.worldRecord ?? null, false),
      toRecord('auto', 'Highest autonomous score', overview?.topAuto ?? null, (side) => side.autoPoints ?? null),
      toRecord('tele', 'Highest TeleOp score', overview?.topTeleOp ?? null, (side) => side.dcPoints ?? null),
      toRecord('endgame', 'Highest endgame score', overview?.topEndgame ?? null, (side) => side[endKey] ?? null),
    ].filter((entry): entry is LandingRecord => entry !== null);

    const featured = (overview?.topScores ?? [])
      .map((entry) =>
        toRecord('featured', 'Top score', entry, (side: Record<string, number>) =>
          side.totalPointsNp ?? side.totalPoints ?? null,
        ),
      )
      .filter((entry): entry is LandingRecord => entry !== null)
      .slice(0, 30);

    return {
      season,
      activeTeams: overview?.activeTeams ?? null,
      matchesPlayed: overview?.matchesPlayed ?? null,
      eventsTotal: events.length || null,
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
      topOpr: overview?.topOpr
        ? {
            teamNumber: overview.topOpr.teamNumber,
            teamName: overview.topOpr.teamName,
            eventCode: overview.topOpr.eventCode,
          }
        : null,
      endgameKey: endKey,
      stale: !overview,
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
