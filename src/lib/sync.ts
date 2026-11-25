import { config, currentSeason } from './config';
import * as events from './providers/ftcEvents';
import * as scout from './providers/ftcScout';
import { deviationOf, normalizeSplit, num, rankingPointsFor, reliabilityFrom } from './season';
import type { StatBlob } from './season';
import { persist } from './db';
import { ensureTeam } from './persistence';
import type {
  AllianceColor,
  AllianceSelectionRow,
  AwardRow,
  EventSummary,
  MatchLevel,
  MatchOutcome,
  MatchRecord,
  ProviderName,
  RankingRow,
  RecordLine,
  TeamAnalytics,
  TeamEventPerformance,
  TeamMatchView,
  TeamProfile,
  RecordBook,
  ScoreRecord,
} from './types';

/**
 * The data synchronization layer: the only place that knows what a provider
 * response looks like. It maps both providers into the normalized domain model,
 * resolves provider conflicts by the ownership rule (official data from FTC
 * Events, analytics from FTC Scout), and records every sync in `sync_logs`.
 */

export interface SyncStats {
  calls: Record<ProviderName, number>;
  failures: Record<ProviderName, number>;
  warnings: string[];
}

export function newSyncStats(): SyncStats {
  return {
    calls: { 'ftc-events': 0, 'ftc-scout': 0, derived: 0, upload: 0 },
    failures: { 'ftc-events': 0, 'ftc-scout': 0, derived: 0, upload: 0 },
    warnings: [],
  };
}

