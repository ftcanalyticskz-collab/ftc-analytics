import { config } from '../config';
import { fetchJson, ProviderError } from '../http';

/**
 * Provider A -- FTC Events, the official FIRST competition API.
 *
 * Единственный источник данных сайта. Рейтинги, расписания, результаты,
 * награды, альянсы, профили команд и список турниров -- всё отсюда.
 *
 * Нужны ключи (запрашиваются на
 * https://ftc-events.firstinspires.org/services/API). Без них каждая функция
 * отвечает null или пустым списком, и страница говорит, что данных нет.
 * Запасного источника нет: сторонние площадки использовать нельзя, и чужую
 * копию официальных записей сайт не показывает.
 *
 * Аналитика (OPR и его части) не читается ниоткуда -- она считается из этих же
 * результатов в `src/lib/opr.ts`.
 */

export interface EventsEvent {
  code: string;
  divisionCode: string | null;
  name: string;
  type: string;
  /** Читаемое название типа: «Qualifier», «League Meet», «FIRST Championship». */
  typeName: string | null;
  regionCode: string | null;
  districtCode: string | null;
  venue: string | null;
  address: string | null;
  city: string | null;
  stateprov: string | null;
  country: string | null;
  timezone: string | null;
  dateStart: string;
  dateEnd: string;
  fieldCount: number | null;
  remote: boolean;
  liveStreamUrl: string | null;
  leagueCode: string | null;
  website: string | null;
}

export interface EventsRanking {
  rank: number;
  teamNumber: number;
  displayTeamNumber: string;
  teamName: string | null;
  sortOrder1: number;
  sortOrder2: number;
  sortOrder3: number;
  sortOrder4: number;
  wins: number;
  losses: number;
  ties: number;
  qualAverage: number;
  dq: number;
  matchesPlayed: number;
  /** A league counts only the best matches of a team. */
  matchesCounted?: number;
}

export interface EventsScheduleTeam {
  teamNumber: number;
  station: 'Red1' | 'Red2' | 'Blue1' | 'Blue2' | string;
  surrogate: boolean;
  dq?: boolean;
  onField?: boolean;
  teamName?: string | null;
}

export interface EventsScheduleMatch {
  description: string;
  field: string | null;
  tournamentLevel: string;
  startTime: string | null;
  series: number;
  matchNumber: number;
  teams: EventsScheduleTeam[];
}

export interface EventsMatchResult {
  description: string;
  tournamentLevel: string;
  series: number;
  matchNumber: number;
  startTime: string | null;
  actualStartTime: string | null;
  postResultTime: string | null;
  scoreRedFinal: number;
  scoreRedFoul: number;
  scoreRedAuto: number;
  scoreBlueFinal: number;
  scoreBlueFoul: number;
  scoreBlueAuto: number;
  teams: EventsScheduleTeam[];
}

export interface EventsTeam {
  teamNumber: number;
  nameFull: string | null;
  nameShort: string | null;
  schoolName: string | null;
  city: string | null;
  stateProv: string | null;
  country: string | null;
  website: string | null;
  rookieYear: number | null;
  /** Официальный код региона команды: `KZ`, `USTX`, `CAON`. */
  homeRegion?: string | null;
}

/**
 * Полная разбивка счёта одного альянса.
 *
 * Поля игры меняются каждый сезон (у BioBuzz это улей, пыльца и парковка), и
 * перечислять их здесь значило бы переписывать тип каждый сентябрь. Поэтому
 * названы только те, что есть всегда, а остальное лежит рядом как есть --
 * именно так, как опубликовал FIRST.
 */
export interface EventsAllianceScore {
  alliance: 'Red' | 'Blue';
  autoPoints: number | null;
  teleopPoints: number | null;
  /** Счёт до штрафных: то, что альянс наиграл сам. */
  preFoulTotal: number | null;
  totalPoints: number | null;
  foulPointsCommitted: number | null;
  majorFouls: number | null;
  minorFouls: number | null;
  [field: string]: unknown;
}

export interface EventsMatchScore {
  matchLevel: string;
  matchSeries: number;
  matchNumber: number;
  /** Missing in the remote events of 2020-22: there one team plays alone. */
  alliances: EventsAllianceScore[];
  teamNumber?: number;
  scores?: Record<string, number>;
}

