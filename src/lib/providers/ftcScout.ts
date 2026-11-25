import { config, BUILD_TAG } from '../config';
import { fetchJson } from '../http';
import type { StatBlob } from '../season';

/**
 * The GraphQL endpoint with this deployment's id attached.
 *
 * The data cache keys on the whole request, so the parameter is what makes a
 * release start cold. The server ignores it -- the query is in the body.
 */
function scoutEndpoint(): string {
  return `${config.ftcScout.graphqlUrl}?b=${encodeURIComponent(BUILD_TAG)}`;
}


/**
 * Provider B -- FTC Scout (https://ftcscout.org).
 *
 * Owns analytics: OPR, per-phase OPR, world ranks, historical performance.
 * It also mirrors official schedules and results, which the discovery layer
 * uses when FTC Events credentials are absent -- flagged as a mirror so the
 * UI can still show where a number came from.
 */

export interface ScoutTeam {
  number: number;
  name: string;
  schoolName: string | null;
  sponsors: string[] | null;
  country: string | null;
  state: string | null;
  city: string | null;
  rookieYear: number | null;
  website: string | null;
}

export interface ScoutQuickStats {
  season: number;
  number: number;
  tot: { value: number; rank: number };
  auto: { value: number; rank: number };
  dc: { value: number; rank: number };
  eg: { value: number; rank: number };
  count: number;
}

export interface ScoutTeamEventStats {
  rank: number;
  rp: number;
  tb1: number;
  tb2: number;
  wins: number;
  losses: number;
  ties: number;
  dqs: number;
  qualMatchesPlayed: number;
  tot: StatBlob;
  avg: StatBlob;
  opr: StatBlob;
  min: StatBlob;
  max: StatBlob;
  dev: StatBlob;
}

export interface ScoutTeamEvent {
  season: number;
  eventCode: string;
  teamNumber: number;
  isRemote: boolean;
  stats: ScoutTeamEventStats | null;
}

export interface ScoutEvent {
  season: number;
  code: string;
  divisionCode: string | null;
  name: string;
  remote: boolean;
  hybrid: boolean;
  fieldCount: number | null;
  published: boolean;
  type: string | null;
  regionCode: string | null;
  venue: string | null;
  address: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  timezone: string | null;
  liveStreamURL: string | null;
  start: string | null;
  end: string | null;
  started: boolean;
  ongoing: boolean;
  finished: boolean;
}

export interface ScoutMatchTeam {
  alliance: 'Red' | 'Blue';
  station: 'One' | 'Two' | string;
  teamNumber: number;
  allianceRole: string | null;
  surrogate: boolean;
  noShow: boolean;
  dq: boolean;
  onField: boolean;
}

export interface ScoutMatch {
  eventSeason: number;
  eventCode: string;
  id: number;
  hasBeenPlayed: boolean;
  scheduledStartTime: string | null;
  actualStartTime: string | null;
  postResultTime: string | null;
  tournamentLevel: 'Quals' | 'DoubleElim' | 'Finals' | 'Semis' | string;
  series: number;
  description: string | null;
  field: string | null;
  scores: { red: StatBlob; blue: StatBlob } | null;
  teams: ScoutMatchTeam[];
}

const LIVE = config.ttl.live;
const STATIC = config.ttl.static;

function url(path: string): string {
  return `${config.ftcScout.restUrl}${path}`;
}

export async function getTeam(teamNumber: number): Promise<ScoutTeam | null> {
  return fetchJson<ScoutTeam>(url(`/teams/${teamNumber}`), { revalidate: STATIC });
}

export async function getQuickStats(teamNumber: number, season: number): Promise<ScoutQuickStats | null> {
  return fetchJson<ScoutQuickStats>(url(`/teams/${teamNumber}/quick-stats?season=${season}`), {
    revalidate: STATIC,
  });
}

