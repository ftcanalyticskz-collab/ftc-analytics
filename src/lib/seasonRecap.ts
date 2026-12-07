import { cached } from './cache';
import { config } from './config';
import { countryCode } from './flags';
import { getRegionStanding, type RegionStanding } from './regionRank';
import { getTeamEvolution, type SeasonEvolution } from './evolution';
import {
  discoverCareerEvents,
  loadMatches,
  newSyncStats,
  toTeamMatchViews,
} from './sync';
import { seasonTeams } from './teamRegistry';
import * as events from './providers/ftcEvents';
import { allianceRole, awardMeta } from './awards';

/**
 * Короткий значок награды для столбика прогрессии -- «WIN», «FIN», «INSP».
 *
 * Полное название не влезает на узкий бейдж над столбиком, а обрезанное
 * наугад теряет смысл. Для ролей альянса и топ-3 Inspire берётся
 * устоявшееся сокращение; для остальных -- первые буквы названия награды.
 */
function awardBadge(name: string, series: number): string {
  const role = allianceRole(name, series);
  if (role?.code.startsWith('W')) return 'WIN';
  if (role?.code.startsWith('F')) return 'FIN';
  if (/inspire/i.test(name)) return series > 1 ? `INSP ${series}` : 'INSPIRE';
  const label = awardMeta(name).label.replace(/ Award$/, '');
  return label.length > 10 ? label.slice(0, 9).toUpperCase() : label.toUpperCase();
}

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
  /** Short badges for this event's team awards -- "WIN", "INSPIRE", "FIN". */
  awards: string[];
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
  awards: string[];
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
  /**
   * Турниров, где команда действительно играла.
   *
   * `stats.events` считает и те, что ещё не наступили: команда записана, а
   * матчей нет. В итоге карточка объявляла три турнира там, где сыграно два.
   */
  eventsPlayed: number;
  /**
   * Счёт по всем сыгранным матчам -- с плей-офф.
   *
   * Официальная запись турнира ведётся по квалификации, и до сих пор карточка
   * брала её: команда, проигравшая финал, выходила со стопроцентной долей
   * побед. Здесь считается то, что человек и называет сыгранными матчами.
   */
  record: { wins: number; losses: number; ties: number };
  winRate: number | null;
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
  /** The event and opposing alliance behind that score. */
  bestMatchDetail: {
    eventCode: string;
    eventName: string | null;
    /** The team's own alliance mates in that match, itself excluded. */
    partners: { teamNumber: number; name: string | null }[];
    opponents: { teamNumber: number; name: string | null }[];
  } | null;
  /**
   * Место среди команд своей области. Провайдер ранжирует только мир и страну,
   * поэтому региональное место считается отдельно -- тем же способом, что и на
   * странице команды.
   */
  regionStanding: RegionStanding | null;
  /** Same region, ranked by auto/teleop OPR instead of npOPR -- the provider
   *  never publishes this split for a region, so it's computed the same way
   *  as `regionStanding` rather than left blank. */
  regionAutoRank: number | null;
  regionTeleopRank: number | null;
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

