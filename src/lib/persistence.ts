import type { PrismaClient } from '@prisma/client';
import { persist } from './db';
import type {
  AllianceAnalysis,
  AllianceSelectionRow,
  AwardRow,
  CoachPlan,
  EventSummary,
  MatchLevel,
  MatchPrediction,
  MatchRecord,
  PlayoffOutlook,
  RankingRow,
  TeamDossier,
  TeamMatchView,
} from './types';

/**
 * Writes the unified database.
 *
 * The orchestrator assembles a provider snapshot on every cache miss; this
 * module lands that snapshot in PostgreSQL so the official record, the
 * analytics and the derived intelligence are all queryable afterwards. Rows are
 * fully derived from the providers, so event-scoped tables are replaced rather
 * than diffed -- a snapshot is authoritative for the event it describes.
 *
 * Every write is wrapped by `persist`, which swallows failures: losing
 * persistence must never take down a dashboard a drive team is reading between
 * matches.
 */

const LEVEL: Record<MatchLevel, 'QUALIFICATION' | 'PLAYOFF' | 'FINAL' | 'PRACTICE'> = {
  qualification: 'QUALIFICATION',
  playoff: 'PLAYOFF',
  final: 'FINAL',
  practice: 'PRACTICE',
};

/**
 * Team rows are the parent of almost every other table, so they have to exist
 * before anything team-scoped is written. Opponent and partner analytics are
 * fetched for teams the app has never stored, which is exactly the case that
 * would otherwise fail a foreign-key check.
 */
export async function ensureTeams(db: PrismaClient, teams: { number: number; name?: string | null }[]): Promise<void> {
  const unique = new Map<number, string>();
  for (const team of teams) {
    if (!Number.isFinite(team.number)) continue;
    const existing = unique.get(team.number);
    // Prefer a real name over the placeholder if both turn up in one batch.
    if (!existing || existing.startsWith('Team ')) unique.set(team.number, team.name || `Team ${team.number}`);
  }
  if (unique.size === 0) return;

  await db.team.createMany({
    data: [...unique.entries()].map(([number, name]) => ({ number, name })),
    skipDuplicates: true,
  });
}

/** Standalone helper for the sync layer, which writes analytics per team. */
export async function ensureTeam(teamNumber: number, name?: string | null): Promise<void> {
  await persist('ensureTeam', (db) => ensureTeams(db, [{ number: teamNumber, name }]));
}

export async function upsertEvent(db: PrismaClient, event: EventSummary): Promise<string> {
  const data = {
    name: event.name,
    type: event.type,
    regionCode: event.regionCode,
    venue: event.venue,
    address: event.address,
    city: event.city,
    state: event.state,
    country: event.country,
    timezone: event.timezone,
    startDate: event.startDate ? new Date(`${event.startDate}T00:00:00Z`) : null,
    endDate: event.endDate ? new Date(`${event.endDate}T00:00:00Z`) : null,
    started: event.started,
    ongoing: event.ongoing,
    finished: event.finished,
    remote: event.remote,
    fieldCount: event.fieldCount,
    liveStream: event.liveStream,
    source: event.source === 'ftc-events' ? ('FTC_EVENTS' as const) : ('FTC_SCOUT' as const),
  };

  const row = await db.event.upsert({
    where: { season_code: { season: event.season, code: event.code } },
    create: { season: event.season, code: event.code, ...data },
    update: { ...data, syncedAt: new Date() },
    select: { id: true },
  });

  return row.id;
}

export interface EventSnapshot {
  event: EventSummary;
  rankings: RankingRow[];
  matches: MatchRecord[];
  awards: AwardRow[];
  alliances: AllianceSelectionRow[];
  /** Our team, plus every team scouted at this event. */
  dossiers: TeamDossier[];
  ourTeam: number;
  ourMatches: TeamMatchView[];
  playoff: PlayoffOutlook | null;
  /** Derived intelligence for the focused match, when there is one. */
  nextMatch: {
    matchKey: string;
    prediction: MatchPrediction;
    coach: CoachPlan;
    ourAlliance: AllianceAnalysis;
    theirAlliance: AllianceAnalysis;
    biggestThreat: number | null;
  } | null;
}

/**
 * Persist one assembled snapshot. Runs as a single transaction so a dashboard
 * read never sees an event half-written, and so a failure rolls back cleanly
 * instead of leaving orphaned matches behind.
 */
