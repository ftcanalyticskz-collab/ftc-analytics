import { cached } from './cache';
import { config } from './config';
import { getTeamEvolution, type SeasonEvolution } from './evolution';

/**
 * One season, as a report.
 *
 * The evolution dashboard answers "how has this team changed"; this answers
 * "how did this one season go" in the detail you would put on a card and send
 * to someone: the standing, the record, the best event, who the team played
 * best with, and how its scoring moved across the season.
 *
 * The partner figures are the part no ranking shows. They come from the team's
 * own matches: who it shared an alliance with, how often, and what those
 * alliances scored -- so "best partner" means the pairing that actually scored
 * most, not the strongest team it happened to stand next to.
 */

export interface RecapEvent {
  code: string;
  name: string | null;
  date: string | null;
  rank: number | null;
  opr: number | null;
  points: number | null;
  wins: number;
  losses: number;
  ties: number;
}

export interface RecapPartner {
  teamNumber: number;
  name: string | null;
  matches: number;
  wins: number;
  /** Average penalty-free alliance score when paired with this team. */
  averageScore: number | null;
  /** The best single alliance score the pair put up. */
  bestScore: number | null;
}

export interface RecapPoint {
  eventCode: string;
  date: string | null;
  opr: number | null;
}

export interface SeasonRecap {
  teamNumber: number;
  name: string | null;
  country: string | null;
  state: string | null;
  season: number;
  competed: boolean;
  stats: SeasonEvolution | null;
  events: RecapEvent[];
  /** The event where the team's OPR was highest. */
  bestEvent: RecapEvent | null;
  /** The pairing with the highest average alliance score. */
  bestPartner: RecapPartner | null;
  /** The partner seen most often. */
  mostPlayedWith: RecapPartner | null;
  /** Total penalty-free points the team's alliances scored. */
  totalPoints: number | null;
  /** The best single alliance score of the season. */
  bestMatch: number | null;
  progression: RecapPoint[];
}

interface RawMatch {
  match: {
    eventCode: string;
    scores?: {
      red?: { totalPointsNp: number } | null;
      blue?: { totalPointsNp: number } | null;
    } | null;
    teams: { teamNumber: number; alliance: 'Red' | 'Blue'; team?: { name: string | null } | null }[];
  };
}

interface RawEvent {
  eventCode: string;
  event?: { name: string | null; start: string | null } | null;
  stats?: {
    rank?: number | null;
    wins?: number;
    losses?: number;
    ties?: number;
    opr?: { totalPointsNp?: number | null } | null;
    tot?: { totalPointsNp?: number | null } | null;
  } | null;
}

/** The 2020 and 2021 seasons were split into traditional and remote play. */
function statsFragment(season: number): string {
  if (season === 2020 || season === 2021) {
    return `... on TeamEventStats${season}Trad { rank wins losses ties opr { totalPointsNp } tot { totalPointsNp } }
            ... on TeamEventStats${season}Remote { rank opr { totalPointsNp } tot { totalPointsNp } }`;
  }
  return `... on TeamEventStats${season} { rank wins losses ties opr { totalPointsNp } tot { totalPointsNp } }`;
}

