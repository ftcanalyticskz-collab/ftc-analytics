import { cached } from './cache';
import { config } from './config';
import { oprFromMatches } from './eventAnalytics';
import { loadSeasonEvents, type SeasonEvent } from './eventList';
import * as events from './providers/ftcEvents';
import { COUNTRY_SENTINEL } from './regions';
import { loadMatches, loadRankings, newSyncStats } from './sync';
import type { MatchRecord } from './types';

/**
 * Свой проход по сезону: рейтинг команд и рекорды из одних только официальных
 * данных FIRST.
 *
 * Готовой сезонной сводки FIRST не публикует -- ни места в мире, ни лучших
 * матчей. Публикует он другое: список турниров сезона, а по каждому турниру
 * рейтинг, расписание, результаты и разбивку счёта. Этого достаточно, чтобы
 * посчитать сезон самим: турнир за турниром, OPR по квалификации, а дальше
 * сложить.
 *
 * Проход идёт по региону, а не по всему миру. В сезоне больше шестисот уже
 * начавшихся турниров, это несколько тысяч запросов -- столько один ответ
 * страницы не ждёт. Поэтому `All` здесь честно пуст: мировую таблицу можно
 * только посчитать заранее в фоне и сложить в базу, и выдумывать её вместо
 * этого нельзя.
 */

/** Одна команда на одном турнире -- строка рейтинга. */
export interface ScanTeamRow {
  teamNumber: number;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  eventCode: string;
  eventName: string;
  eventStart: string | null;
  eventEnd: string | null;
  npOpr: number | null;
  autoOpr: number | null;
  /** Всё ручное управление, финал матча включительно. */
  dcOpr: number | null;
  /** Со штрафами соперника: ими команда не управляет, но в счёт они идут. */
  totalOpr: number | null;
  /** Сколько набирал соперник, когда команда была на поле. Меньше -- лучше. */
  dpr: number | null;
  /** `totalOpr - dpr`: вклад в разрыв по счёту, а не в сам счёт. */
  ccwm: number | null;
  /**
   * Сезонный рейтинг по матчам. Проход по турниру его не считает: он зависит
   * от всего сезона сразу и приезжает из базы -- см. `refreshEpa`.
   */
  epa: number | null;
  /** Ручное управление без финала матча. */
  teleOpr: number | null;
  endgameOpr: number | null;
  npAvg: number | null;
  /** Лучший матч квалификации без штрафных. */
  npMax: number | null;
  /** Разброс счёта по матчам квалификации: чем меньше, тем ровнее команда. */
  npDev: number | null;
  rank: number | null;
  wins: number;
  losses: number;
  ties: number;
}

/** Один альянс одного матча -- строка рекордов. */
export interface ScanAllianceRow {
  alliance: 'red' | 'blue';
  teams: { number: number; name: string | null; country: string | null }[];
  npPoints: number | null;
  totalPoints: number | null;
  autoPoints: number | null;
  telePoints: number | null;
  endgamePoints: number | null;
  penaltyPoints: number | null;
  /** Другая сторона того же матча -- чтобы рекорд читался как результат. */
  opponents: { number: number; name: string | null; country: string | null }[];
  opponentTotal: number | null;
  eventCode: string;
  eventName: string;
  place: string | null;
  date: string | null;
  matchNumber: number;
  series: number;
  level: string;
  /** Код региона турнира у FIRST -- нужен там, где матчи группируют по регионам. */
  region?: string | null;
}

export interface SeasonScan {
  teams: ScanTeamRow[];
  alliances: ScanAllianceRow[];
  /** Сколько турниров удалось пройти. */
  events: number;
}

const EMPTY: SeasonScan = { teams: [], alliances: [], events: 0 };

/**
 * Предел на всякий случай: самый крупный регион сезона -- около восьмидесяти
 * турниров, так что сюда упираться не должно. Если упёрлось -- берутся
 * последние по дате, и об этом говорит `events`.
 */
const MAX_EVENTS = 160;

/** Сколько турниров считать одновременно. Каждый -- семь запросов к FIRST. */
const CONCURRENCY = 5;

async function pool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;

  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      for (;;) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        out[index] = await run(items[index]);
      }
    }),
  );

  return out;
}

/** Что команда набирала без штрафных -- по её же матчам квалификации. */
interface NpSummary {
  avg: number;
  /** Лучший матч: по нему строится сюжет про рекорды. */
  max: number;
  /** Среднеквадратичный разброс: по нему -- сюжет про стабильность. */
  dev: number;
}