export async function persistSnapshot(snapshot: EventSnapshot): Promise<{ eventId: string } | null> {
  return persist('snapshot', async (db) => {
    const { event, rankings, matches, awards, alliances, dossiers, ourTeam, ourMatches, playoff } = snapshot;

    // Every team number this snapshot is about to reference.
    const teamNames = new Map<number, string | null>();
    for (const row of rankings) teamNames.set(row.teamNumber, row.teamName);
    for (const match of matches) {
      for (const participant of match.participants) {
        if (!teamNames.has(participant.teamNumber)) teamNames.set(participant.teamNumber, participant.teamName);
      }
    }
    for (const dossier of dossiers) teamNames.set(dossier.teamNumber, dossier.teamName);
    for (const alliance of alliances) {
      for (const member of [alliance.captain, alliance.backup, ...alliance.picks]) {
        if (member && !teamNames.has(member)) teamNames.set(member, null);
      }
    }
    teamNames.set(ourTeam, teamNames.get(ourTeam) ?? null);

    const eventId = await db.$transaction(
      async (tx) => {
        await ensureTeams(tx as PrismaClient, [...teamNames.entries()].map(([number, name]) => ({ number, name })));

        const id = await upsertEvent(tx as PrismaClient, event);

        // --- Official record ------------------------------------------------
        // Replaced wholesale: the provider snapshot is authoritative, and a
        // team can legitimately disappear from a schedule (withdrawal, merged
        // division), which a pure upsert would never clean up.
        await tx.ranking.deleteMany({ where: { eventId: id } });
        if (rankings.length > 0) {
          await tx.ranking.createMany({
            data: rankings.map((row) => ({
              eventId: id,
              teamNumber: row.teamNumber,
              rank: row.rank,
              rankingPoints: row.rankingPoints,
              tieBreaker1: row.tieBreaker1,
              tieBreaker2: row.tieBreaker2,
              wins: row.record.wins,
              losses: row.record.losses,
              ties: row.record.ties,
              dq: row.dq,
              matchesPlayed: row.matchesPlayed,
              avgScore: row.avgScore,
              source: row.source === 'ftc-events' ? 'FTC_EVENTS' : 'FTC_SCOUT',
            })),
          });
        }

        /**
         * Matches are upserted, not replaced: a match row is the parent of its
         * win_prediction and match_analysis, so deleting and recreating the
         * schedule on every sync would throw away every prediction the engine
         * has ever stored and leave those tables able to hold only the
         * currently-focused match.
         */
        for (const match of matches) {
          const matchData = {
              description: match.label,
              field: match.field,
              scheduledAt: match.scheduledAt ? new Date(match.scheduledAt) : null,
              actualStart: match.actualStart ? new Date(match.actualStart) : null,
              played: match.played,
              redScore: round(match.red.total),
              blueScore: round(match.blue.total),
              redScoreNoPen: round(match.red.totalNoPenalty),
              blueScoreNoPen: round(match.blue.totalNoPenalty),
              redAuto: round(match.red.auto),
              blueAuto: round(match.blue.auto),
              redTeleOp: round(match.red.teleop),
              blueTeleOp: round(match.blue.teleop),
              redEndgame: round(match.red.endgame),
              blueEndgame: round(match.blue.endgame),
              redPenalty: round(match.red.penalty),
              bluePenalty: round(match.blue.penalty),
              redRp: match.red.rankingPoints,
              blueRp: match.blue.rankingPoints,
              source: match.source === 'ftc-events' ? ('FTC_EVENTS' as const) : ('FTC_SCOUT' as const),
          };

          const identity = {
            eventId: id,
            level: LEVEL[match.level],
            matchNumber: match.matchNumber,
            series: match.series,
          };

          const created = await tx.match.upsert({
            where: { eventId_level_matchNumber_series: identity },
            create: { ...identity, ...matchData },
            update: { ...matchData, syncedAt: new Date() },
            select: { id: true },
          });

          // The line-up can legitimately change (surrogate, no-show, backup
          // robot), so the roster is replaced while the match row survives.
          await tx.matchTeam.deleteMany({ where: { matchId: created.id } });
          await tx.matchTeam.createMany({
            data: match.participants.map((participant) => ({
              matchId: created.id,
              teamNumber: participant.teamNumber,
              alliance: participant.alliance === 'red' ? ('RED' as const) : ('BLUE' as const),
              station: participant.station,
              surrogate: participant.surrogate,
              noShow: participant.noShow,
              dq: participant.dq,
            })),
          });

          // --- Derived match intelligence, for the focused match only --------
          if (snapshot.nextMatch && snapshot.nextMatch.matchKey === match.key) {
            const { prediction, coach, biggestThreat } = snapshot.nextMatch;
            const ourView = ourMatches.find((view) => view.match.key === match.key);

            const predictionData = {
                redWinChance: prediction.redWinChance,
                blueWinChance: prediction.blueWinChance,
                tieChance: prediction.tieChance,
                expectedRed: prediction.expectedRed,
                expectedBlue: prediction.expectedBlue,
                margin: prediction.margin,
                confidence: prediction.confidence,
                explanation: prediction.explanation,
                factors: prediction.factors as unknown as object,
            };

            await tx.winPrediction.upsert({
              where: { matchId: created.id },
              create: { matchId: created.id, ...predictionData },
              update: predictionData,
            });

            const analysisData = {
                rankingImpact: ourView?.rankingImpact ?? null,
                keyOpponent: biggestThreat,
                biggestThreat,
                objectives: coach.objectives,
                autoPlan: coach.autoPlan.join('\n') || null,
                teleopPlan: coach.teleopPlan.join('\n') || null,
                defensePlan: coach.defensePlan.join('\n') || null,
                endgamePlan: coach.endgamePlan.join('\n') || null,
                counterStrategy: coach.counterStrategies.map((entry) => `${entry.target}: ${entry.strategy}`),
                notes: { headline: coach.headline, roles: coach.roles, risks: coach.risks } as unknown as object,
            };

            await tx.matchAnalysis.upsert({
              where: { matchId: created.id },
              create: { matchId: created.id, ...analysisData },
              update: analysisData,
            });
          }
        }

        await tx.award.deleteMany({ where: { eventId: id } });
        if (awards.length > 0) {
          await tx.award.createMany({
            data: awards.map((award) => ({
              eventId: id,
              teamNumber: award.teamNumber,
              name: award.name,
              series: award.series,
              person: award.person,
            })),
            skipDuplicates: true,
          });
        }

        // --- Derived alliance analysis for the focused match -----------------
        if (snapshot.nextMatch) {
          await tx.allianceAnalysis.deleteMany({ where: { eventId: id, matchKey: snapshot.nextMatch.matchKey } });
          for (const analysis of [snapshot.nextMatch.ourAlliance, snapshot.nextMatch.theirAlliance]) {
            await tx.allianceAnalysis.create({
              data: {
                eventId: id,
                matchKey: snapshot.nextMatch.matchKey,
                alliance: analysis.alliance === 'red' ? 'RED' : 'BLUE',
                teams: analysis.teams,
                powerScore: analysis.powerScore,
                synergy: analysis.synergy,
                avgEpa: analysis.avgEpa,
                avgReliability: analysis.avgReliability,
                avgScore: analysis.avgScore,
                strongestTeam: analysis.strongestTeam,
                weakestTeam: analysis.weakestTeam,
                bestAutoTeam: analysis.bestAutoTeam,
                bestEndgameTeam: analysis.bestEndgameTeam,
                mostReliableTeam: analysis.mostReliableTeam,
                detail: { expectedScore: analysis.expectedScore, notes: analysis.notes } as unknown as object,
              },
            });
          }
        }

        // --- Our result at this event ---------------------------------------
        const ourAlliance = alliances.find(
          (alliance) =>
            alliance.captain === ourTeam || alliance.picks.includes(ourTeam) || alliance.backup === ourTeam,
        );
        const ourQuals = ourMatches.filter((view) => view.match.level === 'qualification');
        const ourPlayoffs = ourMatches.filter((view) => view.match.level !== 'qualification');
        const ourRank = rankings.find((row) => row.teamNumber === ourTeam)?.rank ?? null;

        const resultData = {
          finalRank: ourRank,
          qualRecord: recordString(ourQuals),
          playoffRecord: ourPlayoffs.length ? recordString(ourPlayoffs) : null,
          allianceNumber: ourAlliance?.number ?? null,
          allianceRole: ourAlliance
            ? ourAlliance.captain === ourTeam
              ? 'Captain'
              : ourAlliance.backup === ourTeam
                ? 'Backup'
                : `Pick ${ourAlliance.picks.indexOf(ourTeam) + 1}`
            : null,
          allianceSelected: Boolean(ourAlliance),
          reachedPlayoffs: ourPlayoffs.length > 0 || Boolean(ourAlliance),
          playoffFinish: playoff && event.finished ? (playoff.winProbability === 1 ? 'Winner' : playoff.finalistProbability === 1 ? 'Finalist' : 'Eliminated') : null,
          won: playoff?.winProbability === 1 && event.finished,
        };

        await tx.eventResult.upsert({
          where: { eventId_teamNumber: { eventId: id, teamNumber: ourTeam } },
          create: { eventId: id, teamNumber: ourTeam, ...resultData },
          update: { ...resultData, syncedAt: new Date() },
        });

        // --- Dossiers for every scouted team --------------------------------
        for (const dossier of dossiers) {
          const dossierData = {
            powerScore: dossier.power.score,
            tier: dossier.power.tier,
            threatLevel: dossier.threat,
            strengths: dossier.strengths,
            weaknesses: dossier.weaknesses,
            risks: [] as string[],
            recentForm: { value: dossier.recentForm, points: dossier.form } as unknown as object,
            payload: dossier as unknown as object,
          };

          await tx.teamDossier.upsert({
            where: {
              teamNumber_season_eventCode: { teamNumber: dossier.teamNumber, season: event.season, eventCode: event.code },
            },
            create: { teamNumber: dossier.teamNumber, season: event.season, eventCode: event.code, ...dossierData },
            update: dossierData,
          });

          // Event-scoped analytics, kept apart from the season-wide row.
          const statData = {
            opr: dossier.analytics.opr,
            autoOpr: dossier.analytics.autoOpr,
            teleOpr: dossier.analytics.teleOpr,
            endgameOpr: dossier.analytics.endgameOpr,
            epa: dossier.analytics.epa,
            wins: dossier.record.wins,
            losses: dossier.record.losses,
            ties: dossier.record.ties,
            avgScore: dossier.avgScore,
            maxScore: dossier.maxScore,
            winRate: dossier.winRate,
            reliability: dossier.reliability,
            recentForm: dossier.recentForm,
            powerScore: dossier.power.score,
          };

          await tx.teamStat.upsert({
            where: {
              teamNumber_season_eventCode: { teamNumber: dossier.teamNumber, season: event.season, eventCode: event.code },
            },
            create: { teamNumber: dossier.teamNumber, season: event.season, eventCode: event.code, ...statData },
            update: { ...statData, syncedAt: new Date() },
          });
        }

        // --- Playoff projection ---------------------------------------------
        if (playoff) {
          const playoffData = {
            currentRank: playoff.currentRank,
            projectedRank: playoff.projectedRank,
            bestCaseRank: playoff.bestCaseRank,
            worstCaseRank: playoff.worstCaseRank,
            captainProbability: playoff.captainProbability,
            selectionProbability: playoff.selectionProbability,
            playoffProbability: playoff.playoffProbability,
            finalistProbability: playoff.finalistProbability,
            winProbability: playoff.winProbability,
            simulations: playoff.simulations,
            detail: playoff as unknown as object,
          };

          await tx.playoffPrediction.upsert({
            where: { eventId_teamNumber: { eventId: id, teamNumber: ourTeam } },
            create: { eventId: id, teamNumber: ourTeam, ...playoffData },
            update: playoffData,
          });
        }

        return id;
      },
      // Writing a full event is dozens of statements; the default 5s ceiling is
      // too tight for a championship-sized schedule on a cold connection.
      { timeout: 30_000, maxWait: 10_000 },
    );

    return { eventId };
  });
}

