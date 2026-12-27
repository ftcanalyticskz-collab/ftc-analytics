import { loadSeasonEvents } from './eventList';
import { cached } from './cache';
import * as events from './providers/ftcEvents';
import { config } from './config';
import { oprFromMatches, spreadFromMatches } from './eventAnalytics';
import {
  loadAlliances,
  loadMatches,
  loadRankings,
  newSyncStats,
  officialEventSummary,
  toTeamMatchViews,
} from './sync';
import type { AllianceSelectionRow, AwardRow, EventSummary, MatchRecord, RankingRow } from './types';

/**
 * Event page data.
 *
 * Team-agnostic on purpose: an event page belongs to the event, not to whoever
 * happened to search for it, so nothing here is scored from one team's seat.
 */

export interface EventTeamRow {
  teamNumber: number;
  name: string | null;
  city: string | null;
  country: string | null;
  rank: number | null;
  rankingPoints: number;
  wins: number;
  losses: number;
  ties: number;
  matchesPlayed: number;
  avgScore: number | null;
  maxScore: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
}

export interface EventStatistics {
  teamCount: number;
  matchesPlayed: number;
  matchesScheduled: number;
  avgMatchScore: number | null;
  highestScore: { points: number; pointsNoPenalty: number; matchKey: string; label: string; teams: number[] } | null;
  highestAuto: { points: number; label: string; teams: number[] } | null;
  highestEndgame: { points: number; label: string; teams: number[] } | null;
}

export interface EventPage {
  event: EventSummary;
  teams: EventTeamRow[];
  rankings: RankingRow[];
  matches: MatchRecord[];
  awards: AwardRow[];
  /**
   * Кто с кем собрался в альянсы, по номерам посева.
   *
   * Без этого матчи плей-офф -- просто список из четырёх номеров команд: кто
   * кого выбрал и какой это по счёту альянс, из расписания не видно. Данные
   * есть только у FIRST и только по ключу; без ключа список пустой, и сетка
   * не рисуется -- вместо того чтобы угадываться.
   */
  alliances: AllianceSelectionRow[];
  statistics: EventStatistics;
  warnings: string[];
}

/** Награды турнира -- прямо из официальной записи FIRST. */
async function loadEventAwards(season: number, code: string): Promise<AwardRow[]> {
  const awards = await events.getAwards(season, code).catch(() => []);

  return awards
    .filter((award) => typeof award.teamNumber === 'number')
    .map((award) => ({
      name: award.name,
      teamNumber: award.teamNumber as number,
      // `series` у FIRST -- место судейской награды или кресло в альянсе;
      // разбирает его `awards.ts`, здесь оно просто переносится.
      series: award.series,
      person: award.person,
      source: 'ftc-events' as const,
    }));
}

/** " - Marie Curie Division": a division's name continues the name of its championship. */
export const DIVISION = / - ([^-]+) Division$/;

/**
 * FIRST records every award of a split championship on the championship itself, and none on its divisions.
 * A division gets its own winners and finalists, and the judged awards of its own teams.
 */
async function divisionAwards(season: number, name: string, teams: Set<number>): Promise<AwardRow[]> {
  const division = DIVISION.exec(name)?.[1];
  if (!division) return [];
  const parent = (await loadSeasonEvents(season).catch(() => [])).find((event) => event.name === name.replace(DIVISION, ''));
  if (!parent) return [];
  return (await loadEventAwards(season, parent.code)).filter((award) =>
    / Alliance\b/.test(award.name) ? award.name.startsWith(`${division} Division `) : teams.has(award.teamNumber),
  );
}

