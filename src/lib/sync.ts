import { oprFromMatches, spreadFromMatches } from './eventAnalytics';
import { config, currentSeason } from './config';
import * as events from './providers/ftcEvents';
import { deviationOf, normalizeSplit, num, rankingPointsFor, reliabilityFrom } from './season';
import type { StatBlob } from './season';
import { persist } from './db';
import { todayAt } from './eventDay';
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
    // Удачные вызовы больше не пишутся в журнал: места на Houston -- это сотни
    // вызовов, и запись каждого занимала весь пул базы (5 соединений), так что
    // страницы не могли прочитать ни строчки. В журнал идут только ошибки.
    if (process.env.SYNC_LOG_OK === '1') void persist('syncLog', (db) =>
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
 * Принимает номер команды или ссылку на её страницу у FIRST. Возвращает null,
 * когда номера в строке нет.
 */
export function resolveTeamInput(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const direct = /^#?(\d{1,6})$/.exec(trimmed);
  if (direct) return Number.parseInt(direct[1], 10);

  // ftc-events.firstinspires.org/team/32728, ...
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
  const team = await track(
    stats,
    'ftc-events',
    'team.profile',
    String(teamNumber),
    () => events.getTeam(season, teamNumber),
    null,
  );
  if (!team) return null;

  /**
   * Спонсоров FIRST отдельным списком не публикует -- только полное название,
   * в которое команды их обычно и вписывают. Разбирать его на части мы не
   * будем: это было бы выдумыванием данных.
   */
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
    sponsors: [],
    season,
    source: 'ftc-events',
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

// ---------------------------------------------------------------------------
// Step 2/3 -- event discovery
// ---------------------------------------------------------------------------

/**
 * Сводка турнира прямо из FTC Events.
 *
 * Раньше запись турнира приходила со стороннего сайта, а официальная только
 * накладывалась сверху (`overlayOfficialEvent`). Теперь официальная -- это
 * всё, что есть.
 *
 * Три признака -- начался, идёт, закончился -- FIRST полем не отдаёт, поэтому
 * выводятся из даты: турнир идёт, если сегодня попадает в его даты, и
 * закончился, если последний день уже прошёл. Это чуть грубее, чем флаг
 * провайдера (тот переключался по приходу результатов), но берётся из того,
 * что опубликовал сам FIRST, а не из чужой базы.
 */
export async function officialEventSummary(
  stats: SyncStats,
  season: number,
  code: string,
  now = new Date(),
): Promise<EventSummary | null> {
  const official = await track(
    stats,
    'ftc-events',
    'event.official',
    `${season}/${code}`,
    () => events.getEvent(season, code),
    null,
  );
  if (!official) return null;

  const start = official.dateStart?.slice(0, 10) ?? null;
  const end = official.dateEnd?.slice(0, 10) ?? start;
  const today = todayAt(official.timezone, now);
  const started = Boolean(start && start <= today);
  const finished = Boolean(end && end < today);

  return {
    season,
    code: official.code || code.toUpperCase(),
    name: official.name,
    divisionCode: official.divisionCode,
    // Рядом лежат type ("2") и typeName ("Qualifier"). Наружу идёт второе:
    // по нему работают подписи, вес турнира и признак прохода дальше.
    type: official.typeName ?? official.type,
    regionCode: official.regionCode,
    venue: official.venue,
    address: official.address,
    city: official.city,
    state: official.stateprov,
    country: official.country,
    timezone: official.timezone,
    startDate: start,
    endDate: end,
    started,
    ongoing: started && !finished,
    finished,
    remote: official.remote,
    fieldCount: official.fieldCount,
    liveStream: official.liveStreamUrl,
    website: official.website,
    source: 'ftc-events',
    activity: finished ? 'completed' : started ? 'live' : 'upcoming',
  };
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
): Promise<RankingRow[]> {
  if (events.available()) {
    const official = await track(stats, 'ftc-events', 'event.rankings', `${season}/${code}`, () => events.getRankings(season, code), []);
    if (official.length > 0) {
      return official
        .map((row) => ({
          teamNumber: row.teamNumber,
          teamName: row.teamName ?? null,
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
  }

  /**
   * Запасного источника нет и не будет: рейтинг -- официальная запись, и брать
   * её больше неоткуда. Пустой список значит «FIRST ещё не опубликовал», и
   * страница скажет это словами, а не покажет чужие числа.
   */
  stats.warnings.push('FTC Events has published no rankings for this event yet.');
  return [];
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
export async function loadMatches(stats: SyncStats, season: number, code: string): Promise<MatchRecord[]> {
  /**
   * Матчи целиком из FTC Events. Зеркала больше нет, поэтому без ключей к
   * официальному API матчей просто нет -- и страница честно пуста, вместо
   * того чтобы показывать чужую копию.
   */
  const records: MatchRecord[] = [];

  if (!events.available()) {
    stats.warnings.push('FTC Events credentials are missing, so no matches can be shown.');
    return records;
  }

  const [qualSchedule, playoffSchedule, qualResults, playoffResults, qualScores, playoffScores] = await Promise.all([
    track(stats, 'ftc-events', 'event.schedule.qual', code, () => events.getSchedule(season, code, 'qualification'), []),
    track(stats, 'ftc-events', 'event.schedule.playoff', code, () => events.getSchedule(season, code, 'playoff'), []),
    track(stats, 'ftc-events', 'event.results.qual', code, () => events.getMatchResults(season, code, 'qualification'), []),
    track(stats, 'ftc-events', 'event.results.playoff', code, () => events.getMatchResults(season, code, 'playoff'), []),
    track(stats, 'ftc-events', 'event.scores.qual', code, () => events.getMatchScores(season, code, 'qualification'), []),
    track(stats, 'ftc-events', 'event.scores.playoff', code, () => events.getMatchScores(season, code, 'playoff'), []),
  ]);

  /**
   * Разбивка счёта по фазам, по тому же ключу, что и матчи.
   *
   * `/matches` отдаёт только итог, автоном и штрафные; всё остальное -- какие
   * очки откуда взялись и сколько дала парковка -- живёт в `/scores`. Без неё
   * у матча не было ни ручного управления, ни финала, и графы стояли пустыми.
   */
  // A remote event: every team played alone and all share the same match numbers, so there are no matches between alliances to show.
  if (qualScores.some((entry) => !entry.alliances)) return [];

  const scoreByKey = new Map<string, Record<'red' | 'blue', events.EventsAllianceScore | null>>();
  for (const entry of [...qualScores, ...playoffScores]) {
    const level = levelOf(entry.matchLevel);
    const bracket = level !== 'qualification' && level !== 'practice';
    const key = bracket
      ? `${level}:ftc-events:${entry.matchSeries}:${entry.matchNumber}`
      : `${level}:${entry.matchNumber}`;
    scoreByKey.set(key, {
      red: entry.alliances.find((side) => side.alliance === 'Red') ?? null,
      blue: entry.alliances.find((side) => side.alliance === 'Blue') ?? null,
    });
  }

  /** Всё, что не подписано отдельным полем, кладётся как есть. */
  const rawOf = (side: events.EventsAllianceScore | null): Record<string, number | boolean> | null => {
    if (!side) return null;
    const out: Record<string, number | boolean> = {};
    for (const [field, value] of Object.entries(side)) {
      if (typeof value === 'number' || typeof value === 'boolean') out[field] = value;
    }
    return Object.keys(out).length > 0 ? out : null;
  };

  /**
   * Финал матча -- это парковка: в BioBuzz очки последних секунд приходят
   * только за неё. Поле названо по игре, поэтому ищется по имени, а не
   * угадывается: не нашлось -- значит в этом сезоне финала как фазы нет, и
   * графа останется пустой.
   */
  const endgameOf = (side: events.EventsAllianceScore | null): number | null => {
    if (!side) return null;
    if (typeof side.endgamePoints === 'number') return side.endgamePoints;
    // 2026 park, 2025 base, 2024 park and ascent.
    const parts = [side.teleopParkPoints, side.teleopBasePoints, side.teleopAscentPoints].filter((v): v is number => typeof v === 'number');
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  };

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
        teamName: team.teamName ?? null,
        country: null,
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
    const detail = scoreByKey.get(
      bracket ? `${level}:ftc-events:${result.series}:${result.matchNumber}` : `${level}:${result.matchNumber}`,
    );
    const redEndgame = endgameOf(detail?.red ?? null);
    const blueEndgame = endgameOf(detail?.blue ?? null);
    // A disqualified alliance gets 0 from FIRST while the fouls of the other side stay on record: its own score is 0, not less.
    // Until 2023 the parts of the score say what an alliance made itself: in 2020-21 a foul cost its own side points.
    const own = (side: events.EventsAllianceScore | null | undefined, total: number, foul: number | null) => (season < 2024 && side?.preFoulTotal != null ? side.preFoulTotal : Math.max(0, total - (foul ?? 0)));
    const redOwn = own(detail?.red, result.scoreRedFinal, result.scoreBlueFoul);
    const blueOwn = own(detail?.blue, result.scoreBlueFinal, result.scoreRedFoul);

    record.red = {
      ...record.red,
      total: result.scoreRedFinal,
      totalNoPenalty: redOwn,
      auto: detail?.red?.autoPoints ?? result.scoreRedAuto ?? record.red.auto,
      // Ручное управление без финала: иначе фазы складывались бы в двойной счёт.
      teleop:
        typeof detail?.red?.teleopPoints === 'number'
          ? detail.red.teleopPoints - (redEndgame ?? 0)
          : record.red.teleop,
      endgame: redEndgame ?? record.red.endgame,
      /**
       * Красным идут фолы СИНИХ -- те, за которые очки получили красные.
       *
       * Строкой выше это уже учтено: `totalNoPenalty` вычитает `scoreBlueFoul`.
       * А в `penalty` стоял `scoreRedFoul`, и таблица разбора противоречила
       * собственному итогу: у рекорда 289 (Thailand Championship) значилось
       * 20 штрафных у красных, хотя 51 + 228 + 10 и дают ровно 289. Фолили
       * красные, 20 очков ушли синим: 189 заработано, 209 на табло.
       */
      penalty: season < 2024 ? result.scoreRedFinal - redOwn : result.scoreBlueFoul ?? record.red.penalty,
      raw: rawOf(detail?.red ?? null) ?? record.red.raw,
    };
    record.blue = {
      ...record.blue,
      total: result.scoreBlueFinal,
      totalNoPenalty: blueOwn,
      auto: detail?.blue?.autoPoints ?? result.scoreBlueAuto ?? record.blue.auto,
      teleop:
        typeof detail?.blue?.teleopPoints === 'number'
          ? detail.blue.teleopPoints - (blueEndgame ?? 0)
          : record.blue.teleop,
      endgame: blueEndgame ?? record.blue.endgame,
      penalty: season < 2024 ? result.scoreBlueFinal - blueOwn : result.scoreRedFoul ?? record.blue.penalty,
      raw: rawOf(detail?.blue ?? null) ?? record.blue.raw,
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

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Насколько тяжёлым был жребий квалификации на этом турнире.
 *
 * Та же идея, что в `TeamEventCard.tsx` (там -- для одного турнира в
 * карточке события, здесь -- для каждого турнира карьеры разом, на тех же
 * матчах, что уже загружены ради OPR турнира, без единого лишнего запроса).
 * Положительное значение -- соперники в среднем сильнее партнёров
 * относительно поля, отрицательное -- наоборот.
 */
function scheduleTiltFor(
  views: TeamMatchView[],
  field: Map<number, { npOpr: number }>,
): number | null {
  const quals = views.filter((view) => view.match.level === 'qualification');
  const oprOf = (teamNumber: number) => field.get(teamNumber)?.npOpr;

  const fieldValues = [...field.values()].map((row) => row.npOpr).filter(Number.isFinite);
  const fieldAvg = fieldValues.length > 1 ? mean(fieldValues) : null;
  const facedOpr = mean(quals.flatMap((view) => view.opponents).map(oprOf).filter((v): v is number => typeof v === 'number'));
  const helpedOpr = mean(quals.flatMap((view) => view.partners).map(oprOf).filter((v): v is number => typeof v === 'number'));

  if (facedOpr === null || helpedOpr === null || fieldAvg === null || fieldAvg <= 0) return null;
  return (facedOpr - helpedOpr) / fieldAvg;
}

// ---------------------------------------------------------------------------
// Awards, alliances, history
// ---------------------------------------------------------------------------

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

/** Суммарный счёт по списку строк. */
function aggregateRecord(lines: RecordLine[]): RecordLine {
  return lines.reduce(
    (total, line) => ({
      wins: total.wins + line.wins,
      losses: total.losses + line.losses,
      ties: total.ties + line.ties,
    }),
    { wins: 0, losses: 0, ties: 0 },
  );
}

export interface CareerDiscovery {
  /** Каждый турнир команды за всю карьеру, новые сверху. */
  events: CareerEvent[];
  /** Сезоны, в которых команда играла, новые сверху. */
  seasons: number[];
  current: EventSummary | null;
  currentSeason: number;
  careerRecord: RecordLine;
  recordBySeason: Map<number, RecordLine>;
}

/**
 * Каждый турнир команды за всю карьеру и тот, на котором открывается страница.
 *
 * Всё из FTC Events: список турниров команды по сезонам, официальный рейтинг
 * каждого турнира и -- для сезона, который смотрят, -- OPR, посчитанный нами
 * из результатов этих же матчей.
 *
 * OPR за прошлые сезоны не считается: это по четыре запроса на турнир, а
 * карьера бывает в семь сезонов. За прошлые годы остаются место, счёт и
 * средний балл -- всё официальное, -- а OPR пуст, и страница говорит это
 * словами, а не берёт число со стороны.
 */
export async function discoverCareerEvents(
  stats: SyncStats,
  teamNumber: number,
  requestedSeason: number,
  rookieYear: number | null,
  preferredEventCode?: string,
  /**
   * Какие сезоны обходить. Без него берутся все от дебюта -- так и было.
   *
   * Профиль команды передаёт сюда только те сезоны, которых ещё нет в
   * `team_career_seasons`: законченный сезон не меняется, и ходить за ним
   * второй раз незачем. Обычно это один сезон, текущий, вместо семи.
   */
  onlySeasons?: number[],
): Promise<CareerDiscovery> {
  const now = new Date();

  /**
   * Считаем всегда сверху вниз от последнего сезона, а не от того, который
   * смотрят: запрошенный сезон решает, какой турнир открыть, а не какие
   * сезоны существуют.
   */
  const latest = Math.max(requestedSeason, currentSeason(now));
  const earliest = Math.max(rookieYear ?? latest, latest - 6, Math.min(requestedSeason, latest - 6));
  const seasonsToScan: number[] = [];
  if (onlySeasons && onlySeasons.length > 0) {
    seasonsToScan.push(...[...new Set(onlySeasons)].sort((a, b) => b - a));
  } else {
    for (let year = latest; year >= earliest; year -= 1) seasonsToScan.push(year);
    if (!seasonsToScan.includes(requestedSeason)) seasonsToScan.push(requestedSeason);
  }

  const perSeason = await Promise.all(
    seasonsToScan.map(async (season) => ({
      season,
      rows: await track(
        stats,
        'ftc-events',
        'team.events',
        String(teamNumber) + '/' + String(season),
        () => events.getTeamEvents(season, teamNumber),
        [],
      ),
    })),
  );

  const built = await Promise.all(
    perSeason.flatMap(({ season, rows }) =>
      rows.map(async (event): Promise<CareerEvent> => {
        const start = event.dateStart ? event.dateStart.slice(0, 10) : null;
        const end = event.dateEnd ? event.dateEnd.slice(0, 10) : start;
        const today = todayAt(event.timezone, now);
        const started = Boolean(start && start <= today);
        const finished = Boolean(end && end < today);

        const summary: EventSummary = {
          season,
          code: event.code,
          name: event.name,
          divisionCode: event.divisionCode,
          type: event.typeName ?? event.type,
          regionCode: event.regionCode,
          venue: event.venue,
          address: event.address,
          city: event.city,
          state: event.stateprov,
          country: event.country,
          timezone: event.timezone,
          startDate: start,
          endDate: end,
          started,
          ongoing: started && !finished,
          finished,
          remote: event.remote,
          fieldCount: event.fieldCount,
          liveStream: event.liveStreamUrl,
          website: event.website,
          source: 'ftc-events',
          activity: finished ? 'completed' : started ? 'live' : 'upcoming',
        };

        // Рейтинг есть только у турнира, который уже начался.
        const ranking = started
          ? (await loadRankings(stats, season, event.code)).find((row) => row.teamNumber === teamNumber) ?? null
          : null;

        let opr: number | null = null;
        let autoOpr: number | null = null;
        let teleOpr: number | null = null;
        let endgameOpr: number | null = null;
        let maxScore: number | null = null;
        let scheduleTilt: number | null = null;

        if (started && season === requestedSeason) {
          const matches = await loadMatches(stats, season, event.code);
          const field = oprFromMatches(matches);
          const row = field.get(teamNumber);
          opr = row ? row.npOpr : null;
          autoOpr = row ? row.autoOpr : null;
          teleOpr = row ? row.teleOpr : null;
          endgameOpr = row ? row.endgameOpr : null;
          const spread = spreadFromMatches(matches).get(teamNumber);
          maxScore = spread ? spread.maxScore : null;
          scheduleTilt = scheduleTiltFor(toTeamMatchViews(matches, teamNumber), field);
        }

        return {
          summary,
          pending: !ranking,
          performance: {
            season,
            eventCode: event.code,
            eventName: summary.name,
            rank: ranking ? ranking.rank : null,
            rankingPoints: ranking ? ranking.rankingPoints : 0,
            record: ranking ? ranking.record : { wins: 0, losses: 0, ties: 0 },
            matchesPlayed: ranking ? ranking.matchesPlayed : 0,
            avgScore: ranking ? ranking.avgScore : null,
            opr,
            autoOpr,
            teleOpr,
            endgameOpr,
            maxScore,
            scheduleTilt,
            startDate: summary.startDate,
            finished: summary.finished,
          },
        };
      }),
    ),
  );

  /**
   * Родительские турниры чемпионата не выбрасываются.
   *
   * Чемпионат публикуется как родитель плюс по турниру на дивизион, и его
   * хочется убрать как дубль. Но FIRST перечисляет оба, а награды висят на
   * родителе: Control Award команды 32728 -- на самом чемпионате Центральной
   * Азии, а не на дивизионе Janibek.
   */
  const careerEvents = built.sort(
    (a, b) =>
      (b.summary.startDate ?? '').localeCompare(a.summary.startDate ?? '') || b.summary.season - a.summary.season,
  );

  const seasons = [...new Set(careerEvents.map((entry) => entry.summary.season))].sort((a, b) => b - a);

  const pick =
    (preferredEventCode && careerEvents.find((entry) => entry.summary.code === preferredEventCode)?.summary) ||
    careerEvents.find((entry) => entry.summary.season === requestedSeason && entry.summary.activity === 'live')
      ?.summary ||
    careerEvents.find((entry) => entry.summary.activity === 'live')?.summary ||
    [...careerEvents].reverse().find((entry) => entry.summary.activity === 'upcoming')?.summary ||
    careerEvents.find((entry) => entry.summary.season === requestedSeason)?.summary ||
    careerEvents[0]?.summary ||
    null;

  const openedSeason = pick ? pick.season : requestedSeason;

  if (pick) {
    const chosen = pick;
    void persist('event.upsert', (db) =>
      db.event.upsert({
        where: { season_code: { season: chosen.season, code: chosen.code } },
        create: {
          season: chosen.season,
          code: chosen.code,
          name: chosen.name,
          type: chosen.type,
          regionCode: chosen.regionCode,
          venue: chosen.venue,
          address: chosen.address,
          city: chosen.city,
          state: chosen.state,
          country: chosen.country,
          timezone: chosen.timezone,
          startDate: chosen.startDate ? new Date(chosen.startDate) : null,
          endDate: chosen.endDate ? new Date(chosen.endDate) : null,
          started: chosen.started,
          ongoing: chosen.ongoing,
          finished: chosen.finished,
          remote: chosen.remote,
          fieldCount: chosen.fieldCount,
          liveStream: chosen.liveStream,
          source: 'FTC_EVENTS',
        },
        update: {
          name: chosen.name,
          started: chosen.started,
          ongoing: chosen.ongoing,
          finished: chosen.finished,
          syncedAt: new Date(),
        },
      }),
    );
  }

  const recordBySeason = new Map<number, RecordLine>();
  for (const season of seasons) {
    recordBySeason.set(
      season,
      aggregateRecord(
        careerEvents.filter((entry) => entry.summary.season === season).map((entry) => entry.performance.record),
      ),
    );
  }

  return {
    events: careerEvents,
    seasons,
    current: pick,
    currentSeason: openedSeason,
    careerRecord: aggregateRecord(careerEvents.map((entry) => entry.performance.record)),
    recordBySeason,
  };
}

// ---------------------------------------------------------------------------
// Record book
// ---------------------------------------------------------------------------