function round(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

function recordString(views: TeamMatchView[]): string {
  const wins = views.filter((view) => view.outcome === 'win').length;
  const losses = views.filter((view) => view.outcome === 'loss').length;
  const ties = views.filter((view) => view.outcome === 'tie').length;
  return `${wins}-${losses}-${ties}`;
}

// ---------------------------------------------------------------------------
// Session preferences
// ---------------------------------------------------------------------------

export interface RecallEntry {
  teamNumber: number;
  season: number | null;
  teamName: string | null;
  driverMode: boolean;
}

/**
 * Remember the team this session last opened, so the landing page can offer to
 * resume instead of asking for the number again. Keyed by the anonymous cookie
 * minted in middleware.
 */
export async function rememberTeam(
  sessionKey: string | undefined,
  teamNumber: number,
  season: number,
  driverMode: boolean,
): Promise<void> {
  if (!sessionKey) return;

  await persist('rememberTeam', async (db) => {
    await ensureTeams(db, [{ number: teamNumber }]);
    const data = { teamNumber, season, driverMode };
    await db.userPreference.upsert({
      where: { sessionKey },
      create: { sessionKey, ...data },
      update: data,
    });
  });
}

/** The team this session last opened, for the landing page's resume chip. */
export async function recallTeam(sessionKey: string | undefined): Promise<RecallEntry | null> {
  if (!sessionKey) return null;

  return persist('recallTeam', async (db) => {
    const row = await db.userPreference.findUnique({
      where: { sessionKey },
      select: { teamNumber: true, season: true, driverMode: true, team: { select: { name: true } } },
    });
    if (!row?.teamNumber) return null;
    return {
      teamNumber: row.teamNumber,
      season: row.season,
      teamName: row.team?.name ?? null,
      driverMode: row.driverMode,
    };
  });
}

// ---------------------------------------------------------------------------
// Watchlist
// ---------------------------------------------------------------------------

/** How many teams one session may follow. Bounded because the Hub loads each. */
export const WATCHLIST_LIMIT = 8;

interface WatchlistSettings {
  watchlist?: number[];
}

/**
 * Teams this session follows.
 *
 * Stored in `user_preferences.settings` as a plain array. The older single
 * `teamNumber` column is still read as a fallback so a session that followed
 * one team before the watchlist existed does not lose it.
 */
/**
 * Сколько ждём базу, прежде чем рисовать страницу без неё.
 *
 * Секунда с небольшим -- это уже заметная пауза, но ещё не поломанная
 * страница. Всё, что дольше, хуже, чем показать список из cookie.
 */
const WATCHLIST_BUDGET_MS = 1200;

export async function getWatchlist(sessionKey: string | undefined): Promise<number[]> {
  return (await findWatchlist(sessionKey, WATCHLIST_BUDGET_MS)) ?? [];
}

/** Список из базы; `null` -- база не ответила за `budget` мс. Это не пустой список: его нельзя ни запоминать, ни записывать поверх. */
export async function findWatchlist(sessionKey: string | undefined, budget = 6000): Promise<number[] | null> {
  if (!sessionKey) return [];
  // Без кэша: он у каждого маршрута свой, и после записи соседний маршрут отдавал прежний список.
  return Promise.race([
    readWatchlistRow(sessionKey),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), budget)),
  ]);
}