function computeStatistics(matches: MatchRecord[], teamCount: number): EventStatistics {
  const played = matches.filter((match) => match.played);
  const totals: number[] = [];

  let highest: EventStatistics['highestScore'] = null;
  let bestAuto: EventStatistics['highestAuto'] = null;
  let bestEndgame: EventStatistics['highestEndgame'] = null;

  for (const match of played) {
    for (const side of ['red', 'blue'] as const) {
      const score = match[side];
      if (score.total !== null) totals.push(score.total);

      const teams = match.participants.filter((p) => p.alliance === side).map((p) => p.teamNumber);

      if (score.total !== null && (!highest || score.total > highest.points)) {
        highest = {
          points: score.total,
          pointsNoPenalty: score.totalNoPenalty ?? score.total,
          matchKey: match.key,
          label: match.label,
          teams,
        };
      }
      if (score.auto !== null && (!bestAuto || score.auto > bestAuto.points)) {
        bestAuto = { points: score.auto, label: match.label, teams };
      }
      if (score.endgame !== null && (!bestEndgame || score.endgame > bestEndgame.points)) {
        bestEndgame = { points: score.endgame, label: match.label, teams };
      }
    }
  }

  return {
    teamCount,
    matchesPlayed: played.length,
    matchesScheduled: matches.length,
    avgMatchScore: totals.length ? totals.reduce((sum, value) => sum + value, 0) / totals.length : null,
    highestScore: highest,
    highestAuto: bestAuto,
    highestEndgame: bestEndgame,
  };
}

