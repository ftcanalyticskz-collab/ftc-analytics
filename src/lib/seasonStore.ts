import { STALE, cached, cacheExpire, cacheInvalidate } from './cache';
import { config } from './config';
import { liveDb } from './db';
import { createEpa } from './epa';
import { loadSeasonEvents, type SeasonEvent } from './eventList';
import { COUNTRY_SENTINEL } from './regions';
import { scanEvent, scanSeason, type ScanAllianceRow, type ScanTeamRow } from './seasonScan';
import { snapshotAlliances, snapshotRows } from './worldRankingsSnapshot';

/**
 * Сезон целиком, посчитанный заранее.
 *
 * Живой проход (`seasonScan`) считает регион на лету -- это несколько десятков
 * турниров и пара секунд. Мир -- это шестьсот с лишним начавшихся турниров и
 * около пяти тысяч запросов к FIRST: столько ответ страницы не ждёт. Поэтому
 * мир считается в фоне, турнир за турниром, и ложится в базу; страницы читают
 * уже посчитанное.
 *
 * Проход прерываемый: каждый вызов берёт столько турниров, сколько успевает за
 * отведённое время, и помечает сделанное. Закончившийся турнир больше не
 * меняется, поэтому второй раз его не читают -- после первого заполнения
 * ежедневная работа это только то, что шло на этой неделе.
 */

/** Сколько турниров считать одновременно. Каждый -- семь запросов к FIRST. */
const CONCURRENCY = 5;

/**
 * Через сколько дней после конца турнир считается закрытым.
 *
 * Не в тот же день: итоги и награды FIRST иногда досылает позже, и турнир,
 * закрытый вечером последнего дня, остался бы без них навсегда.
 */
const SETTLE_DAYS = 3;

/**
 * Как часто перечитывать ещё не закрытый турнир.
 *
 * Идущий сегодня -- чаще: его счёт меняется каждые несколько минут, и рейтинг,
 * отставший на полчаса, в день этапа заметен. Закончившийся, но ещё не
 * закрытый, столько ждать может.
 */
const STALE_MS = { live: 10 * 60 * 1000, other: 30 * 60 * 1000 };

export interface RefreshResult {
  season: number;
  /** Сколько турниров прошли в этот раз. */
  scanned: number;
  /** Сколько ещё ждёт своей очереди. */
  pending: number;
  teams: number;
  matches: number;
  durationMs: number;
  stored: boolean;
}

async function pool<T>(items: T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      for (;;) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        await run(items[index]);
      }
    }),
  );
}