export async function getSeasonRecap(teamNumber: number, season: number): Promise<SeasonRecap | null> {
  if (!Number.isInteger(teamNumber) || teamNumber < 1) return null;

  return cached(`recap:${teamNumber}:${season}`, config.ttl.static, async () => {
    // The season's standing comes from the history, which is already cached, so
    // a recap after a profile view costs one request rather than two.
    const evolution = await getTeamEvolution(teamNumber);
    if (!evolution) return null;

    const stats = evolution.seasons.find((row) => row.season === season) ?? null;

    /**
     * Турниры сезона и матчи на них.
     *
     * Турниры уже разобраны обходом карьеры -- там же посчитаны место, OPR и
     * счёт побед. Матчи читаются по каждому турниру отдельно: имена напарников
     * в них не приходят, поэтому берутся из реестра сезона, который и так
     * прочитан целиком и лежит в кэше.
     */
    const sync = newSyncStats();
    const [discovery, seasonAwards] = await Promise.all([
      discoverCareerEvents(sync, teamNumber, season, null).catch(() => null),
      events.getTeamAwards(season, teamNumber).catch(() => []),
    ]);
    const inSeason = (discovery?.events ?? []).filter((entry) => entry.summary.season === season);

    const awardsByEvent = new Map<string, string[]>();
    for (const award of seasonAwards) {
      if (!award.eventCode || award.person) continue;
      const list = awardsByEvent.get(award.eventCode) ?? [];
      list.push(awardBadge(award.name, award.series));
      awardsByEvent.set(award.eventCode, list);
    }

    const recapEvents: RecapEvent[] = inSeason.map((entry) => ({
      code: entry.summary.code,
      name: entry.summary.name ?? null,
      date: entry.summary.startDate,
      rank: entry.performance.rank,
      opr: entry.performance.opr,
      points: entry.performance.avgScore,
      wins: entry.performance.record.wins,
      losses: entry.performance.record.losses,
      ties: entry.performance.record.ties,
      awards: awardsByEvent.get(entry.summary.code) ?? [],
    }));

    const registry = await seasonTeams(season).catch(() => []);
    const names = new Map(registry.map((team) => [team.number, team.name]));

    const perEvent = await Promise.all(
      inSeason.map(async (entry) => {
        const matches = await loadMatches(sync, season, entry.summary.code).catch(() => []);
        // `MatchRecord` carries no event code of its own -- matches are loaded
        // one event at a time, so the code known here is attached per view.
        return toTeamMatchViews(matches, teamNumber).map((view) => ({ ...view, eventCode: entry.summary.code }));
      }),
    );
    const views = perEvent.flat();
    const eventsPlayed = perEvent.filter((rows) => rows.some((view) => view.match.played)).length;

    // Partners, from the matches themselves.
    const partners = new Map<number, { name: string | null; scores: number[]; wins: number }>();
    let totalPoints = 0;
    let scored = 0;
    let bestMatch: number | null = null;
    let bestMatchView: (typeof views)[number] | null = null;
    const record = { wins: 0, losses: 0, ties: 0 };

    for (const view of views) {
      if (!view.match.played) continue;

      if (view.outcome === 'win') record.wins += 1;
      else if (view.outcome === 'loss') record.losses += 1;
      else if (view.outcome === 'tie') record.ties += 1;

      // Счёт без штрафных: штрафы соперника команда не зарабатывала.
      const ourSide = view.alliance === 'red' ? view.match.red : view.match.blue;
      const theirSide = view.alliance === 'red' ? view.match.blue : view.match.red;
      const value = ourSide.totalNoPenalty ?? ourSide.total;
      const theirs = theirSide.totalNoPenalty ?? theirSide.total;

      if (typeof value === 'number') {
        totalPoints += value;
        scored += 1;
        if (bestMatch === null || value > bestMatch) {
          bestMatch = value;
          bestMatchView = view;
        }
      }

      const won = typeof value === 'number' && typeof theirs === 'number' && value > theirs;

      for (const mate of view.partners) {
        const found = partners.get(mate) ?? { name: names.get(mate) ?? null, scores: [], wins: 0 };
        if (typeof value === 'number') found.scores.push(value);
        if (won) found.wins += 1;
        partners.set(mate, found);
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

    const bestMatchDetail = bestMatchView
      ? {
          eventCode: bestMatchView.eventCode,
          eventName: recapEvents.find((event) => event.code === bestMatchView!.eventCode)?.name ?? null,
          partners: bestMatchView.partners.map((number) => ({ teamNumber: number, name: names.get(number) ?? null })),
          opponents: bestMatchView.opponents.map((number) => ({ teamNumber: number, name: names.get(number) ?? null })),
        }
      : null;

    const bestEvent = recapEvents.reduce<RecapEvent | null>(
      (found, event) => (!found || (event.opr ?? 0) > (found.opr ?? 0) ? event : found),
      null,
    );

    const iso = countryCode(evolution.country);
    const countryRegion = iso === 'US' ? 'UnitedStates' : iso;
    const [regionCode, withinState] =
      countryRegion && evolution.state
        ? iso === 'US'
          ? [`US${evolution.state.toUpperCase()}`, undefined]
          : [countryRegion, evolution.state]
        : [null, undefined];

    const [regionStanding, regionAuto, regionTeleop] = regionCode
      ? await Promise.all([
          getRegionStanding(season, regionCode, teamNumber, withinState),
          getRegionStanding(season, regionCode, teamNumber, withinState, 'autoOpr'),
          getRegionStanding(season, regionCode, teamNumber, withinState, 'teleOpr'),
        ])
      : [null, null, null];

    return {
      teamNumber,
      name: evolution.name,
      country: evolution.country,
      state: evolution.state,
      season,
      competed: Boolean(stats?.competed),
      stats,
      events: recapEvents,
      eventsPlayed,
      record,
      winRate:
        record.wins + record.losses + record.ties > 0
          ? record.wins / (record.wins + record.losses + record.ties)
          : null,
      bestEvent,
      bestPartner: [...partnerRows].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))[0] ?? null,
      mostPlayedWith: [...partnerRows].sort((a, b) => b.matches - a.matches)[0] ?? null,
      totalPoints: scored > 0 ? totalPoints : null,
      bestMatch,
      bestMatchDetail,
      regionStanding: regionStanding?.rank ? regionStanding : null,
      regionAutoRank: regionAuto?.rank ?? null,
      regionTeleopRank: regionTeleop?.rank ?? null,
      // The season's shape, event by event, in the order they happened.
      progression: [...recapEvents]
        .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
        .map((event) => ({ eventCode: event.code, date: event.date, opr: event.opr, awards: event.awards })),
    };
  });
}