function npSummaries(matches: MatchRecord[]): Map<number, NpSummary> {
  const scores = new Map<number, number[]>();

  for (const match of matches) {
    if (!match.played || match.level !== 'qualification') continue;

    for (const team of match.participants) {
      if (team.noShow || team.surrogate) continue;
      const side = team.alliance === 'red' ? match.red : match.blue;
      const score = side.totalNoPenalty ?? side.total;
      if (score == null) continue;
      const list = scores.get(team.teamNumber) ?? [];
      list.push(score);
      scores.set(team.teamNumber, list);
    }
  }

  return new Map(
    [...scores].map(([team, list]) => {
      const avg = list.reduce((sum, value) => sum + value, 0) / list.length;
      const variance = list.reduce((sum, value) => sum + (value - avg) ** 2, 0) / list.length;
      return [team, { avg, max: Math.max(...list), dev: Math.sqrt(variance) }];
    }),
  );
}

/** Что один турнир даёт сезону: строки рейтинга и строки рекордов. */
export interface EventScan {
  teams: ScanTeamRow[];
  alliances: ScanAllianceRow[];
}

/**
 * Посчитать один турнир.
 *
 * Отдельно от прохода по сезону, потому что считают его двое: живой проход по
 * региону (ниже) и фоновый проход по всему миру (`seasonStore`). Запросов на
 * турнир семь, и они одни и те же.
 */
async function soloFigures(season: number, code: string) {
  const list = (await Promise.all([events.getMatchScores(season, code, 'qualification').catch(() => []), events.getMatchScores(season, code, 'playoff').catch(() => [])])).flat();
  const by = new Map<number, { a: number; d: number; e: number; p: number }[]>();
  for (const { teamNumber, scores: s } of list) {
    if (!teamNumber || !s) continue;
    const row = { a: s.autoPoints ?? 0, d: s.dcPoints ?? 0, e: s.endgamePoints ?? 0, p: s.penaltyPoints ?? 0 };
    // FIRST lists matches a team never played as zeros.
    if (row.a + row.d + row.e + row.p) by.set(teamNumber, [...(by.get(teamNumber) ?? []), row]);
  }
  const opr = new Map(), avg = new Map();
  for (const [team, rows] of by) {
    const mean = (f: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + f(r), 0) / rows.length;
    const np = mean((r) => r.a + r.d + r.e);
    opr.set(team, { npOpr: np, autoOpr: mean((r) => r.a), teleOpr: mean((r) => r.d), endgameOpr: mean((r) => r.e), opr: mean((r) => Math.max(0, r.a + r.d + r.e - r.p)), dpr: null, ccwm: null });
    avg.set(team, { avg: np, max: Math.max(...rows.map((r) => r.a + r.d + r.e)), dev: Math.sqrt(mean((r) => (r.a + r.d + r.e - np) ** 2)) });
  }
  return { opr: opr as ReturnType<typeof oprFromMatches>, avg: avg as ReturnType<typeof npSummaries> };
}

