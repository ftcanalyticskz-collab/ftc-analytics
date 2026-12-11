import { cached } from './cache';
import { oprFromMatches, spreadFromMatches } from './eventAnalytics';
import { config, currentSeason } from './config';
import * as events from './providers/ftcEvents';
import {
  discoverCareerEvents,
  loadMatches,
  loadRankings,
  newSyncStats,
  toTeamMatchViews,
  type CareerEvent,
  type SyncStats,
} from './sync';
import { normalizeSplit, num } from './season';
import { metricStandings, type MetricStanding } from './seasonStore';
import type { AwardRow, EventSummary, RankingRow, RecordLine, TeamMatchView, TeamProfile } from './types';
import { getEventPage } from './event';
import { advancePoints } from './advancePoints';
import { teamsAlreadyAdvanced } from './advancedAlready';
import { eventAdvances, advancesTo } from './eventTypes';
import { getEventOverride, type EventOverride } from './adminStore';
import { countryCode } from './flags';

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

/**
 * Сезонная аналитика команды -- значения и места в мире.
 *
 * Места берутся из нашего же сезонного хранилища: FIRST таких сводок не
 * публикует, но мы проходим сезон целиком в фоне, и мировая таблица у нас
 * есть. Пока проход её не заполнил, места пусты -- и тогда на странице стоит
 * «пока нет данных», а не придуманное число.
 */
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
  /** Место и перцентиль по каждой величине отдельно. */
  standings: {
    totalOpr: MetricStanding;
    npOpr: MetricStanding;
    autoOpr: MetricStanding;
    teleOpr: MetricStanding;
    endgameOpr: MetricStanding;
  } | null;
}

/** Куда команда проходит (или уже прошла) с турнира из `standing`. */
export interface TeamAdvancement {
  advancing: boolean;
  /** Читаемое название уровня, на который ведёт этот тип турнира. */
  nextLevel: string;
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
  advancement: TeamAdvancement | null;
  /** Matches from every event of the selected season, newest event first. */
  seasonMatches: TeamEventMatches[];
  warnings: string[];
}

/**
 * Награды команды за всю карьеру -- из официального FTC Events.
 *
 * Сезонного списка «все награды команды» у FIRST нет: награды публикуются по
 * турнирам. Поэтому берутся сезоны, в которых команда выступала, и по каждому
 * спрашивается `/awards/{team}` -- один запрос на сезон, с кэшем.
 */
