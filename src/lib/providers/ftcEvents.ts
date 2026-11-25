import { config } from '../config';
import { fetchJson } from '../http';

/**
 * Provider A -- FTC Events, the official FIRST competition API.
 *
 * This provider is authoritative for rankings, schedules, results, awards and
 * alliance selection. It needs credentials (request them at
 * https://ftc-events.firstinspires.org/services/API), so every function here
 * resolves to null/[] when `config.ftcEvents.enabled` is false and the sync
 * layer falls back to FTC Scout's mirror of the same official records.
 *
 * Analytics are never read from here, and official records read from here are
 * never overwritten by analytics.
 */

export interface EventsEvent {
  code: string;
  divisionCode: string | null;
  name: string;
  type: string;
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

export interface EventsAward {
  awardId: number;
  teamNumber: number | null;
  name: string;
  series: number;
  person: string | null;
  fullTeamName: string | null;
  schoolName: string | null;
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
    revalidate,
  });
}

export const available = (): boolean => config.ftcEvents.enabled;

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
