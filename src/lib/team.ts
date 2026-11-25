import { cached } from './cache';
import { config } from './config';
import * as scout from './providers/ftcScout';
import {
  discoverCareerEvents,
  loadEventTeamIdentities,
  loadEventTeams,
  loadMatches,
  loadRankings,
  newSyncStats,
  toTeamMatchViews,
  type CareerEvent,
  type SyncStats,
} from './sync';
import { normalizeSplit, num } from './season';
import type { AwardRow, EventSummary, RankingRow, RecordLine, TeamMatchView, TeamProfile } from './types';

/**
 * Team page data -- facts only.
 *
 * No predictions, no threat ratings, no coaching advice: every field here is
 * either a record published by a provider or a direct aggregate of one. If a
 * provider does not publish something (robot photos, social accounts beyond a
 * website), it is absent rather than invented.
 */

export interface TeamAward {
  season: number;
  eventCode: string;
  eventName: string | null;
  name: string;
  placement: number;
  person: string | null;
}

/** Где поставлен рекорд: турнир всегда, матч -- если удалось опознать. */
export interface RecordWhere {
  season: number;
  eventCode: string;
  eventName: string | null;
  matchKey: string | null;
  matchLabel: string | null;
}

export interface TeamRecords {
  highestScore: number | null;
  highestAuto: number | null;
  highestTeleOp: number | null;
  highestEndgame: number | null;
  awardCount: number;
  bestPlacement: number | null;
  bestPlacementEvent: string | null;
  highestScoreAt: RecordWhere | null;
  highestAutoAt: RecordWhere | null;
  highestTeleOpAt: RecordWhere | null;
  highestEndgameAt: RecordWhere | null;
}

export interface TeamEventStanding {
  event: EventSummary;
  rank: number | null;
  rankingPoints: number;
  record: RecordLine;
  matchesPlayed: number;
  avgScore: number | null;
  maxScore: number | null;
  opr: number | null;
  teamsAtEvent: number;
  rankings: RankingRow[];
  played: TeamMatchView[];
  upcoming: TeamMatchView[];
  awards: AwardRow[];
  playoffResult: PlayoffResult | null;
  /** True when this event is running now rather than merely the most recent. */
  live: boolean;
}

/** Every match the team played at one event, for the season-wide match list. */
export interface TeamEventMatches {
  season: number;
  eventCode: string;
  eventName: string;
  startDate: string | null;
  played: TeamMatchView[];
  upcoming: TeamMatchView[];
  /**
   * Сколько команд было на турнире -- чтобы место читалось как «7 из 21», а не
   * как голое «7». Считается по списку участников, который уже загружен ради
   * имён: отдельного запроса здесь нет.
   */
  teamsAtEvent: number | null;
  /**
   * npOPR каждого участника турнира.
   *
   * Нужен, чтобы сказать, с кем команда играла: без поля сравнивать
   * соперников не с чем, кроме как с самой командой, а это измеряет её
   * превосходство, а не жребий.
   */
  fieldOpr: Record<number, number>;
}

/** Season-wide analytics, carried on the page so callers need no extra call. */
export interface TeamAnalyticsSummary {
  worldRank: number | null;
  rankedTeams: number | null;
  /** 0-1 share of the ranked field this team is ahead of. */
  percentile: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  autoRank: number | null;
  teleRank: number | null;
  endgameRank: number | null;
}

export interface TeamPage {
  profile: TeamProfile;
  seasons: number[];
  careerEvents: CareerEvent[];
  careerRecord: RecordLine;
  awards: TeamAward[];
  records: TeamRecords;
  analytics: TeamAnalyticsSummary;
  standing: TeamEventStanding | null;
  /** Matches from every event of the selected season, newest event first. */
  seasonMatches: TeamEventMatches[];
  warnings: string[];
}