export async function getTeamEvents(teamNumber: number, season: number): Promise<ScoutTeamEvent[]> {
  const data = await fetchJson<ScoutTeamEvent[]>(url(`/teams/${teamNumber}/events/${season}`), {
    revalidate: LIVE,
  });
  return data ?? [];
}

export async function getEvent(season: number, code: string): Promise<ScoutEvent | null> {
  return fetchJson<ScoutEvent>(url(`/events/${season}/${code}`), { revalidate: LIVE });
}

export async function getEventTeams(season: number, code: string): Promise<ScoutTeamEvent[]> {
  const data = await fetchJson<ScoutTeamEvent[]>(url(`/events/${season}/${code}/teams`), {
    revalidate: LIVE,
  });
  return data ?? [];
}

export async function getEventMatches(season: number, code: string): Promise<ScoutMatch[]> {
  const data = await fetchJson<ScoutMatch[]>(url(`/events/${season}/${code}/matches`), {
    revalidate: LIVE,
  });
  return data ?? [];
}

/** Who a team is, as far as a match table needs to say. */
export interface TeamIdentity {
  name: string | null;
  country: string | null;
}

/**
 * Team identities for a whole event in one GraphQL round trip. The REST
 * event-teams endpoint carries stats but not names, and 35 separate REST calls
 * for 35 names is wasteful.
 *
 * The country comes along because a match table shows a flag next to every
 * team, and asking for it per team afterwards would undo the point of batching.
 */
export async function getEventTeamIdentities(season: number, code: string): Promise<Map<number, TeamIdentity>> {
  const query = `query EventTeamIdentities($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      teams { teamNumber team { name location { country } } }
    }
  }`;

  const identities = new Map<number, TeamIdentity>();

  try {
    const result = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { season, code } }),
      // Names change rarely; a long window keeps this off the critical path.
      // Shared across instances for the TTL, and only within this release:
      // `scoutEndpoint()` carries the deployment id, so a deploy misses.
      next: { revalidate: config.ttl.live },
    } as RequestInit);

    if (!result.ok) return identities;
    const json = (await result.json()) as {
      data?: {
        eventByCode?: {
          teams?: {
            teamNumber: number;
            team?: { name?: string; location?: { country?: string | null } | null } | null;
          }[];
        } | null;
      };
    };

    for (const row of json.data?.eventByCode?.teams ?? []) {
      identities.set(row.teamNumber, {
        name: row.team?.name ?? null,
        country: row.team?.location?.country ?? null,
      });
    }
  } catch {
    // Identities are cosmetic; a failure here must not fail the dashboard.
  }

  return identities;
}