export async function getEventPage(season: number, code: string): Promise<EventPage | null> {
  return cached(`event:${season}:${code}`, config.ttl.live, async () => {
    const stats = newSyncStats();

    /**
     * A provider error here means the event cannot be shown at all -- an
     * unknown season answers 400, a wrong code answers 404 -- so it resolves to
     * null and the route renders not-found instead of a 500.
     */
    const event = await officialEventSummary(stats, season, code).catch(() => null);
    if (!event) return null;

    const ownAwards = await loadEventAwards(season, code);

    const [rankings, matches, alliances] = await Promise.all([
      loadRankings(stats, season, code),
      loadMatches(stats, season, code),
      loadAlliances(stats, season, code),
    ]);

    /**
     * OPR и разброс считаются из этих же матчей, а не запрашиваются у
     * стороннего сайта. Поэтому они есть ровно тогда, когда есть результаты,
     * и ровно за те матчи, что опубликовал FIRST.
     */
    const opr = oprFromMatches(matches);
    const spread = spreadFromMatches(matches);

    // FIRST can send a ranking of zeros days before the first match is even scheduled (CNGUQ1): that is a sign-up list, not a ranking.
    const teams: EventTeamRow[] = rankings.length && (matches.length || rankings.some((row) => row.matchesPlayed > 0))
      ? (() => {
          const fromRankings = rankings.map((ranking) => {
            const o = opr.get(ranking.teamNumber);
            const s = spread.get(ranking.teamNumber);

            return {
              teamNumber: ranking.teamNumber,
              name: ranking.teamName,
              city: null,
              country: null,
              rank: ranking.rank,
              rankingPoints: ranking.rankingPoints,
              wins: ranking.record.wins,
              losses: ranking.record.losses,
              ties: ranking.record.ties,
              matchesPlayed: ranking.matchesPlayed,
              // Официальный `qualAverage` в этом сезоне приходит нулём, поэтому
              // ноль считается отсутствием: средний счёт тогда берётся из матчей.
              avgScore: ranking.avgScore || s?.avgScore || null,
              maxScore: s?.maxScore ?? null,
              opr: o?.npOpr ?? null,
              autoOpr: o?.autoOpr ?? null,
              teleOpr: o?.teleOpr ?? null,
              endgameOpr: o?.endgameOpr ?? null,
            };
          });

          /**
           * FIRST's own /rankings can lag its own /matches mid-event: a team
           * substituted in (or simply not yet folded into the standings
           * refresh) shows up with real results on this same event's
           * schedule while being entirely absent from the rankings feed --
           * seen live on a league meet where 5 teams had played matches here
           * but no ranking row at all. Any team with a result in `matches`
           * that `rankings` skipped gets a row built straight from those
           * matches instead of silently vanishing from its own event.
           */
          const known = new Set(fromRankings.map((row) => row.teamNumber));
          const scheduled = new Set<number>();
          for (const match of matches) {
            for (const participant of match.participants) scheduled.add(participant.teamNumber);
          }
          const orphanNumbers = new Set([...scheduled].filter((teamNumber) => !known.has(teamNumber)));

          /**
           * The opposite problem, seen on the same event: rankings can also
           * carry a team that was never actually scheduled here at all --
           * five zero-stat ghost rows (0-0-0, no OPR) that don't appear in a
           * single match, officially or on FTC Scout's own mirror. A ranking
           * row this stale is worse than no row: it crowds out a real
           * result-bearing team in a fixed-size list and reads as "0-0-0,
           * still hasn't played" when the team simply isn't at this event.
           * Rankings is trusted for a team's actual stats, never for whether
           * it's playing here -- that's `matches`, same as above.
           */
          const played = fromRankings.filter(
            (row) => row.matchesPlayed > 0 || scheduled.has(row.teamNumber),
          );

          const orphans = [...orphanNumbers].map((teamNumber) => {
            const views = toTeamMatchViews(matches, teamNumber);
            const played = views.filter((view) => view.match.played);
            const o = opr.get(teamNumber);
            const s = spread.get(teamNumber);
            const name = matches
              .flatMap((match) => match.participants)
              .find((participant) => participant.teamNumber === teamNumber)?.teamName ?? null;

            return {
              teamNumber,
              name,
              city: null,
              country: null,
              rank: null,
              rankingPoints: 0,
              wins: played.filter((view) => view.outcome === 'win').length,
              losses: played.filter((view) => view.outcome === 'loss').length,
              ties: played.filter((view) => view.outcome === 'tie').length,
              matchesPlayed: played.length,
              avgScore: s?.avgScore ?? null,
              maxScore: s?.maxScore ?? null,
              opr: o?.npOpr ?? null,
              autoOpr: o?.autoOpr ?? null,
              teleOpr: o?.teleOpr ?? null,
              endgameOpr: o?.endgameOpr ?? null,
            };
          });

          /**
           * Orphans have no official rank to slot by, and comparing their OPR
           * against another team's *rank number* doesn't work -- rank is RP
           * order, not an OPR order, so a team ranked #3 on RP can still have
           * a lower OPR than an orphan (seen live: Homosapiens at 108.8 OPR
           * landed below Harambe, officially #3 but only 72.5 OPR). An
           * orphan is instead inserted into the official, already-correctly-
           * ordered list at the one place its OPR actually belongs: right
           * before the first ranked row whose own OPR it beats.
           */
          const merged: EventTeamRow[] = [...played].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
          for (const orphan of orphans) {
            const at = merged.findIndex((row) => (row.opr ?? -Infinity) < (orphan.opr ?? -Infinity));
            if (at === -1) merged.push(orphan);
            else merged.splice(at, 0, orphan);
          }
          return merged;
        })()
      : // До первого матча у FIRST нет /rankings -- турнир ещё не начался, но
        // список заявленных команд (/teams?eventCode=) у них уже есть.
        // Без этого запасного пути вкладка показывала "No teams listed" весь
        // период регистрации, хотя сам FIRST уже знал все команды турнира.
        (await events.getEventTeams(season, code).catch(() => []))
          .map((team) => ({
            teamNumber: team.teamNumber,
            name: team.nameShort,
            city: team.city,
            country: team.country,
            rank: null,
            rankingPoints: 0,
            wins: 0,
            losses: 0,
            ties: 0,
            matchesPlayed: 0,
            avgScore: null,
            maxScore: null,
            opr: null,
            autoOpr: null,
            teleOpr: null,
            endgameOpr: null,
          }))
          .sort((a, b) => a.teamNumber - b.teamNumber);

    const awards = ownAwards.length ? ownAwards : await divisionAwards(season, event.name, new Set(teams.map((team) => team.teamNumber)));

    return {
      event,
      teams,
      rankings,
      matches,
      awards,
      alliances,
      statistics: computeStatistics(matches, teams.length || rankings.length),
      warnings: [...new Set(stats.warnings)],
    };
  }, (page) => (page?.event.endDate && Date.now() - Date.parse(page.event.endDate) > 3 * 864e5 ? 3600 : config.ttl.live), 60); // over for three days: an hour; live: 25 s
}

/** One match, for the match page. */
export async function getMatch(season: number, code: string, matchKey: string): Promise<{ page: EventPage; match: MatchRecord } | null> {
  const page = await getEventPage(season, code);
  if (!page) return null;
  const match = page.matches.find((entry) => entry.key === matchKey);
  return match ? { page, match } : null;
}