export interface EventsAward {
  awardId: number;
  teamNumber: number | null;
  name: string;
  series: number;
  person: string | null;
  fullTeamName: string | null;
  schoolName: string | null;
  /** Есть в ответе на запрос наград команды, но не на запрос наград турнира. */
  eventCode?: string | null;
}

export interface EventsAlliance {
  number: number;
  captain: number | null;
  round1: number | null;
  round2: number | null;
  round3: number | null;
  backup: number | null;
  name: string | null;
}

/**
 * Место в альянсе приходит объектом, а не номером.
 *
 * Здесь этот тип был описан как `number | null`, и это было просто неверно:
 * живой `/v2.0/{season}/alliances/{code}` отвечает
 * `{"captain": {"teamNumber": 19163, ...}}`. Ошибка не всплывала, пока
 * альянсы никто не читал. Оба вида разбираются, потому что цена этого --
 * одна строка, а цена ошибки -- сетка плей-офф без номеров альянсов.
 */
function seatTeam(seat: unknown): number | null {
  if (typeof seat === 'number') return seat;
  if (seat && typeof seat === 'object' && 'teamNumber' in seat) {
    const value = (seat as { teamNumber: unknown }).teamNumber;
    return typeof value === 'number' ? value : null;
  }
  return null;
}

function authHeader(): Record<string, string> {
  const raw = `${config.ftcEvents.username}:${config.ftcEvents.token}`;
  return { Authorization: `Basic ${Buffer.from(raw).toString('base64')}` };
}

async function get<T>(path: string, revalidate: number): Promise<T | null> {
  if (!config.ftcEvents.enabled) return null;
  return fetchJson<T>(`${config.ftcEvents.baseUrl}${path}`, {
    headers: authHeader(),
    // Next's cache hands out the expired answer first and refreshes after it: for scores that was yesterday's. Pages keep live answers in cached().
    revalidate: revalidate > config.ttl.live ? revalidate : 0,
  });
}

export const available = (): boolean => config.ftcEvents.enabled;

/**
 * Официальная карточка команды.
 *
 * `/teams` отвечает страницей, а не одной записью, поэтому берётся первая --
 * по номеру команды она всегда одна.
 *
 * Вне диапазона 1-99999 провайдер отвечает не 404, а 400 "malformed
 * parameter" -- с его точки зрения номер даже не дошёл до поиска. Для
 * вызывающего кода разницы нет: такой команды нет, и это такой же "не найдено",
 * как пустой список. Без этой проверки страница падала с ошибкой сервера
 * вместо `notFound()` на любой ссылке с опечаткой в номере.
 */
export async function getTeam(season: number, teamNumber: number): Promise<EventsTeam | null> {
  if (!Number.isInteger(teamNumber) || teamNumber < 1 || teamNumber > 99999) return null;

  try {
    const data = await get<{ teams: EventsTeam[] }>(`/${season}/teams?teamNumber=${teamNumber}`, config.ttl.static);
    return data?.teams?.[0] ?? null;
  } catch (error) {
    if (error instanceof ProviderError && error.status === 400) return null;
    throw error;
  }
}

/** Команды, заявленные на турнир. */
export async function getEventTeams(season: number, code: string): Promise<EventsTeam[]> {
  const data = await get<{ teams: EventsTeam[] }>(`/${season}/teams?eventCode=${code}`, config.ttl.static);
  return data?.teams ?? [];
}

/**
 * Весь список команд сезона.
 *
 * Тридцать одна страница по пятьсот записей -- около пятнадцати тысяч команд
 * с номером, названием, местом и кодом региона. Это и есть реестр, по которому
 * работают поиск, списки по странам и счётчики: искать по нему у себя дешевле
 * и точнее, чем спрашивать FIRST на каждую набранную букву.
 *
 * Страницы берутся по десять за раз: тридцать одновременных запросов к FIRST
 * -- это уже заявка на отказ по частоте, а последовательно это полминуты.
 */