/** Season-by-season analytics for the career view. */
export async function getTeamSeasons(teamNumber: number, seasons: number[]): Promise<Map<number, ScoutQuickStats>> {
  const results = await Promise.allSettled(seasons.map((season) => getQuickStats(teamNumber, season)));
  const map = new Map<number, ScoutQuickStats>();
  results.forEach((result, index) => {
    if (result.status === 'fulfilled' && result.value) map.set(seasons[index], result.value);
  });
  return map;
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/**
 * FTC Scout models match scores as a GraphQL union with one type per game year
 * and no shared interface, so a query has to name the concrete type. The naming
 * has followed `MatchScores<year>` since 2022; the two COVID seasons split into
 * Trad/Remote variants.
 */
export function scoreTypeFor(season: number): string {
  if (season === 2020 || season === 2021) return `MatchScores${season}Trad`;
  if (season === 2019) return 'MatchScores2019';
  return `MatchScores${season}`;
}

export interface ScoutRecordMatch {
  season: number;
  eventCode: string;
  matchNum: number;
  /**
   * The bracket position. Every elimination match reports `matchNum: 1`, so
   * this is the only thing that tells two of them apart.
   */
  series: number;
  tournamentLevel: string | null;
  event: { name: string; start: string | null; location: { city: string | null; country: string | null } | null } | null;
  scores: {
    red?: { totalPoints: number; totalPointsNp: number } | null;
    blue?: { totalPoints: number; totalPointsNp: number } | null;
  } | null;
  teams: {
    teamNumber: number;
    alliance: 'Red' | 'Blue';
    team?: { name?: string; location?: { country?: string | null } | null } | null;
  }[];
}

export interface ScoutRecords {
  world: ScoutRecordMatch | null;
  worldWithPenalties: ScoutRecordMatch | null;
  regional: { alliance: 'Red' | 'Blue'; match: ScoutRecordMatch }[];
  regionalWithPenalties: { alliance: 'Red' | 'Blue'; match: ScoutRecordMatch } | null;
}

/**
 * World and regional scoring records for a season.
 *
 * `region` is one of FTC Scout's 129 RegionOption values (`KZ`, `USTX`, ...);
 * an unknown value makes the whole query fail validation, so callers pass a
 * code they read from an event rather than one they construct.
 */
export async function getRecords(season: number, region: string | null): Promise<ScoutRecords | null> {
  const scoreType = scoreTypeFor(season);
  const useRegion = Boolean(region);

  const query = `
    fragment RecordMatch on Match {
      season
      eventCode
      matchNum
      series
      tournamentLevel
      event { name start location { city country } }
      scores {
        ... on ${scoreType} {
          red { totalPoints totalPointsNp }
          blue { totalPoints totalPointsNp }
        }
      }
      teams { teamNumber alliance team { name location { country } } }
    }

    query Records($season: Int!${useRegion ? ', $region: RegionOption!' : ''}) {
      world: tradWorldRecord(season: $season) { ...RecordMatch }
      worldWithPenalties: tradWorldRecordWithPenalties(season: $season) { ...RecordMatch }
      ${
        useRegion
          ? `regional: matchRecords(season: $season, region: $region, sortBy: "totalPointsNp", sortDir: Desc, skip: 0, take: 5) {
               data { data { alliance match { ...RecordMatch } } }
             }
             regionalWithPenalties: matchRecords(season: $season, region: $region, sortBy: "totalPoints", sortDir: Desc, skip: 0, take: 1) {
               data { data { alliance match { ...RecordMatch } } }
             }`
          : ''
      }
    }
  `;

  try {
    const response = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: useRegion ? { season, region } : { season } }),
      // Shared across instances for the TTL, and only within this release:
      // `scoutEndpoint()` carries the deployment id, so a deploy misses.
      next: { revalidate: config.ttl.live },
    } as RequestInit);

    if (!response.ok) return null;

    /**
     * `matchRecords` wraps every row twice: the outer object carries the
     * ranking fields and an inner `data` holds the alliance and the match.
     */
    type RecordRows = { data: { data: { alliance: 'Red' | 'Blue'; match: ScoutRecordMatch } }[] } | null;

    const json = (await response.json()) as {
      data?: {
        world?: ScoutRecordMatch | null;
        worldWithPenalties?: ScoutRecordMatch | null;
        regional?: RecordRows;
        regionalWithPenalties?: RecordRows;
      };
      errors?: { message?: string }[];
    };

    if (!json.data) return null;

    const unwrap = (rows: RecordRows) =>
      (rows?.data ?? [])
        .map((row) => row.data)
        .filter((entry): entry is { alliance: 'Red' | 'Blue'; match: ScoutRecordMatch } => Boolean(entry?.match));

    return {
      world: json.data.world ?? null,
      worldWithPenalties: json.data.worldWithPenalties ?? null,
      regional: unwrap(json.data.regional ?? null),
      regionalWithPenalties: unwrap(json.data.regionalWithPenalties ?? null)[0] ?? null,
    };
  } catch {
    // Records are context, never the main view -- a failure here must not
    // interrupt the dashboard.
    return null;
  }
}

// ---------------------------------------------------------------------------
// Season overview (the landing page)
// ---------------------------------------------------------------------------