export async function getSeasonRecap(teamNumber: number, season: number): Promise<SeasonRecap | null> {
  if (!Number.isInteger(teamNumber) || teamNumber < 1) return null;

  return cached(`recap:${teamNumber}:${season}`, config.ttl.static, async () => {
    // The season's standing comes from the history, which is already cached, so
    // a recap after a profile view costs one request rather than two.
    const evolution = await getTeamEvolution(teamNumber);
    if (!evolution) return null;

    const stats = evolution.seasons.find((row) => row.season === season) ?? null;

    const query = `{
      teamByNumber(number: ${teamNumber}) {
        matches(season: ${season}) { match {
          eventCode
          scores { ... on MatchScores${season} { red { totalPointsNp } blue { totalPointsNp } } }
          teams { teamNumber alliance team { name } }
        } }
        events(season: ${season}) {
          eventCode
          event { name start }
          stats { ${statsFragment(season)} }
        }
      }
    }`;

    let matches: RawMatch[] = [];
    let events: RawEvent[] = [];

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query }),
        cache: 'no-store',
      } as RequestInit);

      if (response.ok) {
        const json = (await response.json()) as {
          data?: { teamByNumber?: { matches?: RawMatch[]; events?: RawEvent[] } | null };
        };
        matches = json.data?.teamByNumber?.matches ?? [];
        events = json.data?.teamByNumber?.events ?? [];
      }
    } catch {
      // The standing above still stands on its own; the detail is what is lost.
    }

    const recapEvents: RecapEvent[] = events.map((entry) => ({
      code: entry.eventCode,
      name: entry.event?.name ?? null,
      date: entry.event?.start ?? null,
      rank: entry.stats?.rank ?? null,
      opr: entry.stats?.opr?.totalPointsNp ?? null,
      points: entry.stats?.tot?.totalPointsNp ?? null,
      wins: entry.stats?.wins ?? 0,
      losses: entry.stats?.losses ?? 0,
      ties: entry.stats?.ties ?? 0,
    }));

    // Partners, from the matches themselves.
    const partners = new Map<number, { name: string | null; scores: number[]; wins: number }>();
    let totalPoints = 0;
    let scored = 0;
    let bestMatch: number | null = null;

    for (const entry of matches) {
      const seat = entry.match.teams.find((team) => team.teamNumber === teamNumber);
      if (!seat) continue;

      const ours = seat.alliance === 'Red' ? entry.match.scores?.red : entry.match.scores?.blue;
      const theirs = seat.alliance === 'Red' ? entry.match.scores?.blue : entry.match.scores?.red;
      const value = ours?.totalPointsNp ?? null;

      if (typeof value === 'number') {
        totalPoints += value;
        scored += 1;
        if (bestMatch === null || value > bestMatch) bestMatch = value;
      }

      const won = typeof value === 'number' && typeof theirs?.totalPointsNp === 'number' && value > theirs.totalPointsNp;

      for (const mate of entry.match.teams) {
        if (mate.alliance !== seat.alliance || mate.teamNumber === teamNumber) continue;
        const found = partners.get(mate.teamNumber) ?? { name: mate.team?.name ?? null, scores: [], wins: 0 };
        if (typeof value === 'number') found.scores.push(value);
        if (won) found.wins += 1;
        partners.set(mate.teamNumber, found);
      }
    }

    const partnerRows: RecapPartner[] = [...partners.entries()].map(([number, found]) => ({
      teamNumber: number,
      name: found.name,
      matches: found.scores.length,
      wins: found.wins,
      averageScore:
        found.scores.length > 0 ? found.scores.reduce((sum, value) => sum + value, 0) / found.scores.length : null,
      bestScore: found.scores.length > 0 ? Math.max(...found.scores) : null,
    }));

    const bestEvent = recapEvents.reduce<RecapEvent | null>(
      (found, event) => (!found || (event.opr ?? 0) > (found.opr ?? 0) ? event : found),
      null,
    );

    return {
      teamNumber,
      name: evolution.name,
      country: evolution.country,
      state: evolution.state,
      season,
      competed: Boolean(stats?.competed),
      stats,
      events: recapEvents,
      bestEvent,
      bestPartner: [...partnerRows].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))[0] ?? null,
      mostPlayedWith: [...partnerRows].sort((a, b) => b.matches - a.matches)[0] ?? null,
      totalPoints: scored > 0 ? totalPoints : null,
      bestMatch,
      // The season's shape, event by event, in the order they happened.
      progression: [...recapEvents]
        .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
        .map((event) => ({ eventCode: event.code, date: event.date, opr: event.opr })),
    };
  });
}