export async function getSeasonTeams(season: number): Promise<EventsTeam[]> {
  const first = await get<SeasonTeamPage>(`/${season}/teams?page=1`, config.ttl.static);
  if (!first) return [];

  const pages = Math.max(1, first.pageTotal ?? 1);
  const rest: EventsTeam[] = [];

  for (let from = 2; from <= pages; from += 10) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(10, pages - from + 1) }, (_, index) =>
        get<SeasonTeamPage>(`/${season}/teams?page=${from + index}`, config.ttl.static),
      ),
    );
    for (const page of batch) if (page?.teams) rest.push(...page.teams);
  }

  return [...first.teams, ...rest];
}

interface SeasonTeamPage {
  teams: EventsTeam[];
  teamCountTotal: number;
  pageTotal: number;
}

/**
 * Сколько команд числится за сезоном у FIRST.
 *
 * Берётся из шапки постраничного списка команд: одна страница из тридцати
 * одной, числа `teamCountTotal` хватает, качать остальные тридцать незачем.
 * Это именно «сколько команд в сезоне по учёту FIRST», а не «сколько уже
 * вышло на поле» -- второе считается у нас по результатам.
 */
export async function getSeasonTeamCount(season: number): Promise<number | null> {
  const data = await get<{ teamCountTotal: number }>(`/${season}/teams?page=1`, config.ttl.static);
  return typeof data?.teamCountTotal === 'number' ? data.teamCountTotal : null;
}

/** Все турниры сезона. */
export async function getSeasonEvents(season: number): Promise<EventsEvent[]> {
  const data = await get<{ events: EventsEvent[] }>(`/${season}/events`, config.ttl.static);
  return data?.events ?? [];
}

export async function getTeamEvents(season: number, teamNumber: number): Promise<EventsEvent[]> {
  const data = await get<{ events: EventsEvent[] }>(`/${season}/events?teamNumber=${teamNumber}`, config.ttl.static);
  return data?.events ?? [];
}

export async function getEvent(season: number, code: string): Promise<EventsEvent | null> {
  const data = await get<{ events: EventsEvent[] }>(`/${season}/events?eventCode=${code}`, config.ttl.static);
  return data?.events?.[0] ?? null;
}

export async function getRankings(season: number, code: string): Promise<EventsRanking[]> {
  const data = await get<{ rankings: EventsRanking[] }>(`/${season}/rankings/${code}`, config.ttl.live);
  return data?.rankings ?? [];
}

/** Standings of a league over all its meets, with the league's own name. */
export async function getLeague(season: number, region: string, code: string): Promise<{ name: string; rankings: EventsRanking[] } | null> {
  const [all, table] = await Promise.all([
    get<{ leagues: { region: string; code: string; name: string }[] }>(`/${season}/leagues`, config.ttl.static),
    get<{ rankings: EventsRanking[] }>(`/${season}/leagues/rankings/${encodeURIComponent(region)}/${encodeURIComponent(code)}`, config.ttl.live),
  ]);
  if (!table?.rankings?.length) return null;
  return { name: all?.leagues.find((l) => l.region === region && l.code === code)?.name ?? code, rankings: table.rankings };
}

/**
 * FTC Events spells the tournament levels out in full -- `Qualification` and
 * `Playoff` -- unlike the sibling FRC Events API, which accepts `qual` and
 * `playoff`. Getting this wrong does not error: the endpoint simply returns
 * nothing, which would look exactly like an event with no schedule published.
 * The short spellings are tried as a fallback in case a season changes it back.
 */
export type TournamentLevel = 'qualification' | 'playoff';

const LEVEL_PARAM: Record<TournamentLevel, string[]> = {
  qualification: ['Qualification', 'qual'],
  playoff: ['Playoff', 'playoff'],
};

async function getByLevel<T>(
  path: (level: string) => string,
  pick: (data: unknown) => T[] | undefined,
  level: TournamentLevel,
): Promise<T[]> {
  for (const spelling of LEVEL_PARAM[level]) {
    const data = await get<unknown>(path(spelling), config.ttl.live);
    const rows = pick(data);
    if (rows && rows.length > 0) return rows;
  }
  return [];
}

export async function getSchedule(season: number, code: string, level: TournamentLevel): Promise<EventsScheduleMatch[]> {
  return getByLevel<EventsScheduleMatch>(
    (spelling) => `/${season}/schedule/${code}?tournamentLevel=${spelling}`,
    (data) => (data as { schedule?: EventsScheduleMatch[] } | null)?.schedule,
    level,
  );
}

