import type { EventTeamRow } from './event';
import type { AllianceSelectionRow } from './types';

/**
 * Who to pick next, for a team standing at alliance selection.
 *
 * Ranks the rest of the field by the same npOPR the whole site ranks by, then
 * flags a candidate's auto or teleop when it is both strong on its own and
 * stronger than the asking team's -- the one thing a plain OPR sort does not
 * say: whether a high number also plugs a specific hole.
 */

export interface AlliancePickCandidate {
  teamNumber: number;
  name: string | null;
  rank: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  record: { wins: number; losses: number; ties: number };
  /** Why this team in particular, beyond "next best OPR" -- empty when there isn't one. */
  fit: 'auto' | 'tele' | null;
  /**
   * Whether the qual rank matches what this team earns on its own.
   *
   * A good rank comes from the team's own matches *and* its partners'; OPR is
   * solved per team and does not care who it played next to. Ranking well
   * above where its own OPR would place it means the partners did the work --
   * the opposite means the record undersells a team that is actually strong.
   */
  recordNote: 'carried' | 'underrated' | null;
}

/** The value a quarter of the field, sorted best-first, already beats. */
function topQuartile(values: number[]): number {
  if (values.length === 0) return Infinity;
  const sorted = [...values].sort((a, b) => b - a);
  return sorted[Math.max(0, Math.floor(sorted.length / 4) - 1)];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function rankAlliancePicks(
  teams: EventTeamRow[],
  yourTeam: number,
  alliances: AllianceSelectionRow[],
  limit = 8,
): AlliancePickCandidate[] {
  /** Teams already on an alliance -- captain, pick or backup -- are spoken for. */
  const taken = new Set<number>();
  for (const alliance of alliances) {
    if (alliance.captain !== null) taken.add(alliance.captain);
    if (alliance.backup !== null) taken.add(alliance.backup);
    for (const pick of alliance.picks) taken.add(pick);
  }

  const you = teams.find((team) => team.teamNumber === yourTeam) ?? null;
  const autos = teams.map((team) => team.autoOpr).filter((value): value is number => value !== null);
  const teles = teams.map((team) => team.teleOpr).filter((value): value is number => value !== null);
  const autoBar = topQuartile(autos);
  const teleBar = topQuartile(teles);
  const yourAuto = you?.autoOpr ?? median(autos);
  const yourTele = you?.teleOpr ?? median(teles);

  /** Where each team sits in the field by OPR alone -- the "on your own" rank. */
  const byOpr = [...teams]
    .filter((team) => team.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0));
  const oprRank = new Map<number, number>(byOpr.map((team, index) => [team.teamNumber, index + 1]));
  // A small field moves a rank or two on noise alone; the gap has to be a real fraction of it.
  const gapToFlag = Math.max(3, Math.round(byOpr.length / 6));

  return teams
    .filter((team) => team.teamNumber !== yourTeam && !taken.has(team.teamNumber))
    .sort((a, b) => (b.opr ?? -Infinity) - (a.opr ?? -Infinity) || (a.rank ?? 9999) - (b.rank ?? 9999))
    .slice(0, limit)
    .map((team) => {
      const strongAuto = team.autoOpr !== null && team.autoOpr >= autoBar && team.autoOpr > yourAuto;
      const strongTele = team.teleOpr !== null && team.teleOpr >= teleBar && team.teleOpr > yourTele;
      // Auto is the scarcer skill at most events -- when a team flags both, say auto.
      const fit = strongAuto ? 'auto' : strongTele ? 'tele' : null;

      const ownRank = oprRank.get(team.teamNumber) ?? null;
      const recordNote =
        team.rank === null || ownRank === null
          ? null
          : team.rank <= ownRank - gapToFlag
            ? 'carried'
            : ownRank <= team.rank - gapToFlag
              ? 'underrated'
              : null;

      return {
        teamNumber: team.teamNumber,
        name: team.name,
        rank: team.rank,
        opr: team.opr,
        autoOpr: team.autoOpr,
        teleOpr: team.teleOpr,
        record: { wins: team.wins, losses: team.losses, ties: team.ties },
        fit,
        recordNote,
      };
    });
}