async function loadTeamAwards(teamNumber: number, rookieYear: number | null): Promise<TeamAward[]> {
  const latest = currentSeason();
  const earliest = Math.max(rookieYear ?? latest, latest - 8);

  const seasons: number[] = [];
  for (let year = latest; year >= earliest; year -= 1) seasons.push(year);

  const perSeason = await Promise.all(
    seasons.map(async (season) => {
      const [awards, seasonEvents] = await Promise.all([
        events.getTeamAwards(season, teamNumber).catch(() => []),
        events.getTeamEvents(season, teamNumber).catch(() => []),
      ]);
      const byCode = new Map(seasonEvents.map((event) => [event.code, event]));
      return { season, awards, byCode };
    }),
  );

  /**
   * Сначала самая свежая награда.
   *
   * Внутри сезона порядок задаёт дата турнира, а не его код: коды соседних
   * турниров одного региона отличаются произвольно (KZASN1 идёт раньше
   * KZASQ1 по алфавиту, но позже по календарю), и сортировка по строке
   * выдавала за последнюю награду самую первую.
   */
  return perSeason
    .flatMap(({ season, awards, byCode }) =>
      awards.map((award) => {
        const event = award.eventCode ? byCode.get(award.eventCode) : undefined;
        return {
          season,
          eventCode: award.eventCode ?? '',
          eventName: event?.name ?? null,
          start: event?.dateStart ? event.dateStart.slice(0, 10) : null,
          name: award.name,
          placement: award.series,
          person: award.person,
        };
      }),
    )
    .sort(
      (a, b) =>
        b.season - a.season ||
        (b.start ?? '').localeCompare(a.start ?? '') ||
        b.eventCode.localeCompare(a.eventCode),
    )
    .map(({ start: _start, ...award }) => award);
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

    const team = await events.getTeam(requestedSeason, teamNumber);
    if (!team) return null;

    const profile: TeamProfile = {
      number: team.teamNumber,
      name: team.nameShort || team.nameFull || `Team ${teamNumber}`,
      organization: team.nameFull ?? null,
      school: team.schoolName ?? null,
      city: team.city ?? null,
      state: team.stateProv ?? null,
      region: team.stateProv ?? team.country ?? null,
      country: team.country ?? null,
      rookieYear: team.rookieYear ?? null,
      website: team.website ?? null,
      // Спонсоров FIRST отдельным списком не публикует.
      sponsors: [],
      season: requestedSeason,
      source: 'ftc-events',
    };

    const [discovery, awards] = await Promise.all([
      discoverCareerEvents(stats, teamNumber, requestedSeason, team.rookieYear ?? null),
      loadTeamAwards(teamNumber, team.rookieYear ?? null),
    ]);

    /**
     * Сезонный OPR -- по турнирам этого сезона, которые команда отыграла.
     *
     * Берётся лучший из них, а не средний: на отборах поле разное, и среднее
     * между слабым и сильным турниром не описывает ни один из них. Место в
     * мире и в стране здесь пусто -- FIRST таких сводок не публикует, а
     * считать их значит пройти все турниры сезона; это отдельная работа, и
     * выдумывать число вместо неё нельзя.
     */
    const seasonRows = discovery.events
      .filter((entry) => entry.summary.season === requestedSeason)
      .map((entry) => entry.performance)
      .filter((row) => row.opr !== null);

    const best = seasonRows.reduce<(typeof seasonRows)[number] | null>(
      (top, row) => (top === null || (row.opr ?? 0) > (top.opr ?? 0) ? row : top),
      null,
    );

    /**
     * Свои значения идут в расчёт мест вместе с запросом.
     *
     * Они из того же `best`, что и числа ниже, поэтому показанный npOPR и
     * место под ним считаются по одной и той же величине.
     */
    const world = await metricStandings(requestedSeason, teamNumber, {
      npOpr: best?.opr ?? null,
      autoOpr: best?.autoOpr ?? null,
      teleOpr: best?.teleOpr ?? null,
      endgameOpr: best?.endgameOpr ?? null,
    }).catch(() => null);
    const np = world?.npOpr;

    const analytics: TeamAnalyticsSummary = {
      worldRank: np?.rank ?? null,
      rankedTeams: np?.outOf ?? null,
      percentile: np?.percentile ?? null,
      // Значение берётся из нашего расчёта по турнирам команды: оно то же, что
      // в хранилище, но есть и тогда, когда фоновый проход ещё не дошёл.
      opr: best?.opr ?? null,
      autoOpr: best?.autoOpr ?? null,
      teleOpr: best?.teleOpr ?? null,
      endgameOpr: best?.endgameOpr ?? null,
      autoRank: world?.autoOpr.rank ?? null,
      teleRank: world?.teleOpr.rank ?? null,
      endgameRank: world?.endgameOpr.rank ?? null,
      standings: world ?? null,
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

      const [rankings, matches] = await Promise.all([
        loadRankings(stats, season, code),
        loadMatches(stats, season, code),
      ]);

      const views = toTeamMatchViews(matches, teamNumber);
      const ours = rankings.find((row) => row.teamNumber === teamNumber) ?? null;
      const eventAwards: AwardRow[] = awards
        .filter((award) => award.eventCode === code && award.season === season)
        .map((award) => ({
          name: award.name,
          teamNumber,
          series: award.placement,
          person: award.person,
          source: 'ftc-events' as const,
        }));

      standing = {
        event: pick.summary,
        rank: ours?.rank ?? pick.performance.rank,
        rankingPoints: ours?.rankingPoints ?? pick.performance.rankingPoints,
        record: pick.performance.record,
        matchesPlayed: pick.performance.matchesPlayed,
        avgScore: pick.performance.avgScore,
        maxScore: pick.performance.maxScore,
        opr: pick.performance.opr,
        teamsAtEvent: rankings.length,
        rankings,
        played: views.filter((view) => view.outcome !== 'unplayed'),
        upcoming: views.filter((view) => view.outcome === 'unplayed'),
        awards: eventAwards,
        playoffResult: playoffResultFrom(views, eventAwards),
        live: pick.summary.activity === 'live',
      };
    }

    /**
     * Куда команда проходит дальше (или уже прошла) с турнира выше.
     *
     * Считается той же формулой и тем же списком уже прошедших, что и вкладка
     * «Дальше» на странице турнира: два места сайта не должны расходиться в
     * ответе на один вопрос. Со скримиджа и прочих не-рейтинговых турниров
     * никто никуда не проходит -- там считать нечего.
     */
    let advancement: TeamAdvancement | null = null;

    if (standing && eventAdvances(standing.event.type) && (standing.awards.length > 0 || standing.rankings.length > 0)) {
      const nextLevel = advancesTo(standing.event.type, countryCode(standing.event.country));

      if (nextLevel) {
        const page = await getEventPage(standing.event.season, standing.event.code).catch(() => null);

        if (page) {
          const override: EventOverride = await getEventOverride(standing.event.code).catch(() => ({}));
          const slots = override.slots ?? 4;

          const alreadyAdvanced = await teamsAlreadyAdvanced(
            standing.event.season,
            {
              code: standing.event.code,
              start: standing.event.startDate,
              state: standing.event.state,
              country: standing.event.country,
            },
            slots,
          ).catch(() => new Set<number>());

          const points = advancePoints({
            awards: page.awards,
            alliances: page.alliances,
            matches: page.matches,
            ranking: page.teams.map((row) => ({ teamNumber: row.teamNumber, rank: row.rank, avgScore: row.avgScore })),
          });

          /**
           * Уже в списке прошедших -- команда заняла место ещё на более раннем
           * турнире того же региона: здесь ей просто нечего занимать заново,
           * но для профиля это тот же факт «уже прошла», что и свежий слот.
           */
          let advancing = alreadyAdvanced.has(teamNumber);
          let taken = 0;
          for (const row of points) {
            if (advancing) break;
            if (taken >= slots) break;
            if (alreadyAdvanced.has(row.teamNumber)) continue;
            if (row.teamNumber === teamNumber) {
              advancing = true;
              break;
            }
            taken += 1;
          }

          advancement = { advancing, nextLevel };
        }
      }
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
                const matches = await loadMatches(stats, entry.summary.season, entry.summary.code);
                const views = toTeamMatchViews(matches, teamNumber);
                played = views.filter((view) => view.outcome !== 'unplayed');
                upcoming = views.filter((view) => view.outcome === 'unplayed');
                // Сколько команд было на турнире -- по числу участников матчей:
                // отдельного списка команд официальный API не даёт.
                teamsAtEvent =
                  new Set(matches.flatMap((match) => match.participants.map((team) => team.teamNumber))).size || null;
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
              const matches = await loadMatches(stats, entry.summary.season, entry.summary.code);
              for (const [number, row] of oprFromMatches(matches)) fieldOpr[number] = row.npOpr;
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
      advancement,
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
    const stats = newSyncStats();
    const season_events = await events.getTeamEvents(season, teamNumber);
    const best: PhaseBests = { ...empty };

    /**
     * Лучшие фазы считаются из матчей, а не берутся готовыми.
     *
     * Разбивку по фазам отдаёт официальный `/scores`: автоном, ручное
     * управление и парковка приходят отдельными числами, поэтому все три
     * максимума настоящие.
     */
    const perEvent = await Promise.all(
      season_events.map(async (entry) => ({
        entry,
        matches: await loadMatches(stats, season, entry.code).catch(() => []),
      })),
    );

    for (const { entry, matches } of perEvent) {
      for (const match of matches) {
        const seat = match.participants.find((team) => team.teamNumber === teamNumber);
        if (!seat || !match.played) continue;
        const side = seat.alliance === 'red' ? match.red : match.blue;

        if (side.auto !== null && (best.auto === null || side.auto > best.auto)) {
          best.auto = side.auto;
          best.autoAt = entry.code;
        }

        if (side.teleop !== null && (best.teleop === null || side.teleop > best.teleop)) {
          best.teleop = side.teleop;
          best.teleopAt = entry.code;
        }

        if (side.endgame !== null && (best.endgame === null || side.endgame > best.endgame)) {
          best.endgame = side.endgame;
          best.endgameAt = entry.code;
        }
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
        const matches = await loadMatches(stats, season, code);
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