export async function getMatchResults(season: number, code: string, level: TournamentLevel): Promise<EventsMatchResult[]> {
  return getByLevel<EventsMatchResult>(
    (spelling) => `/${season}/matches/${code}?tournamentLevel=${spelling}`,
    (data) => (data as { matches?: EventsMatchResult[] } | null)?.matches,
    level,
  );
}

/**
 * Разбивка счёта по матчам турнира.
 *
 * Это то, чего нет в `/matches`: автоном, ручное управление, парковка,
 * штрафные и все очки конкретной игры. Из неё считается OPR по фазам и
 * заполняется подробный разбор матча.
 */
/**
 * Until 2023 FIRST named the parts of a score differently every year. Here they get today's names, so nothing else has to know the season.
 * 2019: `penaltyPoints` are the points received, and the endgame field stays 0, so the endgame is what is left of the total.
 * 2020-21: a penalty was taken off the alliance that committed it, not given to the other one, so its share can be negative.
 */
function todaysNames(season: number, alliances: EventsAllianceScore[]): EventsAllianceScore[] {
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  const sides = alliances.map((a) => {
    const { autonomousPoints, dcPoints, driverControlledPoints, endGamePoints, penaltyPoints, penaltyPointsCommitted: _c, prePenaltyTotal: _p, ...rest } = a;
    const auto = n(a.autoPoints ?? autonomousPoints), drive = n(dcPoints ?? driverControlledPoints), total = n(a.totalPoints);
    const end = season === 2019 ? Math.max(0, total - n(penaltyPoints) - auto - drive) : n(a.endgamePoints ?? endGamePoints);
    return { ...rest, alliance: a.alliance, autoPoints: auto, teleopPoints: drive + end, endgamePoints: end, preFoulTotal: auto + drive + end, totalPoints: total, majorFouls: n(a.majorPenalties), minorFouls: n(a.minorPenalties) };
  });
  return sides.map((side, i) => { const other = sides[1 - i]; return { ...side, foulPointsCommitted: other ? other.totalPoints - other.preFoulTotal : 0 }; });
}

export async function getMatchScores(
  season: number,
  code: string,
  level: TournamentLevel,
): Promise<EventsMatchScore[]> {
  const data = await get<{ matchScores: EventsMatchScore[] }>(
    `/${season}/scores/${code}/${level === 'qualification' ? 'qual' : 'playoff'}`,
    config.ttl.live,
  );
  const list = data?.matchScores ?? [];
  return season > 2023 ? list : list.map((m) => (m.alliances ? { ...m, alliances: todaysNames(season, m.alliances) } : m));
}

export async function getAwards(season: number, code: string): Promise<EventsAward[]> {
  const data = await get<{ awards: EventsAward[] }>(`/${season}/awards/${code}`, config.ttl.live);
  return data?.awards ?? [];
}

/** Every award this team has won this season, across all of its events. */
export async function getTeamAwards(season: number, teamNumber: number): Promise<EventsAward[]> {
  const data = await get<{ awards: EventsAward[] }>(`/${season}/awards/${teamNumber}`, config.ttl.static);
  return data?.awards ?? [];
}

export async function getAlliances(season: number, code: string): Promise<EventsAlliance[]> {
  const data = await get<{ alliances: Record<string, unknown>[] }>(
    `/${season}/alliances/${code}`,
    config.ttl.live,
  );

  return (data?.alliances ?? []).map((row) => ({
    number: typeof row.number === 'number' ? row.number : 0,
    captain: seatTeam(row.captain),
    round1: seatTeam(row.round1),
    round2: seatTeam(row.round2),
    round3: seatTeam(row.round3),
    backup: seatTeam(row.backup),
    name: typeof row.name === 'string' ? row.name : null,
  }));
}

/**
 * Team avatars: not available for FTC.
 *
 * `/{season}/avatars` is an FRC endpoint. With valid FTC credentials the FTC
 * host answers "Request Did Not Match Any Current API Pattern", and the
 * unauthenticated 401 that suggested otherwise was simply the auth gate in
 * front of every path on the host. Checked against a live key, so this is
 * settled rather than assumed -- nothing publishes FTC team imagery, and the
 * avatar route draws its monogram instead of making a request that cannot
 * succeed.
 */
export async function getTeamAvatar(): Promise<null> {
  return null;
}