async function readWatchlistRow(sessionKey: string): Promise<number[] | null> {
  return persist('getWatchlist', async (db) => {
    const row = await db.userPreference.findUnique({
      where: { sessionKey },
      select: { teamNumber: true, settings: true },
    });
    if (!row) return [];

    const stored = (row.settings as WatchlistSettings | null)?.watchlist;
    if (Array.isArray(stored)) {
      return stored.filter((team): team is number => Number.isInteger(team) && team > 0);
    }

    return row.teamNumber ? [row.teamNumber] : [];
  });
}

export async function setWatchlist(sessionKey: string | undefined, teams: number[]): Promise<number[]> {
  if (!sessionKey) return [];

  const unique = [...new Set(teams.filter((team) => Number.isInteger(team) && team > 0 && team <= 99999))].slice(
    0,
    WATCHLIST_LIMIT,
  );

  await persist('setWatchlist', async (db) => {
    await ensureTeams(db, unique.map((number) => ({ number })));
    const data = {
      // The legacy column keeps pointing at the first entry, so anything still
      // reading it (the landing page's resume chip) keeps working.
      teamNumber: unique[0] ?? null,
      settings: { watchlist: unique } as unknown as object,
    };
    await db.userPreference.upsert({
      where: { sessionKey },
      create: { sessionKey, ...data },
      update: data,
    });
  });

  return unique;
}

export async function addToWatchlist(sessionKey: string | undefined, team: number): Promise<number[]> {
  const current = await getWatchlist(sessionKey);
  if (current.includes(team)) return current;
  return setWatchlist(sessionKey, [...current, team]);
}

export async function removeFromWatchlist(sessionKey: string | undefined, team: number): Promise<number[]> {
  const current = await getWatchlist(sessionKey);
  return setWatchlist(
    sessionKey,
    current.filter((entry) => entry !== team),
  );
}