function settledBy(event: SeasonEvent, now: Date): boolean {
  if (!event.end) return false;
  const ended = new Date(`${event.end}T23:59:59Z`).getTime();
  return now.getTime() - ended > SETTLE_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Пройти столько турниров сезона, сколько успеется.
 *
 * `budgetMs` -- не жёсткий предел, а условие продолжать: начатую пачку проход
 * всегда дописывает, чтобы турнир не остался записанным наполовину.
 */
/**
 * Сбрасывает всё, что посчитано по сезону целиком, после того как скан его
 * переписал.
 *
 * Раньше скан писал в базу, а каждый из этих TTL-кэшей (`cached()` в
 * `cache.ts`, без побочной инвалидации) продолжал отдавать снимок до
 * истечения своего срока -- до 15 минут, в течение которых мировое место
 * команды могло то появляться, то пропадать в зависимости от того, что
 * успело устареть. `recap:` сброшен целиком, не по сезону: ключ -- это
 * `recap:{команда}:{сезон}`, а не наоборот, и команд слишком много, чтобы
 * знать их список здесь.
 */
function invalidateSeasonCaches(season: number): void {
  for (const prefix of [
    'storedTeams',
    'worldRank',
    'countryRank',
    'metricRanks',
    'eventStrength',
    'eliteTeams',
    'seasonScan',
    'seasonRegions',
    'highlights',
    'registryCounts',
    'bestDuo',
    'resultRegionCounts',
  ]) {
    cacheInvalidate(`${prefix}:${season}`);
  }
  cacheInvalidate('recap:');
  // Records, events and teams build fast: drop them, so nobody is shown a beaten record. The world tables are slow and are renewed behind the visitor's back.
  for (const key of ['mreg-4', 'mnew', 'mt-5', 'mt-max-2', 'ed', 'team-6']) cacheInvalidate(`concept-${key}:${season}`);
  cacheExpire(new RegExp(`^concept-[\\w-]+:${season}\\b|^concept-(ranks|career)`));
}

export async function refreshSeason(
  season: number,
  {
    budgetMs = 40_000,
    limit = 400,
    live = false,
    only,
  }: { budgetMs?: number; limit?: number; live?: boolean; only?: string } = {},
): Promise<RefreshResult> {
  const started = Date.now();
  const db = await liveDb();

  if (!db) {
    return { season, scanned: 0, pending: 0, teams: 0, matches: 0, durationMs: 0, stored: false };
  }

  const now = new Date();
  const all = await loadSeasonEvents(season);
  /**
   * Тот же код турнира иногда приходит от провайдера дважды (повтор на
   * границе страниц). Без этого два потока пула переписывали одну и ту же
   * строку одновременно -- «удалить, затем вставить» на одном ключе гонка,
   * и вторая вставка падала на уникальности, которую первая только что сама
   * восстановила.
   */
  const byCode = new Map(all.map((event) => [event.code, event]));
  // `live` -- это и есть liveSync: только то, что идёт сегодня, и без ожидания.
  // `only` reads one event again, a closed one too: FIRST sometimes adds matches weeks later.
  const playable = [...byCode.values()].filter((event) =>
    only ? event.code === only : live ? event.activity === 'live' : event.activity !== 'upcoming',
  );

  const state = new Map(
    (await db.seasonScanState.findMany({ where: { season } })).map((row) => [row.eventCode, row]),
  );

  /**
   * Сначала то, чего в базе ещё нет, и свежее раньше старого: первый проход
   * растянут на несколько вызовов, и всё это время страницы должны показывать
   * хотя бы последние турниры, а не пустоту.
   */
  const queue = playable
    .filter((event) => {
      const seen = state.get(event.code);
      if (!seen || only) return true;
      if (seen.settled) return false;
      if (live) return true;
      const wait = event.activity === 'live' ? STALE_MS.live : STALE_MS.other;
      return now.getTime() - seen.scannedAt.getTime() > wait;
    })
    .sort((a, b) => {
      const known = (event: SeasonEvent) => (state.has(event.code) ? 1 : 0);
      return known(a) - known(b) || (b.start ?? '').localeCompare(a.start ?? '');
    });

  const batch = queue.slice(0, limit);
  let scanned = 0;
  let teams = 0;
  let matches = 0;

  await pool(batch, CONCURRENCY, async (event) => {
    if (Date.now() - started > budgetMs) return;

    let result;
    try {
      result = await scanEvent(season, event);
    } catch {
      // Турнир, который FIRST сейчас не отдал, просто остаётся в очереди.
      return;
    }
    // FIRST went quiet: an empty answer must not wipe matches already stored; the event stays queued.
    if (!result.alliances.length && state.get(event.code)?.matches) return;

    const teamRows = result.teams.map((row) => ({
      season,
      teamNumber: row.teamNumber,
      eventCode: row.eventCode,
      region: event.region,
      name: row.name,
      city: row.city,
      state: row.state,
      country: row.country,
      eventName: row.eventName,
      eventStart: row.eventStart,
      eventEnd: row.eventEnd,
      npOpr: row.npOpr,
      autoOpr: row.autoOpr,
      dcOpr: row.dcOpr,
      totalOpr: row.totalOpr,
      dpr: row.dpr,
      ccwm: row.ccwm,
      teleOpr: row.teleOpr,
      endgameOpr: row.endgameOpr,
      npAvg: row.npAvg,
      npMax: row.npMax,
      npDev: row.npDev,
      rank: row.rank,
      wins: row.wins,
      losses: row.losses,
      ties: row.ties,
    }));

    const matchRows = result.alliances.map((row) => ({
      season,
      eventCode: row.eventCode,
      matchKey: `${row.level}:${row.series}:${row.matchNumber}:${row.alliance}`,
      region: event.region,
      alliance: row.alliance,
      teams: row.teams,
      opponents: row.opponents,
      npPoints: row.npPoints,
      totalPoints: row.totalPoints,
      autoPoints: row.autoPoints,
      telePoints: row.telePoints,
      endgamePoints: row.endgamePoints,
      penaltyPoints: row.penaltyPoints,
      opponentTotal: row.opponentTotal,
      eventName: row.eventName,
      place: row.place,
      date: row.date,
      matchNumber: row.matchNumber,
      series: row.series,
      level: row.level,
    }));

    /**
     * Турнир переписывается целиком, одной транзакцией.
     *
     * Матч могут переиграть, а команду снять, и тогда строка, оставшаяся от
     * прошлого прохода, навсегда осталась бы в рекордах. Транзакция нужна,
     * чтобы между удалением и записью страница не увидела турнир пустым.
     */
    await db.$transaction([
      db.seasonTeamStat.deleteMany({ where: { season, eventCode: event.code } }),
      db.seasonMatchStat.deleteMany({ where: { season, eventCode: event.code } }),
      db.seasonTeamStat.createMany({ data: teamRows }),
      db.seasonMatchStat.createMany({ data: matchRows }),
      db.seasonScanState.upsert({
        where: { season_eventCode: { season, eventCode: event.code } },
        create: {
          season,
          eventCode: event.code,
          scannedAt: new Date(),
          settled: settledBy(event, now),
          teams: teamRows.length,
          matches: matchRows.length,
        },
        update: {
          scannedAt: new Date(),
          settled: settledBy(event, now),
          teams: teamRows.length,
          matches: matchRows.length,
        },
      }),
    ]);

    scanned += 1;
    teams += teamRows.length;
    matches += matchRows.length;
  });

  // Сезонный рейтинг зависит от всех матчей сразу, поэтому пересчёт -- после пачки.
  if (matches > 0) await refreshEpa(season);
  if (scanned > 0) invalidateSeasonCaches(season);

  return {
    season,
    scanned,
    pending: Math.max(0, queue.length - scanned),
    teams,
    matches,
    durationMs: Date.now() - started,
    stored: true,
  };
}

/**
 * Пересчёт сезонной EPA по матчам, уже лежащим в базе.
 *
 * Отдельным проходом, а не внутри турнира: рейтинг идёт по матчам в порядке
 * времени через весь сезон, и ноябрьский турнир меняет числа команды, игравшей
 * в октябре. Зато считать его не из чего, кроме своей же базы, -- сети здесь
 * нет совсем.
 */
export async function refreshEpa(season: number): Promise<number> {
  const db = await liveDb();
  if (!db) return 0;

  // Compact JSON, read part by part, for the same reason as in storedTeamRows: this runs every hour on the same small server.
  const parts = await db.$queryRawUnsafe<{ j: string }[]>(
    `SELECT json_agg(json_build_array("eventCode", "matchNumber", (SELECT json_agg(x->'number') FROM jsonb_array_elements(teams) x), "npPoints", "autoPoints", "endgamePoints", date)
              ORDER BY "eventCode", "matchNumber", alliance DESC)::text j
       FROM season_match_stats WHERE season = $1 AND level = 'qualification' AND "npPoints" IS NOT NULL AND jsonb_typeof(teams) = 'array'
      GROUP BY abs(hashtext("eventCode") % 12)`, season);

  interface Side { lineup: number[]; np: number; auto: number; endgame: number }
  const byMatch = new Map<string, { date: string; sides: Side[] }>();

  type Row = [event: string, match: number, lineup: number[] | null, np: number, auto: number | null, endgame: number | null, date: string | null];
  for (const { j } of parts) for (const [event, match, lineup, np, auto, endgame, date] of JSON.parse(j) as Row[]) {
    if (!lineup) continue;

    const key = `${event}:${match}`;
    let entry = byMatch.get(key);
    if (!entry) byMatch.set(key, (entry = { date: date ?? '', sides: [] }));
    entry.sides.push({ lineup, np, auto: auto ?? 0, endgame: endgame ?? 0 });
  }

  const order = [...byMatch.entries()].sort(
    (a, b) => a[1].date.localeCompare(b[1].date) || a[0].localeCompare(b[0]),
  );

  const run = createEpa();
  for (const [, match] of order) for (const side of match.sides) run.observe(side);

  const data = [...run.rows().values()].map((row) => ({
    season,
    teamNumber: row.teamNumber,
    epa: row.epa,
    autoEpa: row.autoEpa,
    endgameEpa: row.endgameEpa,
    matches: row.matches,
  }));

  await db.$transaction([
    db.seasonTeamEpa.deleteMany({ where: { season } }),
    db.seasonTeamEpa.createMany({ data }),
  ]);

  // Covers the standalone `?epa=1` call; `refreshSeason` also invalidates
  // after its own writes, so the call from there is a harmless repeat.
  invalidateSeasonCaches(season);

  return data.length;
}

/**
 * Строки рейтинга из базы.
 *
 * Регион целиком, а не страница: место в рейтинге считается по лучшему
 * турниру каждой команды, то есть зависит от всех строк сразу, а не от той
 * пачки, что попала на экран. Весь сезон мира -- это около двадцати тысяч
 * строк, один запрос раз в четверть часа.
 */
/**
 * A region filter for a stored-row query, the one place both tables need it.
 *
 * `region` is the provider's own per-event code (`USTXCE`, `CAAB`...) -- rows
 * never carry `UnitedStates` or `Canada` literally, so those whole-country
 * sentinels have to go through the row's own `country` field instead.
 */
function regionWhere(region: string): { region: string } | { country: string } | Record<string, never> {
  if (!region || region === 'All') return {};
  const country = COUNTRY_SENTINEL[region];
  return country ? { country } : { region };
}

/** The columns of a stored row, in the order they are read. */
const ROW_FIELDS = ['teamNumber', 'name', 'city', 'state', 'country', 'eventCode', 'eventName', 'eventStart', 'eventEnd', 'npOpr', 'autoOpr', 'dcOpr', 'totalOpr', 'dpr', 'ccwm', 'epa',
  'teleOpr', 'endgameOpr', 'npAvg', 'npMax', 'npDev', 'rank', 'wins', 'losses', 'ties'] as const satisfies readonly (keyof ScanTeamRow)[];

export async function storedTeamRows(season: number, region: string): Promise<ScanTeamRow[] | null> {
  const db = await liveDb();
  if (!db) return snapshotRows(season, region);

  return cached(
    `storedTeams:${season}:${region}`,
    config.ttl.static,
    async () => {
    try {
      // JSON texts, parsed one after another, instead of findMany: 33,801 rows of 2025 took 180 MB while being read, more than a 512 MB server can spare.
      // 99901 and up are FIRST's demo teams.
      const [column, value] = Object.entries(regionWhere(region))[0] ?? [];
      const parts = await db.$queryRawUnsafe<{ j: string }[]>(
        `SELECT json_agg(json_build_array(${ROW_FIELDS.map((f) => (f === 'epa' ? 'e.epa' : `s."${f}"`)).join(', ')}) ORDER BY s."teamNumber", s."eventCode")::text j
           FROM season_team_stats s LEFT JOIN season_team_epa e USING (season, "teamNumber")
          WHERE s.season = $1 AND s."teamNumber" < 99900${column ? ` AND s."${column}" = $2` : ''}
          GROUP BY s."teamNumber" / 2000 ORDER BY s."teamNumber" / 2000`, season, ...(value ? [value] : []));
      if (!parts.length) return null;

      // A team's name, city and events repeat from row to row: every text is kept once.
      const texts = new Map<unknown, unknown>();
      const once = (x: unknown) => texts.get(x) ?? (texts.set(x, x), x);
      const out: ScanTeamRow[] = [];
      for (const { j } of parts) for (const r of JSON.parse(j) as unknown[][]) {
        // Written out field by field: a row filled in a loop takes three times the memory.
        out.push({ teamNumber: r[0], name: once(r[1]), city: once(r[2]), state: once(r[3]), country: once(r[4]), eventCode: once(r[5]), eventName: once(r[6]),
          eventStart: once(r[7]), eventEnd: once(r[8]), npOpr: r[9], autoOpr: r[10], dcOpr: r[11], totalOpr: r[12], dpr: r[13],
          ccwm: r[14], epa: r[15], teleOpr: r[16], endgameOpr: r[17], npAvg: r[18], npMax: r[19], npDev: r[20],
          rank: r[21], wins: r[22], losses: r[23], ties: r[24] } as ScanTeamRow);
      }
      return out;
    } catch {
      return null;
    }
    },
    // `null` здесь значит «нет строк в базе» или «запрос к базе упал» --
    // в обоих случаях это может быть минутный сбой, а не настоящее
    // отсутствие данных сезона (см. ту же причину в `eventStrength.ts`).
    // Держать такой ответ полные 15 минут значит держать весь рейтинг
    // мира пустым всё это время, даже если база уже снова отвечает.
    (value) => (value === null ? config.ttl.live : config.ttl.static),
  );
}

/**
 * Сколько команд с результатом сезона в каждом регионе.
 *
 * В отличие от `teamCountsByRegion` (реестр FIRST -- все заявленные команды),
 * здесь считаются только те, кто уже сыграл: ровно то подмножество, которое
 * показывает рейтинг команд. Иначе фильтр «страна» на этой странице обещал
 * команды, которых в самой таблице нет.
 */
export async function resultRegionCounts(season: number): Promise<Record<string, number>> {
  const db = await liveDb();
  if (!db) {
    const rows = snapshotRows(season, 'All');
    if (!rows) return {};
    const counts: Record<string, number> = {};
    const seen = new Set<string>();
    for (const row of rows) {
      const key = `${row.region}:${row.teamNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      counts[row.region] = (counts[row.region] ?? 0) + 1;
    }
    return counts;
  }

  return cached(`resultRegionCounts:${season}`, config.ttl.static, async () => {
    try {
      const rows = await db.seasonTeamStat.findMany({
        where: { season, region: { not: null } },
        select: { region: true, teamNumber: true },
        distinct: ['region', 'teamNumber'],
      });

      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (!row.region) continue;
        counts[row.region] = (counts[row.region] ?? 0) + 1;
      }
      return counts;
    } catch {
      return {};
    }
  });
}

/** По какому полю базы сортировать рекорды. */
export type StoredMatchSort = 'npPoints' | 'totalPoints' | 'autoPoints' | 'telePoints' | 'endgamePoints';

/**
 * Страница рекордов из базы.
 *
 * Здесь, в отличие от рейтинга, страница режется самой базой: место в списке
 * -- это просто позиция строки, и тащить в память полтораста тысяч матчей
 * мира ради двадцати пяти строк незачем.
 */
export async function storedMatchPage(
  season: number,
  region: string,
  sort: StoredMatchSort,
  desc: boolean,
  skip: number,
  take: number,
  /** Коды турниров, которыми ограничены рекорды, или null -- без ограничения. */
  codes: string[] | null = null,
): Promise<{ rows: ScanAllianceRow[]; total: number } | null> {
  const db = await liveDb();
  if (!db) {
    if (region !== 'All') return null;
    const snapshotAll = snapshotAlliances(season);
    if (!snapshotAll) return null;

    const wanted = codes ? new Set(codes) : null;
    const ordered = snapshotAll
      .filter((row) => row[sort] != null && (!wanted || wanted.has(row.eventCode)))
      .sort((a, b) => {
        const left = a[sort] ?? 0;
        const right = b[sort] ?? 0;
        if (left !== right) return desc ? right - left : left - right;
        return a.eventCode.localeCompare(b.eventCode) || a.matchNumber - b.matchNumber;
      });
    if (ordered.length === 0) return null;
    return { total: ordered.length, rows: ordered.slice(skip, skip + take) };
  }

  const where = {
    season,
    ...regionWhere(region),
    // Фильтр по типу турнира: своего поля для типа здесь нет, поэтому он
    // приходит списком кодов. Турниров в сезоне тысячи, а не сотни тысяч,
    // так что список целиком уходит в запрос.
    ...(codes ? { eventCode: { in: codes } } : {}),
    [sort]: { not: null },
  };

  try {
    const [total, rows] = await Promise.all([
      db.seasonMatchStat.count({ where }),
      db.seasonMatchStat.findMany({
        where,
        orderBy: [{ [sort]: desc ? 'desc' : 'asc' }, { eventCode: 'asc' }, { matchNumber: 'asc' }],
        skip,
        take,
      }),
    ]);

    if (total === 0) return null;

    return {
      total,
      rows: rows.map((row) => ({
        alliance: row.alliance === 'blue' ? 'blue' : 'red',
        teams: row.teams as ScanAllianceRow['teams'],
        opponents: row.opponents as ScanAllianceRow['opponents'],
        npPoints: row.npPoints,
        totalPoints: row.totalPoints,
        autoPoints: row.autoPoints,
        telePoints: row.telePoints,
        endgamePoints: row.endgamePoints,
        penaltyPoints: row.penaltyPoints,
        opponentTotal: row.opponentTotal,
        eventCode: row.eventCode,
        eventName: row.eventName,
        region: row.region,
        place: row.place,
        date: row.date,
        matchNumber: row.matchNumber,
        series: row.series,
        level: row.level,
      })),
    };
  } catch {
    return null;
  }
}

/** Сколько турниров сезона уже пройдено, а сколько ещё нет. */
export async function scanProgress(season: number): Promise<{ scanned: number; total: number } | null> {
  const db = await liveDb();
  if (!db) return null;

  try {
    const [scanned, all] = await Promise.all([
      db.seasonScanState.count({ where: { season } }),
      loadSeasonEvents(season),
    ]);
    return { scanned, total: all.filter((event) => event.activity !== 'upcoming').length };
  } catch {
    return null;
  }
}

/** Поля, по которым ведутся рекорды сезона. */
export const RECORD_FIELDS = ['npPoints', 'totalPoints', 'autoPoints', 'telePoints', 'endgamePoints'] as const;

export interface SeasonHighlights {
  /** Лучший альянс сезона по каждому полю. */
  best: Partial<Record<StoredMatchSort, ScanAllianceRow>>;
  topOpr: { teamNumber: number; teamName: string | null; eventCode: string } | null;
  /** Правда, если это мир из базы, а не запасной расчёт по одному региону. */
  worldwide: boolean;
}

/**
 * Рекорды сезона и лучший OPR -- для главной.
 *
 * Берутся из базы, то есть по всему миру. Пока база недоступна, то же самое
 * по снимку (`data/world-rankings/`) -- тоже весь мир, просто раз в день
 * свежий, а не на лету. Нет и снимка для сезона -- тогда уже один регион
 * на месте: лучше честный рекорд Казахстана, чем пустая главная.
 */
export async function seasonHighlights(season: number, fallbackRegion: string): Promise<SeasonHighlights> {
  const db = await liveDb();

  if (db) {
    // Пусто -- короткий TTL: иначе один заход до того, как фоновый проход
    // дошёл хоть до одного турнира, держал бы весь мир на региональной
    // заглушке все пятнадцать минут статичного кэша.
    const stored = await cached(`highlights:${season}`, config.ttl.static, async () => {
      try {
        const picked = await Promise.all(
          RECORD_FIELDS.map((field) => storedMatchPage(season, 'All', field, true, 0, 1)),
        );
        if (picked.every((entry) => entry === null)) return null;

        const best: SeasonHighlights['best'] = {};
        RECORD_FIELDS.forEach((field, index) => {
          const row = picked[index]?.rows[0];
          if (row) best[field] = row;
        });

        const leader = await db.seasonTeamStat.findFirst({
          where: { season, npOpr: { not: null } },
          orderBy: { npOpr: 'desc' },
        });

        return {
          best,
          topOpr: leader
            ? { teamNumber: leader.teamNumber, teamName: leader.name, eventCode: leader.eventCode }
            : null,
          worldwide: true,
        } satisfies SeasonHighlights;
      } catch {
        return null;
      }
    }, (value) => (value === null ? config.ttl.live : config.ttl.static), STALE);

    if (stored) return stored;
  }

  const snapshotAll = snapshotAlliances(season);
  if (snapshotAll) {
    const best: SeasonHighlights['best'] = {};
    for (const field of RECORD_FIELDS) {
      let top: ScanAllianceRow | null = null;
      for (const row of snapshotAll) {
        const value = row[field];
        if (value == null) continue;
        const current = top?.[field];
        if (current == null || value > current) top = row;
      }
      if (top) best[field] = top;
    }

    let topOpr: SeasonHighlights['topOpr'] = null;
    let bestOpr = -Infinity;
    for (const row of snapshotRows(season, 'All') ?? []) {
      if (row.npOpr == null || row.npOpr <= bestOpr) continue;
      bestOpr = row.npOpr;
      topOpr = { teamNumber: row.teamNumber, teamName: row.name, eventCode: row.eventCode };
    }

    return { best, topOpr, worldwide: true };
  }

  const scan = await scanSeason(season, fallbackRegion).catch(() => null);
  const best: SeasonHighlights['best'] = {};

  for (const field of RECORD_FIELDS) {
    let top: ScanAllianceRow | null = null;
    for (const row of scan?.alliances ?? []) {
      const value = row[field];
      if (value == null) continue;
      const current = top?.[field];
      if (current == null || value > current) top = row;
    }
    if (top) best[field] = top;
  }

  let topOpr: SeasonHighlights['topOpr'] = null;
  let bestOpr = -Infinity;
  for (const row of scan?.teams ?? []) {
    if (row.npOpr == null || row.npOpr <= bestOpr) continue;
    bestOpr = row.npOpr;
    topOpr = { teamNumber: row.teamNumber, teamName: row.name, eventCode: row.eventCode };
  }

  return { best, topOpr, worldwide: false };
}

/** Место команды в мире и из скольких. */
export interface WorldRank {
  rank: number;
  outOf: number;
}

/**
 * Мировой рейтинг сезона: по лучшему турниру каждой команды.
 *
 * Считается один раз на сезон и держится в кэше: это та же выборка, которую
 * читает страница рейтинга, просто свёрнутая до «команда -- её лучший OPR».
 * Так же считают FTC Scout и ftsee.app -- оба берут пик сезона, а не форму
 * последнего турнира.
 * Пока фоновый проход не заполнил базу, мирового места нет -- и тогда в
 * таблице стоит прочерк, а не придуманное число.
 */
export async function worldRanking(season: number): Promise<Map<number, WorldRank>> {
  return cached(`worldRank:${season}`, config.ttl.static, async () => {
    const rows = await storedTeamRows(season, 'All');
    const best = new Map<number, number>();

    for (const row of rows ?? []) {
      if (row.npOpr == null) continue;
      const current = best.get(row.teamNumber);
      if (current == null || row.npOpr > current) best.set(row.teamNumber, row.npOpr);
    }

    const ordered = [...best.entries()].sort((a, b) => b[1] - a[1]);
    const outOf = ordered.length;

    return new Map(ordered.map(([teamNumber], index) => [teamNumber, { rank: index + 1, outOf }]));
  }, (value) => (value.size === 0 ? config.ttl.live : config.ttl.static), STALE);
}

/** Сколько команд с результатами в регионе и в мире. */
export async function rankedCounts(
  season: number,
  region: string,
): Promise<{ ranked: number; rankedWorld: number } | null> {
  const world = await worldRanking(season);
  if (world.size === 0) return null;

  if (!region || region === 'All') return { ranked: world.size, rankedWorld: world.size };

  const rows = await storedTeamRows(season, region);
  if (!rows) return { ranked: 0, rankedWorld: world.size };

  return { ranked: new Set(rows.map((row) => row.teamNumber)).size, rankedWorld: world.size };
}

/** Какие величины команды мы умеем ранжировать по миру. */
export const WORLD_METRICS = ['totalOpr', 'npOpr', 'autoOpr', 'teleOpr', 'endgameOpr', 'npMax'] as const;
export type WorldMetric = (typeof WORLD_METRICS)[number];

export interface MetricStanding {
  /** Лучшее значение команды за сезон. */
  value: number | null;
  rank: number | null;
  outOf: number | null;
  /** Доля отранжированных команд, которых команда опережает: 0..1. */
  percentile: number | null;
}

/**
 * Места команды в мире по каждой величине.
 *
 * Берётся лучший турнир команды в каждой величине отдельно: сильнейший автоном
 * и сильнейший финал матча бывают на разных этапах, и сводить их к одному
 * турниру значило бы занижать и то, и другое.
 *
 * Считается один раз на сезон на всю таблицу и держится в кэше -- страница
 * команды из него только читает свою строку.
 */
export async function metricStandings(
  season: number,
  teamNumber: number,
  /**
   * Собственные значения команды, если страница их уже посчитала.
   *
   * Нужны для команды, до турнира которой фоновый проход ещё не дошёл: в
   * хранилище её нет, а npOPR у страницы есть, и место по нему считается.
   */
  mine?: Partial<Record<WorldMetric, number | null>>,
): Promise<Record<WorldMetric, MetricStanding>> {
  const table = await cached(`metricRanks:${season}`, config.ttl.static, async () => {
    const rows = await storedTeamRows(season, 'All');
    const out = {} as Record<WorldMetric, Map<number, { rank: number; outOf: number; value: number }>>;

    for (const metric of WORLD_METRICS) {
      const best = new Map<number, number>();
      for (const row of rows ?? []) {
        const value = row[metric];
        if (value == null) continue;
        const current = best.get(row.teamNumber);
        if (current == null || value > current) best.set(row.teamNumber, value);
      }

      const ordered = [...best.entries()].sort((a, b) => b[1] - a[1]);
      out[metric] = new Map(
        ordered.map(([team, value], index) => [team, { rank: index + 1, outOf: ordered.length, value }]),
      );
    }

    return out;
  }, (out) => (WORLD_METRICS.every((metric) => out[metric].size === 0) ? config.ttl.live : config.ttl.static), STALE);

  const empty: MetricStanding = { value: null, rank: null, outOf: null, percentile: null };
  const place = (value: number, rank: number, outOf: number): MetricStanding => ({
    value,
    rank,
    outOf,
    // Первое место из тысячи -- 100%, последнее -- не ноль, а 1/1000.
    percentile: outOf > 0 ? (outOf - rank + 1) / outOf : null,
  });
  const result = {} as Record<WorldMetric, MetricStanding>;

  for (const metric of WORLD_METRICS) {
    const found = table[metric]?.get(teamNumber);
    const own = mine?.[metric];

    /**
     * Фоновый проход не поспевает за живым турниром: команда играет сейчас,
     * её npOPR на странице уже выше, чем то, что лежит в хранилище с прошлого
     * прохода, а место всё ещё считалось по старому значению -- 37-е при
     * npOPR, которому среди текущих соперников место в районе 20-х. Разница
     * считается заново, когда своё свежее значение выше того, что в снимке.
     */
    if (found && (own == null || own <= found.value)) {
      result[metric] = place(found.value, found.rank, found.outOf);
      continue;
    }

    if (own == null) {
      result[metric] = empty;
      continue;
    }

    const field = [...(table[metric]?.entries() ?? [])]
      .filter(([team]) => team !== teamNumber)
      .map(([, entry]) => entry);
    result[metric] = place(own, field.filter((entry) => entry.value > own).length + 1, field.length + 1);
  }

  return result;
}

/**
 * Сколько матчей сезона лежит в хранилище.
 *
 * В базе хранится по строке на альянс, то есть две на матч -- отсюда деление.
 * Сезон, до которого фоновый проход не доходил, даёт null: пусто здесь значит
 * «не считали», а не «матчей не было».
 */
export async function storedMatchCount(season: number): Promise<number | null> {
  const db = await liveDb();
  if (!db) return null;

  try {
    const rows = await db.seasonMatchStat.count({ where: { season } });
    return rows > 0 ? Math.round(rows / 2) : null;
  } catch {
    return null;
  }
}