/** Wrap a provider call so one failure degrades a section instead of the page. */
async function track<T>(
  stats: SyncStats,
  provider: ProviderName,
  scope: string,
  key: string,
  work: () => Promise<T>,
  fallback: T,
): Promise<T> {
  const started = Date.now();
  stats.calls[provider] += 1;
  try {
    const value = await work();
    void persist('syncLog', (db) =>
      db.syncLog.create({
        data: {
          scope,
          key,
          source: provider === 'ftc-events' ? 'FTC_EVENTS' : provider === 'ftc-scout' ? 'FTC_SCOUT' : 'DERIVED',
          status: 'ok',
          durationMs: Date.now() - started,
          records: Array.isArray(value) ? value.length : value ? 1 : 0,
        },
      }),
    );
    return value;
  } catch (error) {
    stats.failures[provider] += 1;
    const message = error instanceof Error ? error.message : String(error);
    stats.warnings.push(`${scope} (${provider}) failed: ${message}`);
    void persist('syncLog', (db) =>
      db.syncLog.create({
        data: {
          scope,
          key,
          source: provider === 'ftc-events' ? 'FTC_EVENTS' : provider === 'ftc-scout' ? 'FTC_SCOUT' : 'DERIVED',
          status: 'error',
          durationMs: Date.now() - started,
          message: message.slice(0, 480),
        },
      }),
    );
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Step 1 -- input resolution
// ---------------------------------------------------------------------------

/**
 * Accept a bare team number, an ftcscout.org team URL, or an ftc-events team
 * URL. Returns null when no plausible team number is present.
 */
export function resolveTeamInput(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const direct = /^#?(\d{1,6})$/.exec(trimmed);
  if (direct) return Number.parseInt(direct[1], 10);

  // ftcscout.org/teams/32728, ftc-events.firstinspires.org/team/32728, ...
  const fromUrl = /(?:teams?|team)\/(\d{1,6})/i.exec(trimmed);
  if (fromUrl) return Number.parseInt(fromUrl[1], 10);

  const anyNumber = /(\d{3,6})/.exec(trimmed);
  return anyNumber ? Number.parseInt(anyNumber[1], 10) : null;
}

export async function loadTeamProfile(
  stats: SyncStats,
  teamNumber: number,
  season: number,
): Promise<TeamProfile | null> {
  const team = await track(stats, 'ftc-scout', 'team.profile', String(teamNumber), () => scout.getTeam(teamNumber), null);
  if (!team) return null;

  const profile: TeamProfile = {
    number: team.number,
    name: team.name,
    organization: team.sponsors?.[0] ?? null,
    school: team.schoolName ?? null,
    city: team.city ?? null,
    state: team.state ?? null,
    region: team.state ?? team.country ?? null,
    country: team.country ?? null,
    rookieYear: team.rookieYear ?? null,
    website: team.website ?? null,
    sponsors: team.sponsors ?? [],
    season,
    source: 'ftc-scout',
  };

  void persist('team.upsert', async (db) => {
    await db.team.upsert({
      where: { number: profile.number },
      create: { number: profile.number, name: profile.name },
      update: { name: profile.name },
    });
    await db.teamProfile.upsert({
      where: { teamNumber: profile.number },
      create: {
        teamNumber: profile.number,
        organization: profile.organization,
        school: profile.school,
        city: profile.city,
        state: profile.state,
        region: profile.region,
        country: profile.country,
        rookieYear: profile.rookieYear,
        website: profile.website,
        sponsors: profile.sponsors,
      },
      update: {
        organization: profile.organization,
        school: profile.school,
        city: profile.city,
        state: profile.state,
        region: profile.region,
        country: profile.country,
        rookieYear: profile.rookieYear,
        website: profile.website,
        sponsors: profile.sponsors,
        syncedAt: new Date(),
      },
    });
  });

  return profile;
}

// ---------------------------------------------------------------------------
// Analytics (FTC Scout owns these)
// ---------------------------------------------------------------------------

/**
 * Expected Points Added, derived from OPR.
 *
 * FTC Scout publishes OPR, not EPA. We express EPA as the points this team is
 * worth above a replacement-level team in the same season, scaling the team's
 * percentile in the OPR distribution by the OPR itself. A median team lands
 * near zero; the field's best teams land near their full OPR. Always labelled
 * "derived" in the UI so it is never mistaken for an official statistic.
 */
export function deriveEpa(opr: number | null, rank: number | null, rankedTeams: number | null): number | null {
  if (opr === null) return null;
  if (rank === null || !rankedTeams || rankedTeams < 2) return opr;
  const percentile = 1 - (rank - 1) / (rankedTeams - 1);
  // Centre on the median: a team at the 50th percentile adds nothing over the
  // field, one at the 100th adds its whole output.
  return opr * (percentile - 0.5) * 2;
}

export async function loadAnalytics(stats: SyncStats, teamNumber: number, season: number): Promise<TeamAnalytics> {
  const quick = await track(
    stats,
    'ftc-scout',
    'team.quickStats',
    `${teamNumber}/${season}`,
    () => scout.getQuickStats(teamNumber, season),
    null,
  );

  if (!quick) {
    return {
      season,
      opr: null,
      autoOpr: null,
      teleOpr: null,
      endgameOpr: null,
      oprRank: null,
      rankedTeams: null,
      oprPercentile: null,
      epa: null,
      source: 'ftc-scout',
    };
  }

  const rankedTeams = quick.count ?? null;
  const percentile =
    quick.tot?.rank && rankedTeams && rankedTeams > 1 ? 1 - (quick.tot.rank - 1) / (rankedTeams - 1) : null;

  const analytics: TeamAnalytics = {
    season,
    opr: quick.tot?.value ?? null,
    autoOpr: quick.auto?.value ?? null,
    // FTC Scout's `dc` OPR covers the whole driver-controlled period, endgame
    // included; subtract the endgame OPR so the phases do not double-count.
    teleOpr:
      quick.dc?.value !== undefined && quick.eg?.value !== undefined
        ? quick.dc.value - quick.eg.value
        : quick.dc?.value ?? null,
    endgameOpr: quick.eg?.value ?? null,
    oprRank: quick.tot?.rank ?? null,
    rankedTeams,
    oprPercentile: percentile,
    epa: deriveEpa(quick.tot?.value ?? null, quick.tot?.rank ?? null, rankedTeams),
    source: 'ftc-scout',
  };

  // Analytics are fetched for partners and opponents too, which may be teams
  // this database has never stored -- the parent row has to exist first.
  void ensureTeam(teamNumber).then(() =>
    persist('teamStat.season', (db) =>
      db.teamStat.upsert({
      where: { teamNumber_season_eventCode: { teamNumber, season, eventCode: '' } },
      create: {
        teamNumber,
        season,
        opr: analytics.opr,
        autoOpr: analytics.autoOpr,
        teleOpr: analytics.teleOpr,
        endgameOpr: analytics.endgameOpr,
        oprRank: analytics.oprRank,
        oprPercentile: analytics.oprPercentile,
        epa: analytics.epa,
        raw: quick as unknown as object,
      },
      update: {
        opr: analytics.opr,
        autoOpr: analytics.autoOpr,
        teleOpr: analytics.teleOpr,
        endgameOpr: analytics.endgameOpr,
        oprRank: analytics.oprRank,
        oprPercentile: analytics.oprPercentile,
        epa: analytics.epa,
        raw: quick as unknown as object,
        syncedAt: new Date(),
      },
      }),
    ),
  );

  return analytics;
}

// ---------------------------------------------------------------------------
// Step 2/3 -- event discovery
// ---------------------------------------------------------------------------

function classifyActivity(event: scout.ScoutEvent, now: Date): EventSummary['activity'] {
  if (event.ongoing) return 'live';
  if (!event.started) {
    // The provider only flips `started` when results arrive; a multi-day event
    // whose first day is today is live from the team's point of view.
    if (event.start && new Date(event.start) <= now && (!event.end || new Date(`${event.end}T23:59:59Z`) >= now)) {
      return 'live';
    }
    return 'upcoming';
  }
  if (event.finished) return 'completed';
  return 'live';
}

export function toEventSummary(event: scout.ScoutEvent, now = new Date()): EventSummary {
  return {
    season: event.season,
    code: event.code,
    name: event.name,
    divisionCode: event.divisionCode,
    type: event.type,
    regionCode: event.regionCode,
    venue: event.venue,
    address: event.address,
    city: event.city,
    state: event.state,
    country: event.country,
    timezone: event.timezone,
    startDate: event.start,
    endDate: event.end,
    started: event.started,
    ongoing: event.ongoing,
    finished: event.finished,
    remote: event.remote,
    fieldCount: event.fieldCount,
    liveStream: event.liveStreamURL,
    source: 'ftc-scout',
    activity: classifyActivity(event, now),
  };
}

/** Enrich an event summary with the official FTC Events record where available. */
export async function overlayOfficialEvent(
  stats: SyncStats,
  summary: EventSummary,
): Promise<EventSummary> {
  if (!events.available()) return summary;

  const official = await track(
    stats,
    'ftc-events',
    'event.official',
    `${summary.season}/${summary.code}`,
    () => events.getEvent(summary.season, summary.code),
    null,
  );
  if (!official) return summary;

  // Official record wins for every field it owns; activity stays derived.
  return {
    ...summary,
    name: official.name || summary.name,
    type: official.type ?? summary.type,
    regionCode: official.regionCode ?? summary.regionCode,
    venue: official.venue ?? summary.venue,
    address: official.address ?? summary.address,
    city: official.city ?? summary.city,
    state: official.stateprov ?? summary.state,
    country: official.country ?? summary.country,
    timezone: official.timezone ?? summary.timezone,
    startDate: official.dateStart?.slice(0, 10) ?? summary.startDate,
    endDate: official.dateEnd?.slice(0, 10) ?? summary.endDate,
    fieldCount: official.fieldCount ?? summary.fieldCount,
    liveStream: official.liveStreamUrl ?? summary.liveStream,
    source: 'ftc-events',
  };
}

export interface EventDiscovery {
  /** Every event the team is registered for this season, newest first. */
  all: EventSummary[];
  /** The event the Command Center opens on: live, else next upcoming, else last played. */
  current: EventSummary | null;
  teamEvents: scout.ScoutTeamEvent[];
  /** The season actually used, after falling back for a team with no current-season data. */
  season: number;
}

/**
 * Steps 2 and 3: find the team's events for the season and decide which one the
 * team is "at" right now. A live event always wins. Otherwise we prefer the
 * next upcoming event -- during build season that is what a team is preparing
 * for -- and fall back to the most recently completed one.
 */
export async function discoverEvents(
  stats: SyncStats,
  teamNumber: number,
  requestedSeason: number,
  preferredEventCode?: string,
): Promise<EventDiscovery> {
  const now = new Date();
  let season = requestedSeason;

  let teamEvents = await track(
    stats,
    'ftc-scout',
    'team.events',
    `${teamNumber}/${season}`,
    () => scout.getTeamEvents(teamNumber, season),
    [],
  );

  // A rookie or an off-season visit can have an empty current season; step back
  // one year so the dashboard shows the team's real last competition.
  if (teamEvents.length === 0 && season === currentSeason(now)) {
    const previous = season - 1;
    const fallback = await track(
      stats,
      'ftc-scout',
      'team.events',
      `${teamNumber}/${previous}`,
      () => scout.getTeamEvents(teamNumber, previous),
      [],
    );
    if (fallback.length > 0) {
      stats.warnings.push(`No ${season} events registered for ${teamNumber}; showing season ${previous}.`);
      season = previous;
      teamEvents = fallback;
    }
  }

  const summaries = await Promise.all(
    teamEvents.map((entry) =>
      track(stats, 'ftc-scout', 'event.detail', `${season}/${entry.eventCode}`, () => scout.getEvent(season, entry.eventCode), null),
    ),
  );

  const all = summaries
    .filter((event): event is scout.ScoutEvent => Boolean(event))
    // Division placeholders carry no schedule of their own; the division event does.
    .map((event) => toEventSummary(event, now))
    .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));

  const pick =
    (preferredEventCode && all.find((event) => event.code === preferredEventCode)) ||
    all.find((event) => event.activity === 'live') ||
    [...all].reverse().find((event) => event.activity === 'upcoming') ||
    all.find((event) => event.activity === 'completed') ||
    all[0] ||
    null;

  const current = pick ? await overlayOfficialEvent(stats, pick) : null;

  if (current) {
    void persist('event.upsert', (db) =>
      db.event.upsert({
        where: { season_code: { season: current.season, code: current.code } },
        create: {
          season: current.season,
          code: current.code,
          name: current.name,
          type: current.type,
          regionCode: current.regionCode,
          venue: current.venue,
          address: current.address,
          city: current.city,
          state: current.state,
          country: current.country,
          timezone: current.timezone,
          startDate: current.startDate ? new Date(current.startDate) : null,
          endDate: current.endDate ? new Date(current.endDate) : null,
          started: current.started,
          ongoing: current.ongoing,
          finished: current.finished,
          remote: current.remote,
          fieldCount: current.fieldCount,
          liveStream: current.liveStream,
          source: current.source === 'ftc-events' ? 'FTC_EVENTS' : 'FTC_SCOUT',
        },
        update: {
          name: current.name,
          started: current.started,
          ongoing: current.ongoing,
          finished: current.finished,
          syncedAt: new Date(),
        },
      }),
    );
  }

  return { all, current, teamEvents, season };
}