/** Awards come straight from the provider's team record. */
async function loadTeamAwards(teamNumber: number): Promise<TeamAward[]> {
  const query = `
    query TeamAwards($number: Int!) {
      teamByNumber(number: $number) {
        awards { season eventCode type placement personName event { name } }
      }
    }
  `;

  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { number: teamNumber } }),
      cache: 'no-store',
    } as RequestInit);

    if (!response.ok) return [];
    const json = (await response.json()) as {
      data?: {
        teamByNumber?: {
          awards?: {
            season: number;
            eventCode: string;
            type: string;
            placement: number;
            personName: string | null;
            event?: { name?: string } | null;
          }[];
        } | null;
      };
    };

    return (json.data?.teamByNumber?.awards ?? [])
      .map((award) => ({
        season: award.season,
        eventCode: award.eventCode,
        eventName: award.event?.name ?? null,
        name: award.type,
        placement: award.placement,
        person: award.personName,
      }))
      .sort((a, b) => b.season - a.season || a.eventCode.localeCompare(b.eventCode));
  } catch {
    return [];
  }
}

/**
 * How a team finished the playoffs. Structured rather than a sentence so the
 * page can say it in the reader's language.
 */
export type PlayoffResult =
  | { kind: 'winner' | 'finalist' }
  | { kind: 'record'; wins: number; losses: number };

function playoffResultFrom(views: TeamMatchView[], awards: AwardRow[]): PlayoffResult | null {
  if (awards.some((award) => /winner/i.test(award.name))) return { kind: 'winner' };
  if (awards.some((award) => /finalist/i.test(award.name))) return { kind: 'finalist' };

  const playoff = views.filter((view) => view.match.level !== 'qualification' && view.outcome !== 'unplayed');
  if (playoff.length === 0) return null;
  const wins = playoff.filter((view) => view.outcome === 'win').length;
  return { kind: 'record', wins, losses: playoff.length - wins };
}