export async function scanEvent(season: number, event: SeasonEvent): Promise<EventScan> {
  const stats = newSyncStats();
  const [rankings, matches, roster] = await Promise.all([
    loadRankings(stats, season, event.code).catch(() => []),
    loadMatches(stats, season, event.code).catch(() => []),
    events.getEventTeams(season, event.code).catch(() => []),
  ]);

  // 2020-21 was played remotely, one robot at a time: there the average of a team's own matches stands in for OPR.
  // Practice events are left out: teams typed test scores into them (13,015 points in one match of USNYEXS1).
  const alone = season === 2020 && !matches.length && !/scrimmage|practice/i.test(event.name) ? await soloFigures(season, event.code) : null;
  const opr = alone?.opr ?? oprFromMatches(matches);
  const avg = alone?.avg ?? npSummaries(matches);
  const identity = new Map(roster.map((team) => [team.teamNumber, team]));
  const byRanking = new Map(rankings.map((row) => [row.teamNumber, row]));

  /**
   * Каждая команда, у которой есть матчи, -- не только те, кого FIRST успел
   * включить в `/rankings`.
   *
   * Эндпойнт с рейтингом турнира и эндпойнт с матчами -- разные вызовы, и
   * расходятся они не только в тестах: у команды, вписанной в сетку поздно
   * или без одного квалификационного матча, OPR уже посчитан по сыгранным
   * играм, а в `/rankings` её ещё нет. Раньше это значило, что команда пропадала
   * из турнира целиком -- Peppers (19044) на Zilele Roboticii #5 отыграли и не
   * попали ни в одну нашу таблицу, хотя OPR для них же посчитан на строке выше.
   */
  const teamNumbers = new Set([...byRanking.keys(), ...opr.keys()]);

  const teams: ScanTeamRow[] = [...teamNumbers].map((teamNumber) => {
    const row = byRanking.get(teamNumber);
    const who = identity.get(teamNumber);
    const o = opr.get(teamNumber);

    return {
      teamNumber,
      name: who?.nameShort || row?.teamName || `Team ${teamNumber}`,
      city: who?.city ?? event.city,
      state: who?.stateProv ?? event.state,
      country: who?.country ?? event.country,
      eventCode: event.code,
      eventName: event.name,
      eventStart: event.start,
      eventEnd: event.end,
      npOpr: o?.npOpr ?? null,
      autoOpr: o?.autoOpr ?? null,
      dcOpr: o ? o.teleOpr + o.endgameOpr : null,
      totalOpr: o?.opr ?? null,
      dpr: o?.dpr ?? null,
      ccwm: o?.ccwm ?? null,
      epa: null,
      teleOpr: o?.teleOpr ?? null,
      endgameOpr: o?.endgameOpr ?? null,
      npAvg: avg.get(teamNumber)?.avg ?? null,
      npMax: avg.get(teamNumber)?.max ?? null,
      npDev: avg.get(teamNumber)?.dev ?? null,
      // Без официального рейтинга турнира место не выдумывается -- прочерк,
      // а не единица: в мировом рейтинге она всё равно встанет по OPR.
      rank: row?.rank ?? null,
      wins: row?.record.wins ?? 0,
      losses: row?.record.losses ?? 0,
      ties: row?.record.ties ?? 0,
    };
  });

  const alliances: ScanAllianceRow[] = [];

  for (const match of matches) {
    if (!match.played) continue;

    const lineup = (alliance: 'red' | 'blue') =>
      match.participants
        .filter((team) => team.alliance === alliance && !team.noShow)
        .map((team) => {
          const who = identity.get(team.teamNumber);
          return {
            number: team.teamNumber,
            name: who?.nameShort ?? team.teamName,
            country: who?.country ?? null,
          };
        });

    for (const alliance of ['red', 'blue'] as const) {
      const side = alliance === 'red' ? match.red : match.blue;
      const other = alliance === 'red' ? match.blue : match.red;
      if (side.total == null) continue;

      alliances.push({
        alliance,
        teams: lineup(alliance),
        npPoints: side.totalNoPenalty ?? null,
        totalPoints: side.total,
        autoPoints: side.auto ?? null,
        // Ручное управление и финал матча вместе -- так же, как в dcOpr.
        telePoints: side.teleop != null || side.endgame != null ? (side.teleop ?? 0) + (side.endgame ?? 0) : null,
        endgamePoints: side.endgame ?? null,
        penaltyPoints: side.penalty ?? null,
        opponents: lineup(alliance === 'red' ? 'blue' : 'red'),
        opponentTotal: other.total,
        eventCode: event.code,
        eventName: event.name,
        region: event.region,
        place: [event.city, event.country].filter(Boolean).join(', ') || null,
        date: event.start,
        matchNumber: match.matchNumber,
        series: match.series ?? 0,
        level: match.level,
      });
    }
  }

  return { teams, alliances };
}

export async function scanSeason(season: number, region: string): Promise<SeasonScan> {
  // Мировая таблица проходом не считается -- см. комментарий у файла.
  if (!region || region === 'All') return EMPTY;

  return cached(`seasonScan:${season}:${region}`, config.ttl.static, async () => {
    const all = await loadSeasonEvents(season);
    // Whole-country picks (`UnitedStates`, `Canada`) are not a provider region
    // code -- no event carries one literally, same reasoning as
    // `regionWhere` in seasonStore.ts.
    const country = COUNTRY_SENTINEL[region];
    const list = all
      .filter((event) => (country ? event.country === country : event.region === region) && event.activity !== 'upcoming')
      .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
      .slice(0, MAX_EVENTS);

    if (list.length === 0) return EMPTY;

    const perEvent = await pool(list, CONCURRENCY, (event) => scanEvent(season, event));

    return {
      teams: perEvent.flatMap((entry) => entry.teams),
      alliances: perEvent.flatMap((entry) => entry.alliances),
      events: list.length,
    };
  // Пустой проход не держим четверть часа: турнир мог просто ещё не
  // опубликовать результаты, а через минуту уже опубликовал.
  }, (value) => (value.teams.length > 0 ? config.ttl.static : 60));
}

/**
 * Регионы сезона -- из официальных кодов турниров.
 *
 * `regionCode` у FIRST ровно тот же, что и в прежнем списке регионов
 * (`KZ`, `USTX`, `CAON`), так что фильтр и его подписи остались как были.
 */
export async function scanRegions(season: number): Promise<string[]> {
  return cached(`seasonRegions:${season}`, config.ttl.static, async () => {
    const all = await loadSeasonEvents(season);
    const codes = new Set<string>();
    for (const event of all) if (event.region) codes.add(event.region);
    return ['All', ...[...codes].sort()];
  });
}