/**
 * The driver-controlled key that holds the endgame for a given game year.
 * `sortBy` needs an exact column, so this cannot be pattern-matched the way the
 * score normalizer does it. An unknown season falls back to the whole
 * driver-controlled period, which is still a real figure rather than a guess.
 */
/**
 * The endgame field as the team-event stat groups name it.
 *
 * Not the same as the match-score key: 2023 scores it as `dcParkPoints` and
 * counts it as `dcBackstagePoints`, 2024 scores `dcAscentPoints` and counts
 * `dcParkPoints`. Asking with the match key simply fails validation, which is
 * how this is known.
 */
function endgameStatKey(season: number): string {
  const byYear: Record<number, string> = {
    2026: 'dcParkPoints',
    2025: 'dcBasePoints',
    2024: 'dcParkPoints',
    2023: 'dcBackstagePoints',
  };
  return byYear[season] ?? 'dcPoints';
}

/** The 2020 and 2021 seasons split their stats into traditional and remote. */
function statsMaxFragment(season: number, endKey: string): string {
  if (season === 2020 || season === 2021) {
    return `... on TeamEventStats${season}Trad { max { autoPoints dcPoints ${endKey} } }
            ... on TeamEventStats${season}Remote { max { autoPoints dcPoints } }`;
  }
  return `... on TeamEventStats${season} { max { autoPoints dcPoints ${endKey} } }`;
}

/**
 * The endgame field as a match score names it, per season.
 *
 * Every name here was checked against the season's own score type rather than
 * guessed from the game. Two were wrong and had been since they were written:
 * 2023 asked for `dcParkPoints` and 2024 for `dcAscentPoints`, neither of which
 * exists. GraphQL rejects the whole document over one bad field, so those two
 * seasons were not merely missing an endgame record -- the entire overview
 * query failed and the records page said "no scoring records published" for a
 * season with a full set of them.
 */
function endgameSortKey(season: number): string {
  const byYear: Record<number, string> = {
    2026: 'dcParkPoints',
    2025: 'dcBasePoints',
    2024: 'dcParkPoints',
    2023: 'egNavPoints',
    2021: 'egParkPoints',
    2019: 'egParkPoints',
  };
  return byYear[season] ?? 'dcPoints';
}

export interface ScoutOverviewEvent {
  season: number;
  code: string;
  name: string;
  start: string | null;
  end: string | null;
  started: boolean;
  ongoing: boolean;
  finished: boolean;
  /** The organisers' broadcast link, where one was published. */
  liveStreamURL: string | null;
  webcasts: string[] | null;
  location: { city: string | null; country: string | null } | null;
}

/**
 * A team's best single match at one event, per scoring period.
 *
 * This is where the auto, driver-controlled and endgame records come from, and
 * it carries the team and the event but not the match itself -- the provider
 * does not return one here. The match is looked up afterwards when a page wants
 * to show the result around the figure.
 */
export interface ScoutTepMax {
  teamNumber: number;
  eventCode: string;
  team?: { name?: string | null; location?: { country?: string | null } | null } | null;
  event?: { name?: string | null; start?: string | null; location?: { city?: string | null; country?: string | null } | null } | null;
  stats?: { max?: Record<string, number | null> | null } | null;
}

/**
 * Turn "team 19053 scored 161 in auto at this event" into the match it happened
 * in.
 *
 * One request per record, and only for the three records that need it. The
 * alliance is identified by the figure itself rather than by assuming the team
 * was on a particular side: a match is a record because of the number, so the
 * number is what the match is found by.
 */