export async function getTeamPage(teamNumber: number, requestedSeason: number): Promise<TeamPage | null> {
  return cached(`team:${teamNumber}:${requestedSeason}`, config.ttl.live, async () => {
    const stats = newSyncStats();

    const team = await scout.getTeam(teamNumber);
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
      season: requestedSeason,
      source: 'ftc-scout',
    };

    const [discovery, awards, quick] = await Promise.all([
      discoverCareerEvents(stats, teamNumber, requestedSeason, team.rookieYear ?? null),
      loadTeamAwards(teamNumber),
      scout.getQuickStats(teamNumber, requestedSeason).catch(() => null),
    ]);

    const rankedTeams = quick?.count ?? null;
    const worldRank = quick?.tot?.rank ?? null;
    const dc = quick?.dc?.value ?? null;
    const eg = quick?.eg?.value ?? null;

    const analytics: TeamAnalyticsSummary = {
      worldRank,
      rankedTeams,
      percentile: worldRank && rankedTeams && rankedTeams > 1 ? 1 - (worldRank - 1) / (rankedTeams - 1) : null,
      opr: quick?.tot?.value ?? null,
      autoOpr: quick?.auto?.value ?? null,
      // `dc` spans the whole driver-controlled period, endgame included.
      teleOpr: dc !== null && eg !== null ? dc - eg : dc,
      endgameOpr: eg,
      autoRank: quick?.auto?.rank ?? null,
      teleRank: quick?.dc?.rank ?? null,
      endgameRank: quick?.eg?.rank ?? null,
    };

    /**
     * The event to show: one running now, else the most recent completed one
     * in the selected season, else the team's latest appearance anywhere. The
     * page never says "no current event" -- there is always something to read.
     */
    const inSeason = discovery.events.filter((entry) => entry.summary.season === requestedSeason);
    const pick =
      inSeason.find((entry) => entry.summary.activity === 'live') ??
      inSeason.find((entry) => entry.summary.activity === 'completed') ??
      inSeason[0] ??
      discovery.events.find((entry) => entry.summary.activity === 'live') ??
      discovery.events[0] ??
      null;

    let standing: TeamEventStanding | null = null;

    if (pick) {
      const season = pick.summary.season;
      const code = pick.summary.code;

      const [names, eventTeams] = await Promise.all([
        loadEventTeamIdentities(stats, season, code),
        loadEventTeams(stats, season, code),
      ]);
      const [rankings, matches] = await Promise.all([
        loadRankings(stats, season, code, eventTeams, names),
        loadMatches(stats, season, code, names),
      ]);

      const views = toTeamMatchViews(matches, teamNumber);
      const ours = eventTeams.find((entry) => entry.teamNumber === teamNumber)?.stats ?? null;
      const eventAwards: AwardRow[] = awards
        .filter((award) => award.eventCode === code && award.season === season)
        .map((award) => ({
          name: award.name,
          teamNumber,
          series: award.placement,
          person: award.person,
          source: 'ftc-scout' as const,
        }));

      standing = {
        event: pick.summary,
        rank: ours?.rank ?? pick.performance.rank,
        rankingPoints: ours?.rp ?? pick.performance.rankingPoints,
        record: pick.performance.record,
        matchesPlayed: pick.performance.matchesPlayed,
        avgScore: pick.performance.avgScore,
        maxScore: pick.performance.maxScore,
        opr: pick.performance.opr,
        teamsAtEvent: rankings.length || eventTeams.length,
        rankings,
        played: views.filter((view) => view.outcome !== 'unplayed'),
        upcoming: views.filter((view) => view.outcome === 'unplayed'),
        awards: eventAwards,
        playoffResult: playoffResultFrom(views, eventAwards),
        live: pick.summary.activity === 'live',
      };
    }

    /**
     * Matches from every event of the selected season, not only the one the
     * page opens on. Someone looking at a team wants its whole season -- the
     * most recent event first, with the earlier ones still reachable.
     *
     * One schedule fetch per event, run in parallel and cached; the event the
     * standing already loaded is reused rather than fetched twice.
     */
    const seasonMatches: TeamEventMatches[] = (
      await Promise.all(
        discovery.events
          .filter((entry) => entry.summary.season === requestedSeason)
          .map(async (entry): Promise<TeamEventMatches | null> => {
            const sameAsStanding = standing?.event.code === entry.summary.code;

            let played: TeamMatchView[];
            let upcoming: TeamMatchView[];
            let teamsAtEvent: number | null = null;

            if (sameAsStanding && standing) {
              played = standing.played;
              upcoming = standing.upcoming;
              teamsAtEvent = standing.teamsAtEvent;
            } else {
              try {
                const names = await loadEventTeamIdentities(stats, entry.summary.season, entry.summary.code);
                const matches = await loadMatches(stats, entry.summary.season, entry.summary.code, names);
                const views = toTeamMatchViews(matches, teamNumber);
                played = views.filter((view) => view.outcome !== 'unplayed');
                upcoming = views.filter((view) => view.outcome === 'unplayed');
                teamsAtEvent = names.size || null;
              } catch {
                return null;
              }
            }

            if (played.length === 0 && upcoming.length === 0) return null;

            /**
             * npOPR участников -- тем же запросом, что и страница турнира,
             * и из того же кэша, так что на холодной странице это один
             * лишний вызов на турнир, а на тёплой ни одного.
             */
            const fieldOpr: Record<number, number> = {};
            try {
              for (const row of await loadEventTeams(stats, entry.summary.season, entry.summary.code)) {
                if (!row.stats) continue;
                const value = num(row.stats.opr, 'totalPointsNp') ?? num(row.stats.opr, 'totalPoints');
                if (value !== null) fieldOpr[row.teamNumber] = value;
              }
            } catch {
              // Без поля карточка просто не покажет сложность соперников.
            }

            return {
              season: entry.summary.season,
              eventCode: entry.summary.code,
              eventName: entry.summary.name,
              startDate: entry.summary.startDate,
              played,
              upcoming,
              teamsAtEvent,
              fieldOpr,
            };
          }),
      )
    )
      .filter((entry): entry is TeamEventMatches => entry !== null)
      .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));

    // Career bests, taken from the per-event maximums the provider publishes.
    const records: TeamRecords = {
      highestScore: null,
      highestAuto: null,
      highestTeleOp: null,
      highestEndgame: null,
      awardCount: awards.length,
      bestPlacement: null,
      bestPlacementEvent: null,
      highestScoreAt: null,
      highestAutoAt: null,
      highestTeleOpAt: null,
      highestEndgameAt: null,
    };

    for (const entry of discovery.events) {
      const max = entry.performance.maxScore;
      if (max !== null && (records.highestScore === null || max > records.highestScore)) {
        records.highestScore = max;
        records.highestScoreAt = {
          season: entry.summary.season,
          eventCode: entry.summary.code,
          eventName: entry.summary.name,
          matchKey: null,
          matchLabel: null,
        };
      }

      const rank = entry.performance.rank;
      if (rank !== null && (records.bestPlacement === null || rank < records.bestPlacement)) {
        records.bestPlacement = rank;
        records.bestPlacementEvent = entry.summary.name;
      }
    }

    /**
     * Phase bests need the per-event stat blobs, which the career pass does not
     * keep, so they are fetched per season. They cover the whole career because
     * the rest of this panel -- highest score, best placement, award count --
     * already does: scoping one row to the selected season made the panel read
     * as a season summary while quietly mixing in career figures.
     */
    const phaseRows = await Promise.all(
      (discovery.seasons.length > 0 ? discovery.seasons : [requestedSeason]).map((year) =>
        loadSeasonPhaseBests(teamNumber, year),
      ),
    );
    /** Имя турнира по коду -- в статистике команды провайдер отдаёт только код. */
    const eventNames = new Map<string, string>();
    for (const entry of discovery.events) {
      eventNames.set(entry.summary.season + '|' + entry.summary.code, entry.summary.name);
    }

    const where = (year: number, code: string | null): RecordWhere | null =>
      code === null
        ? null
        : {
            season: year,
            eventCode: code,
            eventName: eventNames.get(year + '|' + code) ?? null,
            matchKey: null,
            matchLabel: null,
          };

    for (const row of phaseRows) {
      if (row.auto !== null && (records.highestAuto === null || row.auto > records.highestAuto)) {
        records.highestAuto = row.auto;
        records.highestAutoAt = where(row.season, row.autoAt);
      }
      if (row.teleop !== null && (records.highestTeleOp === null || row.teleop > records.highestTeleOp)) {
        records.highestTeleOp = row.teleop;
        records.highestTeleOpAt = where(row.season, row.teleopAt);
      }
      if (row.endgame !== null && (records.highestEndgame === null || row.endgame > records.highestEndgame)) {
        records.highestEndgame = row.endgame;
        records.highestEndgameAt = where(row.season, row.endgameAt);
      }
    }

    await resolveRecordMatches(stats, teamNumber, records, seasonMatches);

    return {
      profile,
      seasons: discovery.seasons,
      careerEvents: discovery.events,
      careerRecord: discovery.careerRecord,
      awards,
      records,
      analytics,
      standing,
      seasonMatches,
      warnings: [...new Set(stats.warnings)],
    };
  });
}