// ---------------------------------------------------------------------------
// Step 4 -- rankings
// ---------------------------------------------------------------------------

/**
 * Official standings. FTC Events owns this table; FTC Scout's event-teams
 * endpoint is used only as a mirror when credentials are missing.
 */
export async function loadRankings(
  stats: SyncStats,
  season: number,
  code: string,
  eventTeams: scout.ScoutTeamEvent[],
  names: Map<number, scout.TeamIdentity>,
): Promise<RankingRow[]> {
  if (events.available()) {
    const official = await track(stats, 'ftc-events', 'event.rankings', `${season}/${code}`, () => events.getRankings(season, code), []);
    if (official.length > 0) {
      return official
        .map((row) => ({
          teamNumber: row.teamNumber,
          teamName: row.teamName ?? names.get(row.teamNumber)?.name ?? null,
          rank: row.rank,
          rankingPoints: row.sortOrder1 ?? 0,
          tieBreaker1: row.sortOrder2 ?? 0,
          tieBreaker2: row.sortOrder3 ?? 0,
          record: { wins: row.wins, losses: row.losses, ties: row.ties },
          matchesPlayed: row.matchesPlayed,
          dq: row.dq,
          avgScore: row.qualAverage ?? null,
          source: 'ftc-events' as ProviderName,
        }))
        .sort((a, b) => a.rank - b.rank);
    }
    stats.warnings.push('FTC Events returned no rankings; using the FTC Scout mirror.');
  }

  return eventTeams
    .filter((entry) => entry.stats)
    .map((entry) => {
      const s = entry.stats!;
      return {
        teamNumber: entry.teamNumber,
        teamName: names.get(entry.teamNumber)?.name ?? null,
        rank: s.rank,
        rankingPoints: s.rp,
        tieBreaker1: s.tb1,
        tieBreaker2: s.tb2,
        record: { wins: s.wins, losses: s.losses, ties: s.ties },
        matchesPlayed: s.qualMatchesPlayed,
        dq: s.dqs,
        avgScore: num(s.avg, 'totalPoints'),
        source: 'ftc-scout' as ProviderName,
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

// ---------------------------------------------------------------------------
// Steps 5/6 -- schedule and results
// ---------------------------------------------------------------------------

function levelOf(tournamentLevel: string): MatchLevel {
  const value = tournamentLevel.toLowerCase();
  if (value.startsWith('qual')) return 'qualification';
  if (value.startsWith('prac')) return 'practice';
  if (value.includes('final')) return 'final';
  return 'playoff';
}

function stationOf(station: string): { alliance: AllianceColor; index: number } {
  const value = station.toLowerCase();
  if (value.includes('red')) return { alliance: 'red', index: value.includes('2') ? 2 : 1 };
  if (value.includes('blue')) return { alliance: 'blue', index: value.includes('2') ? 2 : 1 };
  return { alliance: 'red', index: value.includes('two') ? 2 : 1 };
}

function labelFor(level: MatchLevel, matchNumber: number): string {
  if (level === 'qualification') return `Q${matchNumber}`;
  if (level === 'practice') return `Pr${matchNumber}`;
  if (level === 'final') return `F${matchNumber}`;
  return `P${matchNumber}`;
}

/** The provider's score object, keeping only the scalar fields. */
function scoreFields(side: unknown): Record<string, number | boolean> | null {
  if (!side || typeof side !== 'object') return null;

  const out: Record<string, number | boolean> = {};
  for (const [key, value] of Object.entries(side as Record<string, unknown>)) {
    if (typeof value === 'number' || typeof value === 'boolean') out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Map one FTC Scout match into the domain model. */
function fromScoutMatch(match: scout.ScoutMatch, names: Map<number, scout.TeamIdentity>): MatchRecord {
  const level = levelOf(match.tournamentLevel);
  const red = normalizeSplit(match.scores?.red);
  const blue = normalizeSplit(match.scores?.blue);

  // In FTC Scout, a qualification match is numbered by `id`, while a bracket
  // match carries its position in `series` and an encoded `id` (21001, 22001,
  // ...). Using `series` for the bracket keeps the labels human-readable and
  // keeps them aligned with FTC Events' own playoff numbering.
  const matchNumber = level === 'qualification' || match.series === 0 ? match.id : match.series;

  return {
    key: `${level}-${match.series}-${matchNumber}`,
    matchNumber,
    level,
    series: match.series,
    label: match.description ?? labelFor(level, matchNumber),
    field: match.field ?? null,
    scheduledAt: match.scheduledStartTime,
    actualStart: match.actualStartTime,
    played: match.hasBeenPlayed,
    red: {
      ...red,
      rankingPoints: rankingPointsFor(
        match.scores?.red,
        outcomeFor(red.total, blue.total, match.hasBeenPlayed),
      ),
      raw: scoreFields(match.scores?.red),
    },
    blue: {
      ...blue,
      rankingPoints: rankingPointsFor(
        match.scores?.blue,
        outcomeFor(blue.total, red.total, match.hasBeenPlayed),
      ),
      raw: scoreFields(match.scores?.blue),
    },
    participants: match.teams
      .map((team) => {
        const { alliance, index } = stationOf(`${team.alliance}${team.station}`);
        return {
          teamNumber: team.teamNumber,
          teamName: names.get(team.teamNumber)?.name ?? null,
          country: names.get(team.teamNumber)?.country ?? null,
          alliance,
          station: index,
          surrogate: team.surrogate,
          noShow: team.noShow,
          dq: team.dq,
        };
      })
      .sort((a, b) => a.alliance.localeCompare(b.alliance) || a.station - b.station),
    source: 'ftc-scout',
  };
}

function outcomeFor(ours: number | null, theirs: number | null, played: boolean): MatchOutcome {
  if (!played || ours === null || theirs === null) return 'unplayed';
  if (ours > theirs) return 'win';
  if (ours < theirs) return 'loss';
  return 'tie';
}

/**
 * Official schedule and results. FTC Events owns both; its schedule carries the
 * field assignment and its results carry official final scores. FTC Scout's
 * mirror supplies the per-phase breakdown either way, so the two are merged by
 * match identity with official scores taking precedence.
 */
export async function loadMatches(
  stats: SyncStats,
  season: number,
  code: string,
  names: Map<number, scout.TeamIdentity>,
): Promise<MatchRecord[]> {
  const scoutMatches = await track(
    stats,
    'ftc-scout',
    'event.matches',
    `${season}/${code}`,
    () => scout.getEventMatches(season, code),
    [],
  );

  const records = scoutMatches.map((match) => fromScoutMatch(match, names));

  if (!events.available()) return records.sort(byMatchOrder);

  const [qualSchedule, playoffSchedule, qualResults, playoffResults] = await Promise.all([
    track(stats, 'ftc-events', 'event.schedule.qual', code, () => events.getSchedule(season, code, 'qualification'), []),
    track(stats, 'ftc-events', 'event.schedule.playoff', code, () => events.getSchedule(season, code, 'playoff'), []),
    track(stats, 'ftc-events', 'event.results.qual', code, () => events.getMatchResults(season, code, 'qualification'), []),
    track(stats, 'ftc-events', 'event.results.playoff', code, () => events.getMatchResults(season, code, 'playoff'), []),
  ]);

  const byKey = new Map(records.map((record) => [`${record.level}:${record.matchNumber}`, record]));

  /**
   * The two providers number a bracket differently: FTC Events runs 1..N in its
   * own order while the mirror numbers by `series`, and the same four teams can
   * meet more than once in a double elimination, so neither the number nor the
   * alliances identify a bracket match across both. Joining them on either
   * rewrote one match with another's teams and score, so only the scheduled
   * phases are merged here and the mirror's bracket is left as it stands.
   */
  const hasBracket = records.some((record) => record.level !== 'qualification' && record.level !== 'practice');

  for (const entry of [...qualSchedule, ...playoffSchedule]) {
    const level = levelOf(entry.tournamentLevel);
    const bracket = level !== 'qualification' && level !== 'practice';
    // Without a mirror bracket there is nothing to contradict, so the official
    // one is used whole; with one, the official bracket is skipped.
    if (bracket && hasBracket) continue;
    const key = `${level}:${entry.matchNumber}`;
    const existing = byKey.get(key);
    const participants = entry.teams.map((team) => {
      const { alliance, index } = stationOf(team.station);
      return {
        teamNumber: team.teamNumber,
        teamName: team.teamName ?? names.get(team.teamNumber)?.name ?? null,
        country: names.get(team.teamNumber)?.country ?? null,
        alliance,
        station: index,
        surrogate: Boolean(team.surrogate),
        noShow: false,
        dq: Boolean(team.dq),
      };
    });

    if (existing) {
      // Official schedule owns the field, the posted start time and the label.
      existing.field = entry.field ?? existing.field;
      existing.scheduledAt = entry.startTime ?? existing.scheduledAt;
      existing.label = entry.description || existing.label;
      if (participants.length >= existing.participants.length) existing.participants = participants;
      existing.source = 'ftc-events';
    } else {
      const added: MatchRecord = {
        key: `${level}-${entry.series}-${entry.matchNumber}`,
        matchNumber: entry.matchNumber,
        level,
        series: entry.series,
        label: entry.description || labelFor(level, entry.matchNumber),
        field: entry.field ?? null,
        scheduledAt: entry.startTime,
        actualStart: null,
        played: false,
        red: emptyScore(),
        blue: emptyScore(),
        participants,
        source: 'ftc-events',
      };
      // A bracket match the mirror has not published yet is kept under a key of
      // its own, so it cannot collide with a differently numbered one.
      byKey.set(bracket ? `${level}:ftc-events:${entry.series}:${entry.matchNumber}` : key, added);
    }
  }

  for (const result of [...qualResults, ...playoffResults]) {
    const level = levelOf(result.tournamentLevel);
    const bracket = level !== 'qualification' && level !== 'practice';
    if (bracket && hasBracket) continue;
    const record = byKey.get(
      bracket ? `${level}:ftc-events:${result.series}:${result.matchNumber}` : `${level}:${result.matchNumber}`,
    );
    if (!record) continue;

    // Official finals are authoritative; the analytics mirror keeps the phase
    // split it already supplied, which FTC Events does not break out.
    record.played = true;
    record.actualStart = result.actualStartTime ?? record.actualStart;
    /**
     * `scoreRedFoul` -- это нарушения, которые совершил красный альянс, а не
     * очки, которые он за них получил: по регламенту они достаются синему.
     * Поэтому из счёта альянса вычитается чужой фол, а не свой.
     *
     * Раньше вычитался свой, и счёт «без штрафных» уезжал в обе стороны: у
     * нарушителя занижался на его же фол, у пострадавшего оставался вместе с
     * подарком. На KZBUQ матч 31 показывал 184 вместо 164, а матч 5 -- 168
     * вместо 178. Это та величина, по которой считается OPR и которой
     * подписаны «лучшие матчи», так что расхождение шло во всю аналитику.
     */
    record.red = {
      ...record.red,
      total: result.scoreRedFinal,
      totalNoPenalty: result.scoreRedFinal - (result.scoreBlueFoul ?? 0),
      auto: result.scoreRedAuto ?? record.red.auto,
      penalty: result.scoreRedFoul ?? record.red.penalty,
    };
    record.blue = {
      ...record.blue,
      total: result.scoreBlueFinal,
      totalNoPenalty: result.scoreBlueFinal - (result.scoreRedFoul ?? 0),
      auto: result.scoreBlueAuto ?? record.blue.auto,
      penalty: result.scoreBlueFoul ?? record.blue.penalty,
    };
    record.source = 'ftc-events';
  }

  return [...byKey.values()].sort(byMatchOrder);
}

function emptyScore() {
  return {
    total: null,
    totalNoPenalty: null,
    auto: null,
    teleop: null,
    endgame: null,
    penalty: null,
    rankingPoints: null,
    raw: null,
  };
}

const LEVEL_ORDER: Record<MatchLevel, number> = { practice: 0, qualification: 1, playoff: 2, final: 3 };

function byMatchOrder(a: MatchRecord, b: MatchRecord): number {
  return (
    LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] ||
    a.series - b.series ||
    a.matchNumber - b.matchNumber
  );
}

// ---------------------------------------------------------------------------
// Step 7-9 -- the team's own view of the schedule
// ---------------------------------------------------------------------------

export function toTeamMatchViews(matches: MatchRecord[], teamNumber: number): TeamMatchView[] {
  const views: TeamMatchView[] = [];

  for (const match of matches) {
    const seat = match.participants.find((participant) => participant.teamNumber === teamNumber);
    if (!seat) continue;

    const ourSide = seat.alliance === 'red' ? match.red : match.blue;
    const theirSide = seat.alliance === 'red' ? match.blue : match.red;
    const outcome = outcomeFor(ourSide.total, theirSide.total, match.played);

    views.push({
      match,
      alliance: seat.alliance,
      station: seat.station,
      outcome,
      ourScore: ourSide.total,
      theirScore: theirSide.total,
      margin: ourSide.total !== null && theirSide.total !== null ? ourSide.total - theirSide.total : null,
      partners: match.participants
        .filter((p) => p.alliance === seat.alliance && p.teamNumber !== teamNumber)
        .map((p) => p.teamNumber),
      opponents: match.participants.filter((p) => p.alliance !== seat.alliance).map((p) => p.teamNumber),
      // Ranking points are only awarded in qualification; showing an RP figure
      // against a bracket match would imply it moved the standings.
      rankingImpact: match.level === 'qualification' ? ourSide.rankingPoints : null,
    });
  }

  return views;
}

// ---------------------------------------------------------------------------
// Awards, alliances, history
// ---------------------------------------------------------------------------

export async function loadAwards(stats: SyncStats, season: number, code: string, teamNumber: number): Promise<AwardRow[]> {
  if (!events.available()) return [];
  const awards = await track(stats, 'ftc-events', 'event.awards', `${season}/${code}`, () => events.getAwards(season, code), []);
  return awards
    .filter((award) => award.teamNumber === teamNumber)
    .map((award) => ({
      name: award.name,
      teamNumber: award.teamNumber ?? teamNumber,
      series: award.series,
      person: award.person,
      source: 'ftc-events' as ProviderName,
    }));
}

export async function loadAlliances(stats: SyncStats, season: number, code: string): Promise<AllianceSelectionRow[]> {
  if (!events.available()) return [];
  const alliances = await track(stats, 'ftc-events', 'event.alliances', `${season}/${code}`, () => events.getAlliances(season, code), []);
  return alliances.map((alliance) => ({
    number: alliance.number,
    captain: alliance.captain,
    picks: [alliance.round1, alliance.round2, alliance.round3].filter((pick): pick is number => typeof pick === 'number'),
    backup: alliance.backup,
    name: alliance.name,
    source: 'ftc-events' as ProviderName,
  }));
}

/** The team's performance at every event this season, for the trend charts. */
export function toEventHistory(
  teamEvents: scout.ScoutTeamEvent[],
  summaries: EventSummary[],
): TeamEventPerformance[] {
  const byCode = new Map(summaries.map((summary) => [summary.code, summary]));

  return teamEvents
    .filter((entry) => entry.stats)
    .map((entry) => {
      const s = entry.stats!;
      const summary = byCode.get(entry.eventCode);
      const split = normalizeSplit(s.opr);
      return {
        season: entry.season,
        eventCode: entry.eventCode,
        eventName: summary?.name ?? null,
        rank: s.rank,
        rankingPoints: s.rp,
        record: { wins: s.wins, losses: s.losses, ties: s.ties },
        matchesPlayed: s.qualMatchesPlayed,
        avgScore: num(s.avg, 'totalPoints'),
        opr: num(s.opr, 'totalPointsNp') ?? num(s.opr, 'totalPoints'),
        autoOpr: split.auto,
        teleOpr: split.teleop,
        endgameOpr: split.endgame,
        maxScore: num(s.max, 'totalPoints'),
        startDate: summary?.startDate ?? null,
        finished: summary?.finished ?? false,
      };
    })
    .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
}

export function aggregateRecord(lines: RecordLine[]): RecordLine {
  return lines.reduce(
    (total, line) => ({
      wins: total.wins + line.wins,
      losses: total.losses + line.losses,
      ties: total.ties + line.ties,
    }),
    { wins: 0, losses: 0, ties: 0 },
  );
}

/** Per-event analytics for every team at the event, keyed by team number. */
export interface EventTeamAnalytics {
  teamNumber: number;
  rank: number;
  rankingPoints: number;
  record: RecordLine;
  matchesPlayed: number;
  avgScore: number | null;
  maxScore: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  reliability: number | null;
}

export function toEventTeamAnalytics(eventTeams: scout.ScoutTeamEvent[]): Map<number, EventTeamAnalytics> {
  const map = new Map<number, EventTeamAnalytics>();

  for (const entry of eventTeams) {
    if (!entry.stats) continue;
    const s = entry.stats;
    const split = normalizeSplit(s.opr);
    const avg = num(s.avg, 'totalPoints');

    map.set(entry.teamNumber, {
      teamNumber: entry.teamNumber,
      rank: s.rank,
      rankingPoints: s.rp,
      record: { wins: s.wins, losses: s.losses, ties: s.ties },
      matchesPlayed: s.qualMatchesPlayed,
      avgScore: avg,
      maxScore: num(s.max, 'totalPoints'),
      opr: num(s.opr, 'totalPointsNp') ?? num(s.opr, 'totalPoints'),
      autoOpr: split.auto,
      teleOpr: split.teleop,
      endgameOpr: split.endgame,
      reliability: reliabilityFrom(avg, deviationOf(s.dev)),
    });
  }

  return map;
}

export async function loadEventTeamIdentities(
  stats: SyncStats,
  season: number,
  code: string,
): Promise<Map<number, scout.TeamIdentity>> {
  return track(
    stats,
    'ftc-scout',
    'event.teamIdentities',
    `${season}/${code}`,
    () => scout.getEventTeamIdentities(season, code),
    new Map<number, scout.TeamIdentity>(),
  );
}

export async function loadEventTeams(stats: SyncStats, season: number, code: string): Promise<scout.ScoutTeamEvent[]> {
  return track(stats, 'ftc-scout', 'event.teams', `${season}/${code}`, () => scout.getEventTeams(season, code), []);
}

export { config, currentSeason };
export type { StatBlob };

// ---------------------------------------------------------------------------
// Career-wide event discovery
// ---------------------------------------------------------------------------

export interface CareerEvent {
  summary: EventSummary;
  performance: TeamEventPerformance;
  /** True when the provider has published no stats for this appearance yet. */
  pending: boolean;
}

export interface CareerDiscovery {
  /** Every event the team has ever been registered for, newest first. */
  events: CareerEvent[];
  /** Seasons the team has competed in, newest first. */
  seasons: number[];
  current: EventSummary | null;
  currentSeason: number;
  /** Raw provider rows for the chosen season, used by the event-scoped loaders. */
  teamEvents: scout.ScoutTeamEvent[];
  careerRecord: RecordLine;
  recordBySeason: Map<number, RecordLine>;
}

/**
 * Steps 2 and 3, widened to the whole career: find every event the team has
 * attended across every season, then decide which one the Command Center opens
 * on. A live event always wins, then an upcoming one, then the most recent
 * result -- and a season the caller asked for is always honoured.
 */
export async function discoverCareerEvents(
  stats: SyncStats,
  teamNumber: number,
  requestedSeason: number,
  rookieYear: number | null,
  preferredEventCode?: string,
): Promise<CareerDiscovery> {
  const now = new Date();

  /**
   * Always scan from the latest season down, never from the one being viewed:
   * the requested season decides which event opens, not which seasons exist.
   * Scanning downwards from the request hid every newer season, which left the
   * season switcher with no way back to the present.
   */
  const latest = Math.max(requestedSeason, currentSeason(now));
  const earliest = Math.max(rookieYear ?? latest, latest - 6, Math.min(requestedSeason, latest - 6));
  const seasonsToScan: number[] = [];
  for (let year = latest; year >= earliest; year -= 1) seasonsToScan.push(year);
  if (!seasonsToScan.includes(requestedSeason)) seasonsToScan.push(requestedSeason);

  const perSeason = await Promise.all(
    seasonsToScan.map(async (season) => ({
      season,
      rows: await track(
        stats,
        'ftc-scout',
        'team.events',
        `${teamNumber}/${season}`,
        () => scout.getTeamEvents(teamNumber, season),
        [],
      ),
    })),
  );

  // Event details, one call each, fetched in parallel across the whole career.
  const detailed = await Promise.all(
    perSeason.flatMap(({ season, rows }) =>
      rows.map(async (row) => {
        const event = await track(
          stats,
          'ftc-scout',
          'event.detail',
          `${season}/${row.eventCode}`,
          () => scout.getEvent(season, row.eventCode),
          null,
        );
        return event ? { season, row, event } : null;
      }),
    ),
  );

  let events: CareerEvent[] = detailed
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .map(({ season, row, event }) => {
      const summary = toEventSummary(event, now);
      const s = row.stats;
      const split = s ? normalizeSplit(s.opr) : null;

      return {
        summary,
        pending: !s,
        performance: {
          season,
          eventCode: row.eventCode,
          eventName: summary.name,
          rank: s?.rank ?? null,
          rankingPoints: s?.rp ?? 0,
          record: { wins: s?.wins ?? 0, losses: s?.losses ?? 0, ties: s?.ties ?? 0 },
          matchesPlayed: s?.qualMatchesPlayed ?? 0,
          avgScore: s ? num(s.avg, 'totalPoints') : null,
          opr: s ? num(s.opr, 'totalPointsNp') ?? num(s.opr, 'totalPoints') : null,
          autoOpr: split?.auto ?? null,
          teleOpr: split?.teleop ?? null,
          endgameOpr: split?.endgame ?? null,
          maxScore: s ? num(s.max, 'totalPoints') : null,
          startDate: summary.startDate,
          finished: summary.finished,
        },
      };
    });

  /**
   * Championship parent events are kept, not filtered out.
   *
   * A championship is published as a parent plus one event per division, and it
   * is tempting to drop the parent as a duplicate. But FIRST lists both, and
   * awards attach to the parent -- team 32728 won its Control Award at the
   * Kazakhstan Central Asia Championship itself, not at the Janibek division.
   * Dropping it removed an event the team genuinely attended and left that
   * award with nothing to link to.
   */
  events = events.sort((a, b) =>
    (b.summary.startDate ?? '').localeCompare(a.summary.startDate ?? '') || b.summary.season - a.summary.season,
  );

  const seasons = [...new Set(events.map((entry) => entry.summary.season))].sort((a, b) => b - a);

  const pick =
    (preferredEventCode && events.find((entry) => entry.summary.code === preferredEventCode)?.summary) ||
    events.find((entry) => entry.summary.season === requestedSeason && entry.summary.activity === 'live')?.summary ||
    events.find((entry) => entry.summary.activity === 'live')?.summary ||
    [...events].reverse().find((entry) => entry.summary.activity === 'upcoming')?.summary ||
    events.find((entry) => entry.summary.season === requestedSeason)?.summary ||
    events[0]?.summary ||
    null;

  // Named apart from the imported helper of the same name, which this
  // function also calls.
  const openedSeason = pick?.season ?? requestedSeason;
  const current = pick ? await overlayOfficialEvent(stats, pick) : null;

  if (current) {
    void persist('event.upsert', (db) =>
      db.event.upsert({
        where: { season_code: { season: current.season, code: current.code } },
        create: {
          season: current.season,
          code: current.code,
          name: current.name,
          type: current.type,
          regionCode: current.regionCode,
          venue: current.venue,
          address: current.address,
          city: current.city,
          state: current.state,
          country: current.country,
          timezone: current.timezone,
          startDate: current.startDate ? new Date(current.startDate) : null,
          endDate: current.endDate ? new Date(current.endDate) : null,
          started: current.started,
          ongoing: current.ongoing,
          finished: current.finished,
          remote: current.remote,
          fieldCount: current.fieldCount,
          liveStream: current.liveStream,
          source: current.source === 'ftc-events' ? 'FTC_EVENTS' : 'FTC_SCOUT',
        },
        update: {
          name: current.name,
          started: current.started,
          ongoing: current.ongoing,
          finished: current.finished,
          syncedAt: new Date(),
        },
      }),
    );
  }

  const recordBySeason = new Map<number, RecordLine>();
  for (const season of seasons) {
    recordBySeason.set(
      season,
      aggregateRecord(events.filter((entry) => entry.summary.season === season).map((entry) => entry.performance.record)),
    );
  }

  return {
    events,
    seasons,
    current,
    currentSeason: openedSeason,
    teamEvents: perSeason.find((entry) => entry.season === openedSeason)?.rows ?? [],
    careerRecord: aggregateRecord(events.map((entry) => entry.performance.record)),
    recordBySeason,
  };
}

// ---------------------------------------------------------------------------
// Record book
// ---------------------------------------------------------------------------

function recordFromScoutMatch(
  entry: scout.ScoutRecordMatch,
  alliance: AllianceColor,
  teamNumber: number,
): ScoreRecord | null {
  const side = alliance === 'red' ? entry.scores?.red : entry.scores?.blue;
  if (!side) return null;

  const teams = entry.teams
    .filter((team) => team.alliance.toLowerCase() === alliance)
    .map((team) => team.teamNumber);

  const place = [entry.event?.location?.city, entry.event?.location?.country].filter(Boolean).join(', ');

  return {
    points: side.totalPoints,
    pointsNoPenalty: side.totalPointsNp,
    penaltyPoints: side.totalPoints - side.totalPointsNp,
    season: entry.season,
    eventCode: entry.eventCode,
    eventName: entry.event?.name ?? null,
    eventPlace: place || null,
    eventDate: entry.event?.start ?? null,
    matchNumber: entry.matchNum,
    level: entry.tournamentLevel,
    alliance,
    teams,
    byUs: teams.includes(teamNumber),
    weWereThere: entry.teams.some((team) => team.teamNumber === teamNumber),
  };
}

/** For a world record the scoring alliance is simply the higher-scoring one. */
function strongerAlliance(entry: scout.ScoutRecordMatch, byPenaltyInclusive: boolean): AllianceColor {
  const red = byPenaltyInclusive ? entry.scores?.red?.totalPoints : entry.scores?.red?.totalPointsNp;
  const blue = byPenaltyInclusive ? entry.scores?.blue?.totalPoints : entry.scores?.blue?.totalPointsNp;
  return (red ?? 0) >= (blue ?? 0) ? 'red' : 'blue';
}

/**
 * Our best score at one event, ranked two ways: by the scoreboard total and by
 * what the robots earned. These can be different matches, and the gap between
 * them is the whole point -- a total inflated by the opponent's fouls says
 * nothing about how well we played.
 */
function bestOfOurMatches(
  views: TeamMatchView[],
  teamNumber: number,
  event: { season: number; code: string; name: string; place: string | null } | null,
): { scoreboard: ScoreRecord | null; earned: ScoreRecord | null } {
  let best: ScoreRecord | null = null;
  let earned: ScoreRecord | null = null;

  for (const view of views) {
    const side = view.alliance === 'red' ? view.match.red : view.match.blue;
    if (side.total === null) continue;

    const candidate: ScoreRecord = {
      points: side.total,
      pointsNoPenalty: side.totalNoPenalty ?? side.total,
      penaltyPoints: side.total - (side.totalNoPenalty ?? side.total),
      season: event?.season ?? 0,
      eventCode: event?.code ?? '',
      eventName: event?.name ?? null,
      eventPlace: event?.place ?? null,
      eventDate: view.match.scheduledAt,
      matchNumber: view.match.matchNumber,
      level: view.match.level,
      alliance: view.alliance,
      teams: [teamNumber, ...view.partners],
      byUs: true,
      weWereThere: true,
    };

    if (!best || candidate.points > best.points) best = candidate;
    if (!earned || candidate.pointsNoPenalty > earned.pointsNoPenalty) earned = candidate;
  }

  return { scoreboard: best, earned };
}

/**
 * Build the record book: our best, the region's best and the world's best, each
 * reported both as it appeared on the scoreboard and with penalties stripped.
 *
 * The distinction matters. A score inflated by the opponent's fouls is not the
 * same achievement as the same number earned by the robots, and FTC's own
 * record keeping uses the penalty-free figure -- so a team comparing itself to
 * "the world record" needs to know which number it is looking at.
 */
export async function loadRecords(
  stats: SyncStats,
  teamNumber: number,
  season: number,
  regionCode: string | null,
  ourEventMatches: TeamMatchView[],
  careerEvents: CareerEvent[],
  currentEvent: { season: number; code: string; name: string; place: string | null } | null,
): Promise<RecordBook | null> {
  const records = await track(
    stats,
    'ftc-scout',
    'records',
    `${season}/${regionCode ?? 'world'}`,
    () => scout.getRecords(season, regionCode),
    null,
  );

  const eventBest = bestOfOurMatches(ourEventMatches, teamNumber, currentEvent);

  /**
   * Season and all-time bests come from the per-event maximums FTC Scout
   * already publishes, which saves fetching every match of every event the team
   * has ever played.
   */
  const fromCareer = (filter: (entry: CareerEvent) => boolean): ScoreRecord | null => {
    let best: ScoreRecord | null = null;
    for (const entry of careerEvents) {
      if (!filter(entry)) continue;
      const points = entry.performance.maxScore;
      if (points === null) continue;
      const candidate: ScoreRecord = {
        points,
        // The per-event maximum is published penalties-included only; the
        // penalty-free equivalent is not broken out, so it is left equal rather
        // than invented.
        pointsNoPenalty: points,
        penaltyPoints: 0,
        season: entry.summary.season,
        eventCode: entry.summary.code,
        eventName: entry.summary.name,
        eventPlace: [entry.summary.city, entry.summary.country].filter(Boolean).join(', ') || null,
        eventDate: entry.summary.startDate,
        matchNumber: 0,
        level: null,
        alliance: 'red',
        teams: [teamNumber],
        byUs: true,
        weWereThere: true,
      };
      if (!best || candidate.points > best.points) best = candidate;
    }
    return best;
  };

  const teamSeasonBest = fromCareer((entry) => entry.summary.season === season);
  const teamAllTimeBest = fromCareer(() => true);

  if (!records) {
    return {
      season,
      regionCode,
      regionLabel: regionCode,
      teamEventBest: eventBest.scoreboard,
      teamEventBestEarned: eventBest.earned,
      teamSeasonBest,
      teamAllTimeBest,
      regional: null,
      regionalWithPenalties: null,
      regionalTop: [],
      world: null,
      worldWithPenalties: null,
    };
  }

  const toAlliance = (value: string | undefined | null): AllianceColor => (value?.toLowerCase() === 'blue' ? 'blue' : 'red');

  const regionalTop = records.regional
    .map((row) => recordFromScoutMatch(row.match, toAlliance(row.alliance), teamNumber))
    .filter((row): row is ScoreRecord => row !== null);

  return {
    season,
    regionCode,
    regionLabel: regionCode,
    teamEventBest: eventBest.scoreboard,
    teamEventBestEarned: eventBest.earned,
    teamSeasonBest,
    teamAllTimeBest,
    regional: regionalTop[0] ?? null,
    regionalWithPenalties: records.regionalWithPenalties
      ? recordFromScoutMatch(
          records.regionalWithPenalties.match,
          toAlliance(records.regionalWithPenalties.alliance),
          teamNumber,
        )
      : null,
    regionalTop,
    world: records.world ? recordFromScoutMatch(records.world, strongerAlliance(records.world, false), teamNumber) : null,
    worldWithPenalties: records.worldWithPenalties
      ? recordFromScoutMatch(records.worldWithPenalties, strongerAlliance(records.worldWithPenalties, true), teamNumber)
      : null,
  };
}
