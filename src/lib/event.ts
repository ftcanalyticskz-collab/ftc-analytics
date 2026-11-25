import { cached } from './cache';
import { config } from './config';
import * as scout from './providers/ftcScout';
import { normalizeSplit, num } from './season';
import {
  loadAlliances,
  loadEventTeamIdentities,
  loadEventTeams,
  loadMatches,
  loadRankings,
  newSyncStats,
  toEventSummary,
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

/** Awards for one event, read from the analytics provider's team records. */
async function loadEventAwards(season: number, code: string): Promise<AwardRow[]> {
  const query = `
    query EventAwards($season: Int!, $code: String!) {
      eventByCode(season: $season, code: $code) {
        awards { teamNumber type placement personName }
      }
    }
  `;

  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { season, code } }),
      cache: 'no-store',
    } as RequestInit);

    if (!response.ok) return [];
    const json = (await response.json()) as {
      data?: { eventByCode?: { awards?: { teamNumber: number; type: string; placement: number; personName: string | null }[] } | null };
    };

    return (json.data?.eventByCode?.awards ?? []).map((award) => ({
      name: award.type,
      teamNumber: award.teamNumber,
      series: award.placement,
      person: award.personName,
      source: 'ftc-scout' as const,
    }));
  } catch {
    return [];
  }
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
    const detail = await scout.getEvent(season, code).catch(() => null);
    if (!detail) return null;

    const event = toEventSummary(detail);

    const [names, eventTeams, awards] = await Promise.all([
      loadEventTeamIdentities(stats, season, code),
      loadEventTeams(stats, season, code),
      loadEventAwards(season, code),
    ]);

    const [rankings, matches, alliances] = await Promise.all([
      loadRankings(stats, season, code, eventTeams, names),
      loadMatches(stats, season, code, names),
      loadAlliances(stats, season, code),
    ]);

    const rankByTeam = new Map(rankings.map((row) => [row.teamNumber, row]));

    const teams: EventTeamRow[] = eventTeams
      .map((entry) => {
        const s = entry.stats;
        const split = s ? normalizeSplit(s.opr) : null;
        const ranking = rankByTeam.get(entry.teamNumber);

        return {
          teamNumber: entry.teamNumber,
          name: names.get(entry.teamNumber)?.name ?? ranking?.teamName ?? null,
          city: null,
          country: null,
          rank: s?.rank ?? ranking?.rank ?? null,
          rankingPoints: s?.rp ?? ranking?.rankingPoints ?? 0,
          wins: s?.wins ?? ranking?.record.wins ?? 0,
          losses: s?.losses ?? ranking?.record.losses ?? 0,
          ties: s?.ties ?? ranking?.record.ties ?? 0,
          matchesPlayed: s?.qualMatchesPlayed ?? ranking?.matchesPlayed ?? 0,
          avgScore: s ? num(s.avg, 'totalPoints') : ranking?.avgScore ?? null,
          maxScore: s ? num(s.max, 'totalPoints') : null,
          opr: s ? num(s.opr, 'totalPointsNp') ?? num(s.opr, 'totalPoints') : null,
          autoOpr: split?.auto ?? null,
          teleOpr: split?.teleop ?? null,
          endgameOpr: split?.endgame ?? null,
        };
      })
      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.teamNumber - b.teamNumber);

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
  });
}

/** One match, for the match page. */
export async function getMatch(season: number, code: string, matchKey: string): Promise<{ page: EventPage; match: MatchRecord } | null> {
  const page = await getEventPage(season, code);
  if (!page) return null;
  const match = page.matches.find((entry) => entry.key === matchKey);
  return match ? { page, match } : null;
}