interface PhaseBests {
  season: number;
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  /** Коды турниров, на которых поставлены эти максимумы. */
  autoAt: string | null;
  teleopAt: string | null;
  endgameAt: string | null;
}

/** Best single-match phase scores across one season's events. */
async function loadSeasonPhaseBests(teamNumber: number, season: number): Promise<PhaseBests> {
  const empty: PhaseBests = {
    season,
    auto: null,
    teleop: null,
    endgame: null,
    autoAt: null,
    teleopAt: null,
    endgameAt: null,
  };

  try {
    const events = await scout.getTeamEvents(teamNumber, season);
    const best: PhaseBests = { ...empty };

    for (const entry of events) {
      if (!entry.stats) continue;
      const split = normalizeSplit(entry.stats.max);
      const autoMax = split.auto ?? num(entry.stats.max, 'autoPoints');
      if (autoMax !== null && (best.auto === null || autoMax > best.auto)) {
        best.auto = autoMax;
        best.autoAt = entry.eventCode;
      }
      if (split.teleop !== null && (best.teleop === null || split.teleop > best.teleop)) {
        best.teleop = split.teleop;
        best.teleopAt = entry.eventCode;
      }
      if (split.endgame !== null && (best.endgame === null || split.endgame > best.endgame)) {
        best.endgame = split.endgame;
        best.endgameAt = entry.eventCode;
      }
    }

    return best;
  } catch {
    return empty;
  }
}