async function resolveTepMatch(
  season: number,
  tep: ScoutTepMax | null,
  statField: string,
  scoreField: string,
): Promise<ScoutAllianceRecord | null> {
  const value = tep?.stats?.max?.[statField];
  if (!tep || value === null || value === undefined) return null;

  const endKey = endgameSortKey(season);
  const query = `query RecordMatch($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      matches {
        season eventCode matchNum series tournamentLevel
        event { name start location { city country } }
        scores {
          ... on ${scoreTypeFor(season)} {
            red { totalPoints totalPointsNp autoPoints dcPoints ${endKey} }
            blue { totalPoints totalPointsNp autoPoints dcPoints ${endKey} }
          }
        }
        teams { teamNumber alliance team { name location { country } } }
      }
    }
  }`;

  try {
    const response = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { season, code: tep.eventCode } }),
      // Shared across instances for the TTL, and only within this release:
      // `scoutEndpoint()` carries the deployment id, so a deploy misses.
      next: { revalidate: config.ttl.live },
    } as RequestInit);

    if (!response.ok) return null;

    const json = (await response.json()) as {
      data?: { eventByCode?: { matches?: ScoutAllianceRecord['match'][] } | null };
    };

    for (const match of json.data?.eventByCode?.matches ?? []) {
      const scores = match?.scores as { red?: Record<string, number>; blue?: Record<string, number> } | null;
      if (!scores) continue;

      for (const side of ['Red', 'Blue'] as const) {
        const board = side === 'Red' ? scores.red : scores.blue;
        if (!board || board[scoreField] !== value) continue;

        const onThisSide = (match.teams ?? []).some(
          (entry) => entry.teamNumber === tep.teamNumber && entry.alliance === side,
        );
        if (onThisSide) return { alliance: side, match };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export interface ScoutAllianceRecord {
  alliance: 'Red' | 'Blue';
  match: ScoutRecordMatch & {
    scores?: {
      red?: Record<string, number> | null;
      blue?: Record<string, number> | null;
    } | null;
  };
}

export interface ScoutTepRecord {
  teamNumber: number;
  eventCode: string;
  teamName: string | null;
  opr: number | null;
}

export interface ScoutSeasonOverview {
  season: number;
  activeTeams: number | null;
  matchesPlayed: number | null;
  events: ScoutOverviewEvent[];
  worldRecord: ScoutRecordMatch | null;
  worldRecordWithPenalties: ScoutRecordMatch | null;
  topAuto: ScoutAllianceRecord | null;
  topTeleOp: ScoutAllianceRecord | null;
  topEndgame: ScoutAllianceRecord | null;
  topScores: ScoutAllianceRecord[];
  topOpr: ScoutTepRecord | null;
  endgameKey: string;
}

/**
 * Everything the landing page shows, in one round trip: season totals, the
 * events running today, the scoring records and the strongest single
 * performance of the season.
 */
/**
 * The season overview, with one retry.
 *
 * The first outbound request from a cold serverless instance fails often
 * enough to matter: the home page would come up saying "season figures could
 * not be loaded" on the first visit after a deploy, while the very same query
 * answered in under 200ms from a warm one. One refusal should cost a retry,
 * not the page.
 *
 * Only one, and only after a short pause. If the provider is actually down,
 * retrying harder makes it worse and the page already degrades honestly.
 */
export async function getSeasonOverview(
  season: number,
  today = new Date(),
): Promise<ScoutSeasonOverview | null> {
  const first = await fetchSeasonOverview(season, today);
  if (first) return first;

  await new Promise((resolve) => setTimeout(resolve, 250));
  const second = await fetchSeasonOverview(season, today);
  if (!second) console.warn(`[scout] overview ${season}: failed twice`);
  return second;
}

async function fetchSeasonOverview(season: number, today: Date): Promise<ScoutSeasonOverview | null> {
  const scoreType = scoreTypeFor(season);
  const endKey = endgameSortKey(season);
  const statEnd = endgameStatKey(season);

  /**
   * Why the auto, driver-controlled and endgame records come from tepRecords.
   *
   * matchRecords accepts a sortBy argument and ignores it. Every key, a made-up
   * one included, returns the same order and raises no error, so those three
   * records were never records: each was whatever the single highest-total
   * match happened to score in that period. That is how "highest autonomous
   * score" came to read 63 for 2025 with a 162 sitting in the row below it.
   *
   * tepRecords does sort, and its max group is exactly this figure: the best a
   * team managed in one match at one event. Checked against all eight seasons;
   * for 2025 it returns 161 where the old query returned 63.
   */

  const query = `
    fragment OverviewMatch on Match {
      season
      eventCode
      matchNum
      series
      tournamentLevel
      event { name start location { city country } }
      scores {
        ... on ${scoreType} {
          red { totalPoints totalPointsNp autoPoints dcPoints ${endKey} }
          blue { totalPoints totalPointsNp autoPoints dcPoints ${endKey} }
        }
      }
      teams { teamNumber alliance team { name location { country } } }
    }

    fragment Rows on MatchRecords {
      data { data { alliance match { ...OverviewMatch } } }
    }

    fragment TepMax on TepRecords {
      data {
        data {
          teamNumber
          eventCode
          team { name location { country } }
          event { name start location { city country } }
          stats { ${statsMaxFragment(season, statEnd)} }
        }
      }
    }

    query Overview($season: Int!, $date: DateTime!) {
      activeTeams: activeTeamsCount(season: $season)
      matchesPlayed: matchesPlayedCount(season: $season)
      events: eventsOnDate(date: $date) {
        season code name start end started ongoing finished
        liveStreamURL webcasts
        location { city country }
      }
      worldRecord: tradWorldRecord(season: $season) { ...OverviewMatch }
      worldRecordWithPenalties: tradWorldRecordWithPenalties(season: $season) { ...OverviewMatch }
      topScores: matchRecords(season: $season, sortBy: "totalPointsNp", sortDir: Desc, skip: 0, take: 30) { ...Rows }
      # Best single-match auto, driver-controlled and endgame of the season.
      # Asked of tepRecords because matchRecords ignores sortBy -- see above.
      topAutoTep: tepRecords(season: $season, sortBy: "autoPointsMax", sortDir: Desc, skip: 0, take: 1) { ...TepMax }
      topTeleOpTep: tepRecords(season: $season, sortBy: "dcPointsMax", sortDir: Desc, skip: 0, take: 1) { ...TepMax }
      topEndgameTep: tepRecords(season: $season, sortBy: "${statEnd}Max", sortDir: Desc, skip: 0, take: 1) { ...TepMax }
      topOpr: tepRecords(season: $season, sortBy: "opr.totalPoints", sortDir: Desc, skip: 0, take: 1) {
        data { data { teamNumber eventCode team { name } } }
      }
    }
  `;

  try {
    const response = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query,
        /**
         * Midday, not midnight. The provider matches an event against the day
         * the instant falls in, and asking at exactly 00:00Z returned nothing
         * even on days with events running -- so the home page said "nothing is
         * running" through every competition day. Midday UTC lands inside the
         * competition day whichever time zone the event is held in.
         */
        variables: { season, date: `${today.toISOString().slice(0, 10)}T12:00:00.000Z` },
      }),
      // Shared across instances for the TTL, and only within this release:
      // `scoutEndpoint()` carries the deployment id, so a deploy misses.
      next: { revalidate: config.ttl.live },
    } as RequestInit);

    if (!response.ok) {
      console.warn(`[scout] overview ${season}: HTTP ${response.status}`);
      return null;
    }

    type Rows = { data: { data: ScoutAllianceRecord }[] } | null;
    type TepRows = { data: { data: ScoutTepMax }[] } | null;
    const json = (await response.json()) as {
      data?: {
        activeTeams?: number;
        matchesPlayed?: number;
        events?: ScoutOverviewEvent[];
        worldRecord?: ScoutRecordMatch | null;
        worldRecordWithPenalties?: ScoutRecordMatch | null;
        topScores?: Rows;
        topAutoTep?: TepRows;
        topTeleOpTep?: TepRows;
        topEndgameTep?: TepRows;
        topOpr?: { data: { data: { teamNumber: number; eventCode: string; team?: { name?: string } | null } }[] } | null;
      };
      /** GraphQL puts the reason here when `data` comes back missing. */
      errors?: { message: string }[];
    };

    /**
     * Say why, rather than going quiet.
     *
     * This used to `return null` here and in the catch with nothing written
     * anywhere, and the home page's only symptom was "season figures could not
     * be loaded" -- true, unexplained, and impossible to act on. The same
     * silence hid a dead YouTube key for a week.
     */
    if (!json.data) {
      console.warn(
        `[scout] overview ${season}: no data.`,
        json.errors ? JSON.stringify(json.errors).slice(0, 400) : 'no errors field either',
      );
      return null;
    }

    const unwrap = (rows: Rows): ScoutAllianceRecord[] =>
      (rows?.data ?? []).map((row) => row.data).filter((entry): entry is ScoutAllianceRecord => Boolean(entry?.match));

    const oprRow = json.data.topOpr?.data?.[0]?.data;

    /**
     * The three follow-up lookups, at the same time.
     *
     * They used to be three `await`s inside the returned object literal, which
     * runs them one after another -- and each one fetches every match of an
     * event. Added to the combined query they pushed a cold request past the
     * function's time limit, and the home page answered "season figures could
     * not be loaded" while the provider was perfectly healthy. They do not
     * depend on each other, so they go together.
     */
    const [topAuto, topTeleOp, topEndgame] = await Promise.all([
      resolveTepMatch(season, json.data.topAutoTep?.data?.[0]?.data ?? null, 'autoPoints', 'autoPoints'),
      resolveTepMatch(season, json.data.topTeleOpTep?.data?.[0]?.data ?? null, 'dcPoints', 'dcPoints'),
      resolveTepMatch(season, json.data.topEndgameTep?.data?.[0]?.data ?? null, statEnd, endKey),
    ]);

    return {
      season,
      activeTeams: json.data.activeTeams ?? null,
      matchesPlayed: json.data.matchesPlayed ?? null,
      events: json.data.events ?? [],
      worldRecord: json.data.worldRecord ?? null,
      worldRecordWithPenalties: json.data.worldRecordWithPenalties ?? null,
      // tepRecords says which team, at which event, and how much -- then the
      // match itself is looked up, so the card can still show the result.
      topAuto,
      topTeleOp,
      topEndgame,
      topScores: unwrap(json.data.topScores ?? null),
      topOpr: oprRow
        ? { teamNumber: oprRow.teamNumber, eventCode: oprRow.eventCode, teamName: oprRow.team?.name ?? null, opr: null }
        : null,
      endgameKey: endKey,
    };
  } catch (error) {
    console.warn(`[scout] overview ${season} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Events for the landing page's recent/upcoming list.
 *
 * `hasMatches: true` makes this search return nothing, so the filter is left
 * off and the caller sorts by date -- the API orders by event code, which is
 * alphabetical and therefore useless for "what is happening now".
 */
/**
 * Все турниры сезона.
 *
 * Предел в двести обрезал список на середине алфавита: в сезоне их около
 * полутора тысяч. Из-за этого «ближайшие» на главной не знали о половине
 * турниров, а счётчик турниров сезона показывал ровно двести -- то есть сам
 * предел, а не число турниров.
 *
 * Ответ весит около трёхсот килобайт и кэшируется на то же время, что и
 * остальная сводка, так что это один запрос на окно, а не на посетителя.
 */
export async function getSeasonEvents(season: number, limit = 2500): Promise<ScoutOverviewEvent[]> {
  const query = `
    query SeasonEvents($season: Int!, $limit: Int!) {
      eventsSearch(season: $season, limit: $limit) {
        season code name start end started ongoing finished
        location { city country }
      }
    }
  `;

  try {
    const response = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { season, limit } }),
      // Shared across instances for the TTL, and only within this release:
      // `scoutEndpoint()` carries the deployment id, so a deploy misses.
      next: { revalidate: config.ttl.live },
    } as RequestInit);
    if (!response.ok) return [];
    const json = (await response.json()) as { data?: { eventsSearch?: ScoutOverviewEvent[] } };
    return json.data?.eventsSearch ?? [];
  } catch {
    return [];
  }
}

/** What a team arrived at an event with: their OPR at the event before it. */
export interface PriorOpr {
  /** The event that figure comes from, so the table can name its source. */
  eventCode: string;
  npOpr: number;
  autoOpr: number;
  teleOpr: number;
  matches: number;
}

/**
 * Каждый участник турнира -- с тем OPR, с которым он на него приехал.
 *
 * Сезонный quickStats здесь не подходит: он считается по всем турнирам
 * сезона, включая этот, то есть содержит в себе результат, который мы
 * собираемся им предсказывать. Нужен OPR *до* турнира.
 *
 * Берётся последний турнир команды, начавшийся раньше этого. Не среднее за
 * сезон: между турнирами роботы меняются, и то, с чем команда приехала,
 * описывает её прошлый выход, а не её июнь. Команда без прошлых турниров --
 * без цифры: ноль был бы утверждением, что она ничего не набирает.
 *
 * Один запрос на турнир, вместе с его составом.
 */
export async function getEventPriorOpr(season: number, code: string): Promise<Map<number, PriorOpr>> {
  const query = `query EventPriorOpr($season: Int!, $code: String!) {
    eventByCode(season: $season, code: $code) {
      start
      teams {
        teamNumber
        team {
          events(season: $season) {
            eventCode
            event { start }
            stats { ... on TeamEventStats${season} {
              qualMatchesPlayed
              opr { totalPointsNp autoPoints dcPoints }
            } }
          }
        }
      }
    }
  }`;

  const out = new Map<number, PriorOpr>();

  try {
    const response = await fetch(scoutEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { season, code } }),
      next: { revalidate: config.ttl.live },
    } as RequestInit);

    if (!response.ok) return out;

    const json = (await response.json()) as {
      data?: {
        eventByCode?: {
          start: string | null;
          teams?: {
            teamNumber: number;
            team?: {
              events?: {
                eventCode: string;
                event?: { start: string | null } | null;
                stats?: {
                  qualMatchesPlayed?: number | null;
                  opr?: { totalPointsNp?: number | null; autoPoints?: number | null; dcPoints?: number | null } | null;
                } | null;
              }[] | null;
            } | null;
          }[] | null;
        } | null;
      };
    };

    const event = json.data?.eventByCode;
    if (!event) return out;

    for (const row of event.teams ?? []) {
      const earlier = (row.team?.events ?? [])
        .filter((entry) => entry.eventCode !== code)
        .filter((entry) => {
          const start = entry.event?.start;
          // Без даты нельзя сказать «раньше», а значит и нельзя засчитать.
          return Boolean(start && event.start && start < event.start);
        })
        .filter((entry) => typeof entry.stats?.opr?.totalPointsNp === 'number')
        .sort((a, b) => (a.event?.start ?? '').localeCompare(b.event?.start ?? ''));

      const last = earlier[earlier.length - 1];
      if (!last?.stats?.opr) continue;

      const np = last.stats.opr.totalPointsNp;
      if (typeof np !== 'number' || !Number.isFinite(np)) continue;

      const auto = typeof last.stats.opr.autoPoints === 'number' ? last.stats.opr.autoPoints : 0;

      out.set(row.teamNumber, {
        eventCode: last.eventCode,
        npOpr: np,
        autoOpr: auto,
        // Телеоп -- остаток: так три колонки складываются в npOPR, а не
        // расходятся с ним на эндгейм.
        teleOpr: np - auto,
        matches: last.stats.qualMatchesPlayed ?? 0,
      });
    }
  } catch {
    // Нет цифр «до турнира» -- вкладка просто покажет прочерки.
  }

  return out;
}