/**
 * Опознать матч, в котором поставлен каждый рекорд.
 *
 * Турнир известен из статистики, матч -- нет: провайдер отдаёт максимумы
 * турнира, а не ссылку на матч. Берётся расписание команды на этом турнире
 * и выбирается матч с наибольшим значением в той же графе.
 *
 * Графы альянсовые, и максимум провайдера тоже альянсовый, так что
 * сравниваются одинаковые величины. Расписания текущего сезона уже
 * загружены, остальные берутся только у турнира-рекордсмена -- обычно это
 * один-два турнира за всю карьеру. Не отдалось -- у рекорда остаётся
 * турнир без матча: это лучше, чем ничего.
 */
async function resolveRecordMatches(
  stats: SyncStats,
  teamNumber: number,
  records: TeamRecords,
  seasonMatches: TeamEventMatches[],
): Promise<void> {
  const targets: { at: RecordWhere | null; field: 'total' | 'auto' | 'teleop' | 'endgame' }[] = [
    { at: records.highestScoreAt, field: 'total' },
    { at: records.highestAutoAt, field: 'auto' },
    { at: records.highestTeleOpAt, field: 'teleop' },
    { at: records.highestEndgameAt, field: 'endgame' },
  ];

  /** Одно расписание на турнир, сколько бы рекордов на нём ни стояло. */
  const cache = new Map<string, TeamMatchView[]>();
  for (const entry of seasonMatches) {
    cache.set(entry.season + '|' + entry.eventCode, entry.played);
  }

  /**
   * Недостающие расписания -- одним заходом.
   *
   * Их почти всегда одно: четыре рекорда обычно поставлены на одном и том
   * же турнире. Но если турниров несколько, по очереди они сложатся в
   * задержку страницы команды, а параллельно -- нет.
   */
  const missing = [
    ...new Set(
      targets
        .map((target) => target.at)
        .filter((at): at is RecordWhere => at !== null)
        .map((at) => at.season + '|' + at.eventCode)
        .filter((key) => !cache.has(key)),
    ),
  ];

  await Promise.all(
    missing.map(async (key) => {
      const [year, code] = key.split('|');
      try {
        const season = Number(year);
        const names = await loadEventTeamIdentities(stats, season, code);
        const matches = await loadMatches(stats, season, code, names);
        cache.set(
          key,
          toTeamMatchViews(matches, teamNumber).filter((view) => view.outcome !== 'unplayed'),
        );
      } catch {
        cache.set(key, []);
      }
    }),
  );

  for (const target of targets) {
    const at = target.at;
    if (!at) continue;

    const views = cache.get(at.season + '|' + at.eventCode) ?? [];

    let bestView: TeamMatchView | null = null;
    let bestValue = -Infinity;
    for (const view of views) {
      const side = view.alliance === 'red' ? view.match.red : view.match.blue;
      const value = side[target.field];
      if (value === null) continue;
      if (value > bestValue) {
        bestValue = value;
        bestView = view;
      }
    }

    if (bestView) {
      at.matchKey = bestView.match.key;
      at.matchLabel = bestView.match.label;
    }
  }
}
