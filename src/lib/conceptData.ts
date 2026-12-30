import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cached } from './cache';
import { conceptDb } from './db';
import { countryCode } from './flags';
import { CURRENT_SEASON, SEASONS } from './seasons';
import { getMatchScores, getRankings, getTeamAwards, getTeamEvents } from './providers/ftcEvents';
import { loadSeasonEvents } from './eventList';
import { scanProgress } from './seasonStore';
import { getTickets } from './tickets';
import { robotPhoto, teamInstagram } from './teamMedia';

/** Season results without FIRST's own "Off-Season Demo Team" entries (99901, 99902, 99999). */
const STATS = '(SELECT * FROM season_team_stats WHERE "teamNumber" < 99900)';
/** Qualification record of a team at one event, counted from its matches: for a league meet FIRST's own ranking gives the record of the whole league. */
const REC = `(SELECT "eventCode", (x->>'number')::int "teamNumber", COUNT(*) FILTER (WHERE "totalPoints" > "opponentTotal")::int w,
    COUNT(*) FILTER (WHERE "totalPoints" < "opponentTotal")::int l, COUNT(*) FILTER (WHERE "totalPoints" = "opponentTotal")::int t
   FROM season_match_stats, jsonb_array_elements(teams::jsonb) x WHERE season = $1 AND level = 'qualification' GROUP BY 1, 2)`;

/**
 * Данные главной страницы (концепта) за один сезон -- из нашей базы, которую
 * наполняет проход по официальному API FIRST.
 *
 * Каждый запрос узкий: топ-30, топ-8 матчей, по пять на рекорд. Старый
 * рейтинг читал всю таблицу сезона (тысячи строк с удалённой базы) на каждый
 * заход -- отсюда и были его 19 секунд.
 */

export interface ConceptTeam {
  r: number; n: number; m: string; c: string | null; s: string | null; ct: string | null;
  np: number; au: number; te: number; en: number; mx: number | null; avg: number | null;
  ev: string; ec: string; ed: string; w: number; l: number; t: number; e: number; lg: string | null;
}
export interface ConceptMatch {
  p: number; au: number; te: number; en: number; opp: number; lv: string; ev: string; d: string;
  tm: { n: number; m: string; g: string | null }[];
  /** Протокол матча: итог с фолами, фолы в пользу, сторона, номер; соперник -- то же. */
  tot: number | null; fo: number | null; side: string; no: string;
  /** Код турнира и ключ матча без стороны -- для протокола из API FIRST. */
  ec: string; key: string;
  o: { p: number; au: number; te: number; en: number; tot: number | null; fo: number | null;
       tm: { n: number; m: string; g: string | null }[] } | null;
}
export interface ConceptRecord { n: number; m: string; c: string | null; s: string | null; g: string | null; v: string; sub: string }

export interface ConceptData {
  season: number;
  /** Нет строк в базе -- сезон ещё не загружен. */
  empty: boolean;
  teams: number;
  events: number;
  alliances: number;
  asOf: string | null;
  houston: { secured: number; slots: number } | null;
  /** Сколько турниров сезона уже в базе; null -- не удалось узнать. */
  progress: { scanned: number; total: number } | null;
  top: ConceptTeam[];
  mt: ConceptMatch[];
  /** Наибольшее значение каждого столбца Top Matches: по нему длина полосы. */
  mm: MatchMax | null; ms: MatchStats | null;
  rec: { wins: ConceptRecord[]; auto: ConceptRecord[]; avg: ConceptRecord[] };
  latest: { k: string; d: string; e: string; c: string | null; n: number; m: string; o: number; g: string | null }[];
  pulse: [string, number][];
  countries: { name: string; teams: number; c: string | null }[];
  leader: {
    photo: string | null; instagram: string | null;
    winRate: [number, number][]; awards: [number, number][];
  } | null;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let logoFiles: Map<number, string> | null = null;
/** Расширение файла логотипа в `public/team-logos`. У многих команд их два: 400 px и старый 40 px -- берётся больший. */
export function logoExt(team: number): string | null {
  if (!logoFiles) {
    logoFiles = new Map();
    try {
      const dir = join(process.cwd(), 'public', 'team-logos'), size = new Map<number, number>();
      for (const f of readdirSync(dir)) {
        const m = /^(\d+)\.(png|jpe?g|webp|svg)$/i.exec(f);
        if (!m) continue;
        const team = Number(m[1]), bytes = statSync(join(dir, f)).size;
        if (bytes > (size.get(team) ?? 0)) { size.set(team, bytes); logoFiles.set(team, m[2]); }
      }
    } catch { /* нет папки -- у всех будет аватар FIRST */ }
  }
  return logoFiles.get(team) ?? null;
}

const flag = (country: string | null) => countryCode(country);
const round1 = (v: number | null | undefined) => (v == null ? 0 : Math.round(v * 10) / 10);
const COUNTRY_NAME: Record<string, string> = { USA: 'United States' };

type Row = Record<string, unknown>;

/*
 * Не больше трёх запросов главной разом. Пул базы -- пять соединений
 * (connection_limit=5). Когда главная занимала все, проверка `SELECT 1`
 * ждала в очереди дольше своих 3 с, сайт решал, что база лежит, и отдавал
 * пустую страницу. Два соединения остаются проверке и остальным страницам.
 */
let busy = 0;
const waiting: (() => void)[] = [];
async function slot<T>(run: () => Promise<T>): Promise<T> {
  if (busy >= 3) await new Promise<void>((r) => waiting.push(r));
  busy++;
  try { return await run().catch((e: { code?: string }) => { if (!/^P10(01|17)$/.test(e?.code ?? '')) throw e; return new Promise<void>((r) => setTimeout(r, 1000)).then(run); }); } finally { busy--; waiting.shift()?.(); }
}

function within<T>(p: Promise<T>, ms = 8000): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
const num = (v: unknown) => (typeof v === 'bigint' ? Number(v) : (v as number));

export function getConceptData(season: number): Promise<ConceptData> {
  // Не успели досчитать места на Houston или прогресс -- держим такой ответ
  // 15 с, а не 5 минут, чтобы следующий заход получил полный.
  return cached(`concept-5:${season}`, 300, () => build(season),
    // Пустой ответ тоже держим коротко: чаще всего это база не ответила на
    // проверку, а не сезон без данных, -- и пустая главная висела 5 минут.
    (d) => (d.empty || !d.progress ? 15 : 300));
}

/*
 * Места на Houston -- сотни запросов к FIRST, и каждый старый код пишет в
 * журнал базы. Считаются отдельно и держатся час: главная не ждёт их дольше
 * 3 с и не пересобирается ради них, а досчитанное подхватит следующая сборка.
 */
function houstonSeats(season: number) {
  return cached(`concept-hou:${season}`, 3600,
    () => getTickets(season, 'All', 'worlds').then((t) => ({ secured: t.secured, slots: t.slots })), undefined);
}

async function build(season: number): Promise<ConceptData> {
  const db = conceptDb();
  const blank: ConceptData = {
    season, empty: true, teams: 0, events: 0, alliances: 0, asOf: null, houston: null, progress: null,
    top: [], mt: [], mm: null, ms: null, rec: { wins: [], auto: [], avg: [] }, latest: [], pulse: [], countries: [], leader: null,
  };
  if (!db) return blank;
  const q = <T = Row>(sql: string, ...args: unknown[]) => slot(() => db.$queryRawUnsafe<T[]>(sql, ...args));

  /*
   * Все запросы разом, а не по очереди: друг от друга они не зависят, а
   * каждый ждёт удалённую базу 0,6-1,4 с. По очереди выходило ~6,5 с, разом --
   * время самого долгого. Холодный первый заход этим и тормозил.
   */
  const topP = q(
    // Лучшее выступление каждой команды по npOPR, и её сезон целиком рядом.
    `WITH best AS (
       SELECT DISTINCT ON ("teamNumber") * FROM ${STATS} x
        WHERE season = $1 AND "npOpr" IS NOT NULL
        ORDER BY "teamNumber", "npOpr" DESC),
     agg AS (
       SELECT "teamNumber", COALESCE(SUM(m.w), 0) w, COALESCE(SUM(m.l), 0) l, COALESCE(SUM(m.t), 0) t, COUNT(m.w) e
         FROM ${STATS} x LEFT JOIN ${REC} m USING ("teamNumber", "eventCode") WHERE season = $1 GROUP BY "teamNumber")
     SELECT b.*, a.w, a.l, a.t, a.e FROM best b JOIN agg a USING ("teamNumber")
      ORDER BY b."npOpr" DESC LIMIT 30`, season);
  // История лидера стартует, как только известен лидер, -- не ждёт остальных.
  const historyP = topP.then((rows) => rows[0]
    ? leaderHistory(db, num(rows[0].teamNumber), season, num(rows[0].w), num(rows[0].l), num(rows[0].t))
    : { winRate: [], awards: [] });

  const recBy = (col: string) => q(
    `SELECT DISTINCT ON (s."teamNumber") s."teamNumber", s.name, s.country, s.state, s."eventName", s.${col} v
       FROM ${STATS} s WHERE season = $1 AND s.${col} IS NOT NULL
      ORDER BY s."teamNumber", s.${col} DESC`, season)
    .then((rows) => rows.sort((a, b) => num(b.v) - num(a.v)).slice(0, 5));

  const [[totals], top, history, matches, wins, auto, avg, latest, pulse, countries, houston, progress] = await Promise.all([
    q(`SELECT COUNT(DISTINCT "teamNumber") FILTER (WHERE "npOpr" IS NOT NULL) teams,
              (SELECT COUNT(*) FROM (SELECT "eventCode" FROM season_match_stats WHERE season = $1 UNION SELECT "eventCode" FROM season_team_stats WHERE season = $1 AND "npOpr" IS NOT NULL) e) events, MAX("eventEnd") FILTER (WHERE "npOpr" IS NOT NULL) last
         FROM ${STATS} x WHERE season = $1`, season),
    topP,
    historyP,
    getConceptMatches(season, 1),
    // Больше всего побед на одном турнире без единого поражения.
    q(`SELECT DISTINCT ON ("teamNumber") "teamNumber", name, country, state, "eventName", m.w v
         FROM ${STATS} x JOIN ${REC} m USING ("teamNumber", "eventCode") WHERE season = $1 AND m.l = 0 AND m.w > 0
        ORDER BY "teamNumber", m.w DESC`, season)
      .then((rows) => rows.sort((a, b) => num(b.v) - num(a.v)).slice(0, 5)),
    recBy('"autoOpr"'),
    recBy('"npAvg"'),
    // Последние сыгранные турниры и лучший робот каждого.
    q(`SELECT DISTINCT ON ("eventEnd", "eventCode") "eventEnd", "eventCode", "eventName", country, "teamNumber", name, "npOpr"
         FROM ${STATS} x WHERE season = $1 AND "eventEnd" IS NOT NULL AND "npOpr" IS NOT NULL
        ORDER BY "eventEnd" DESC, "eventCode", "npOpr" DESC LIMIT 14`, season),
    q(`SELECT "eventEnd" d, COUNT(DISTINCT "eventCode") n FROM ${STATS} x
        WHERE season = $1 AND "eventEnd" IS NOT NULL GROUP BY "eventEnd" ORDER BY "eventEnd" DESC LIMIT 10`, season),
    q(`SELECT country, COUNT(DISTINCT "teamNumber") n FROM ${STATS} x
        WHERE season = $1 AND country IS NOT NULL AND "npOpr" IS NOT NULL
        GROUP BY country ORDER BY n DESC`, season),
    // Эти два идут через API FIRST и на холодную могут считаться минуту.
    // Страница ждёт их три секунды; досчитанное ляжет в кэш к следующему
    // заходу. Места на Houston -- только у текущего сезона.
    season === CURRENT_SEASON
      ? within(houstonSeats(season), 3000)
      : Promise.resolve(null),
    within(scanProgress(season), 3000),
  ]);
  if (!totals || num(totals.teams) === 0) return blank;

  const teamRows: ConceptTeam[] = top.map((r, i) => ({
    r: i + 1, n: num(r.teamNumber), m: String(r.name), c: flag(r.country as string | null),
    s: (r.state as string | null) ?? null, ct: (r.city as string | null) ?? null,
    np: round1(r.npOpr as number), au: round1(r.autoOpr as number), te: round1(r.teleOpr as number),
    en: round1(r.endgameOpr as number), mx: (r.npMax as number | null) ?? null,
    avg: r.npAvg == null ? null : Math.round(r.npAvg as number),
    ev: String(r.eventName), ec: String(r.eventCode), ed: String(r.eventEnd ?? r.eventStart ?? ''),
    w: num(r.w), l: num(r.l), t: num(r.t), e: num(r.e), lg: logoExt(num(r.teamNumber)),
  }));

  const rec = (rows: Row[], fmt: (v: number) => string): ConceptRecord[] => rows.map((r) => ({
    n: num(r.teamNumber), m: String(r.name), c: flag(r.country as string | null), s: (r.state as string | null) ?? null,
    g: logoExt(num(r.teamNumber)), v: fmt(num(r.v)), sub: String(r.eventName),
  }));

  const lead = teamRows[0];
  return {
    season, empty: false,
    teams: num(totals.teams), events: num(totals.events), alliances: matches.total,
    asOf: (totals.last as string | null) ?? null,
    houston,
    progress,
    top: teamRows,
    mt: matches.rows, mm: matches.max, ms: matches.stats,
    rec: { wins: rec(wins, (v) => String(v)), auto: rec(auto, (v) => v.toFixed(1)), avg: rec(avg, (v) => v.toFixed(1)) },
    latest: latest.map((e) => {
      const [, mo, d] = String(e.eventEnd).split('-');
      return { k: String(e.eventCode), d: `${+d} ${MON[+mo - 1]}`, e: String(e.eventName), c: flag(e.country as string | null),
        n: num(e.teamNumber), m: String(e.name), o: round1(e.npOpr as number), g: logoExt(num(e.teamNumber)) };
    }),
    pulse: pulse.reverse().map((p, i, all) => {
      const [, mo, d] = String(p.d).split('-');
      const sameMonth = i > 0 && String(all[i - 1].d).split('-')[1] === mo;
      return [sameMonth ? String(+d) : `${+d} ${MON[+mo - 1]}`, num(p.n)];
    }),
    countries: countries.map((c) => ({ name: COUNTRY_NAME[String(c.country)] ?? String(c.country), teams: num(c.n), c: flag(String(c.country)) })),
    leader: lead ? {
      photo: robotPhoto(lead.n), instagram: teamInstagram(lead.n),
      ...history,
    } : null,
  };
}

/** Доля побед и награды лидера по сезонам: прошлые -- из team_career_seasons, текущий -- из сезона. */
async function leaderHistory(
  db: NonNullable<ReturnType<typeof conceptDb>>, team: number, season: number, w: number, l: number, t: number,
): Promise<{ winRate: [number, number][]; awards: [number, number][] }> {
  const past = await db.teamCareerSeason
    .findMany({ where: { teamNumber: team, season: { lt: season } }, orderBy: { season: 'asc' } })
    .catch(() => []);
  const played = past.filter((p) => p.wins + p.losses + p.ties > 0);
  const winRate: [number, number][] = played.map((p) => [p.season, Math.round((p.wins / (p.wins + p.losses + p.ties)) * 1000) / 10]);
  const games = w + l + t;
  if (games > 0) winRate.push([season, Math.round((w / games) * 1000) / 10]);
  // Награды текущего сезона в этой таблице не хранятся -- показываем только прошлые.
  const awards: [number, number][] = past.filter((p) => p.events > 0).map((p) => [p.season, (p.awards as unknown[]).length]);
  return { winRate, awards };
}

/** Строка полного рейтинга: команда, её лучшее выступление и личные рекорды сезона. */
export interface ConceptTeamFull extends ConceptTeam {
  /** Страна как её пишет FIRST (для фильтра и запроса топа матчей). */
  co: string | null;
  /** Лучший auOPR за сезон и турнир, где он показан. */
  ba: number | null; bae: string | null;
  /** The codes of the events in bae, bve and uwe. */
  bac?: string; bvc?: string; uwc?: string;
  /** Лучший npAVG за сезон и турнир. */
  bv: number | null; bve: string | null;
  /** Больше всего побед на одном турнире без поражений, и турнир. */
  uw: number; uwe: string | null;
  /** Место неделю назад; null -- тогда ещё не играла. Нет поля -- сезон не текущий. */
  pr?: number | null;
}

/**
 * Весь рейтинг сезона одним списком. Отдаётся браузеру целиком один раз:
 * дальше сортировка, поиск и листание идут без сервера, как у FTSee.
 */
export function getConceptTeamsAll(season: number): Promise<ConceptTeamFull[]> {
  return cached(`concept-all-3:${season}`, 300, async () => {
    const db = conceptDb();
    if (!db) return [];
    // Неделю назад: те же ивенты без закончившихся за последние 7 дней.
    const cut = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), live = season === CURRENT_SEASON;
    const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
      `WITH s AS (SELECT * FROM ${STATS} x WHERE season = $1), rec AS MATERIALIZED ${REC},
       best AS (SELECT DISTINCT ON ("teamNumber") * FROM s WHERE "npOpr" IS NOT NULL ORDER BY "teamNumber", "npOpr" DESC),
       agg AS (SELECT "teamNumber", COALESCE(SUM(m.w), 0) w, COALESCE(SUM(m.l), 0) l, COALESCE(SUM(m.t), 0) t, COUNT(m.w) e FROM s LEFT JOIN rec m USING ("teamNumber", "eventCode") GROUP BY "teamNumber"),
       ba AS (SELECT DISTINCT ON ("teamNumber") "teamNumber", "autoOpr" v, "eventName" ev, "eventCode" ec FROM s WHERE "autoOpr" IS NOT NULL ORDER BY "teamNumber", "autoOpr" DESC),
       bv AS (SELECT DISTINCT ON ("teamNumber") "teamNumber", "npAvg" v, "eventName" ev, "eventCode" ec FROM s WHERE "npAvg" IS NOT NULL ORDER BY "teamNumber", "npAvg" DESC),
       uw AS (SELECT DISTINCT ON ("teamNumber") "teamNumber", m.w v, "eventName" ev, "eventCode" ec FROM s JOIN rec m USING ("teamNumber", "eventCode") WHERE m.l = 0 AND m.w > 0 ORDER BY "teamNumber", m.w DESC),
       pr AS (SELECT "teamNumber", ROW_NUMBER() OVER (ORDER BY MAX("npOpr") DESC, "teamNumber") v FROM s
               WHERE "npOpr" IS NOT NULL AND COALESCE("eventEnd", "eventStart") <= $2 GROUP BY "teamNumber")
       SELECT b."teamNumber", b.name, b.city, b.state, b.country, b."eventName", b."eventCode", b."eventStart", b."eventEnd",
              b."npOpr", b."autoOpr", b."teleOpr", b."endgameOpr", b."npMax", b."npAvg",
              a.w, a.l, a.t, a.e, ba.v ba, ba.ev bae, ba.ec bac, bv.v bv, bv.ev bve, bv.ec bvc, uw.v uw, uw.ev uwe, uw.ec uwc, pr.v pr
         FROM best b JOIN agg a USING ("teamNumber")
         LEFT JOIN ba USING ("teamNumber") LEFT JOIN bv USING ("teamNumber") LEFT JOIN uw USING ("teamNumber")
         LEFT JOIN pr USING ("teamNumber")
        ORDER BY b."npOpr" DESC, b."teamNumber"`, season, cut));
    return rows.map((r, i) => ({
      r: i + 1, n: num(r.teamNumber), m: String(r.name), c: flag(r.country as string | null), co: (r.country as string | null) ?? null,
      s: (r.state as string | null) ?? null, ct: (r.city as string | null) ?? null,
      np: round1(r.npOpr as number), au: round1(r.autoOpr as number), te: round1(r.teleOpr as number),
      en: round1(r.endgameOpr as number), mx: (r.npMax as number | null) ?? null,
      avg: r.npAvg == null ? null : Math.round(r.npAvg as number),
      ev: String(r.eventName), ec: String(r.eventCode), ed: String(r.eventEnd ?? r.eventStart ?? ''),
      w: num(r.w), l: num(r.l), t: num(r.t), e: num(r.e), lg: logoExt(num(r.teamNumber)),
      // Турнир рекорда пишется, только если он не тот же, что у лучшего npOPR: так список вдвое легче.
      ba: r.ba == null ? null : round1(r.ba as number), bae: r.bae === r.eventName ? null : ((r.bae as string | null) ?? null), ...(r.bac && r.bac !== r.eventCode ? { bac: String(r.bac) } : {}),
      bv: r.bv == null ? null : round1(r.bv as number), bve: r.bve === r.eventName ? null : ((r.bve as string | null) ?? null), ...(r.bvc && r.bvc !== r.eventCode ? { bvc: String(r.bvc) } : {}),
      uw: r.uw == null ? 0 : num(r.uw), uwe: r.uwe === r.eventName ? null : ((r.uwe as string | null) ?? null), ...(r.uwc && r.uwc !== r.eventCode ? { uwc: String(r.uwc) } : {}),
      ...(live && { pr: r.pr == null ? null : num(r.pr) }),
    }));
  }, (rows) => (rows.length ? 300 : 15));
}

/** Столбцы, по которым сортируется Top Matches. TeleOp -- без эндгейма, как в строке. Только эти выражения попадают в SQL. */
const MATCH_COL = {
  np: '"npPoints"', tot: '"totalPoints"', au: '"autoPoints"', en: '"endgamePoints"',
  te: '("npPoints" - COALESCE("autoPoints", 0) - COALESCE("endgamePoints", 0))',
  // TeleOp together with the endgame: the TeleOp column of Top Matches.
  tn: '("npPoints" - COALESCE("autoPoints", 0))',
} as const;
export type MatchSort = keyof typeof MATCH_COL;
export type MatchMax = Record<MatchSort, number>;
/** The season in figures: matches, then the average and the middle score, Auto and TeleOp of an alliance, all without penalties, and the percent of scores that hold penalty points. */
export interface MatchStats { n: number; avg: number; mid: number; au: number; te: number; pen: number }
export const isMatchSort = (x: string): x is MatchSort => Object.hasOwn(MATCH_COL, x);
const MATCH_MAX = (Object.entries(MATCH_COL)).map(([k, e]) => `MAX(${e}) "${k}"`).join(', ');
/** Второй альянс того же матча -- к строке m. */
const OTHER_SIDE = `LEFT JOIN LATERAL (
         SELECT "npPoints", teams, "autoPoints", "endgamePoints", "totalPoints" FROM season_match_stats o
          WHERE o.season = m.season AND o."eventCode" = m."eventCode" AND o.alliance <> m.alliance
            AND regexp_replace(o."matchKey", ':[a-z]+$', '') = regexp_replace(m."matchKey", ':[a-z]+$', '')
          LIMIT 1) o ON true`;
const WITH_OTHER = 'm.*, o."npPoints" opp, o.teams oteams, o."autoPoints" oau, o."endgamePoints" oen, o."totalPoints" otot';

/** What a column lists: No penalty -- matches where neither side was given a penalty point; With penalty -- scores that
    hold penalty points; Auto and TeleOp -- every match, these points never include penalties;
    not the matches of a disqualified alliance, where FIRST gives 0 and keeps the parts. `m` is the row's alias. */
// Until 2022 a penalty was taken off the own score, so the total can also be the lower number.
const FOULS = (by: MatchSort) => (by === 'tot' ? ` AND m."totalPoints" <> m."npPoints"` : by === 'np' ? ` AND COALESCE(m."totalPoints", m."npPoints") = m."npPoints"
          AND NOT EXISTS (SELECT 1 FROM season_match_stats f WHERE f.season = m.season AND f."eventCode" = m."eventCode" AND f."totalPoints" <> f."npPoints"
            AND f."matchKey" = regexp_replace(m."matchKey", ':[a-z]+$', '') || CASE m.alliance WHEN 'red' THEN ':blue' ELSE ':red' END)` : ` AND m."npPoints" >= COALESCE(m."autoPoints", 0)`);

/** Alliances of one team, newest first; one alliance by its event and key with the side; or the highest scores at some events. */
export async function findMatches(season: number, by: { team: number } | { ec: string; key: string } | { events: string[] }): Promise<ConceptMatch[]> {
  const db = conceptDb();
  if (!db) return [];
  const [where, args]: [string, unknown[]] = 'events' in by ? ['m."eventCode" = ANY($2)', [by.events]] : 'team' in by ? ['m.teams::jsonb @> $2::jsonb', [JSON.stringify([{ number: by.team }])]] : ['m."eventCode" = $2 AND m."matchKey" = $3', [by.ec, by.key]];
  const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
    `SELECT ${WITH_OTHER} FROM season_match_stats m ${OTHER_SIDE} WHERE m.season = $1 AND m."npPoints" >= 0 AND ${where} ORDER BY ${'events' in by ? 'm."npPoints" DESC, m."eventCode", m."matchKey" LIMIT 80' : 'm.date DESC, m.level, m.series DESC, m."matchNumber" DESC LIMIT 120'}`, season, ...args));
  return rows.map(toMatch);
}

/** Where every team is from: the state or province in the USA and Canada, the country elsewhere. */
const TEAM_REGION = `SELECT DISTINCT ON ("teamNumber") "teamNumber" n, country rc, CASE WHEN country IN ('USA', 'Canada') THEN COALESCE(state, '') ELSE '' END rs
                    FROM ${STATS} x WHERE season = $1 AND country IS NOT NULL ORDER BY "teamNumber"`;

/** Лучший матч каждой страны (у США и Канады -- штата, провинции): альянс, где играла команда оттуда. */
export function getRegionMatches(season: number, by: MatchSort = 'np'): Promise<(ConceptMatch & { rc: string; rs: string })[]> {
  const col = MATCH_COL[by];
  return cached(`concept-mreg-4:${season}:${by}`, 900, async () => {
    const db = conceptDb();
    if (!db) return [];
    const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
      `WITH t AS (${TEAM_REGION}),
       best AS (SELECT DISTINCT ON (t.rc, t.rs) m.*, ${col} sortv, t.rc, t.rs
                  FROM season_match_stats m CROSS JOIN LATERAL jsonb_array_elements(m.teams::jsonb) x JOIN t ON t.n = (x->>'number')::int
                 WHERE m.season = $1 AND m."npPoints" >= 0${FOULS(by)}
                 ORDER BY t.rc, t.rs, sortv DESC NULLS LAST, m."npPoints" DESC, m."eventCode", m."matchKey")
       SELECT ${WITH_OTHER} FROM best m ${OTHER_SIDE} ORDER BY m.sortv DESC NULLS LAST, m.rc, m.rs`, season));
    return rows.map((r) => ({ ...toMatch(r), rc: String(r.rc), rs: String(r.rs) }));
  }, (r) => (r.length ? 900 : 15));
}

/** Every time a region beat its own best score without penalties, the latest first; `was` is the score it beat. One a day per region, the highest. */
export function getNewRecords(season: number, byState = true): Promise<(ConceptMatch & { rc: string; rs: string; was: number })[]> {
  return cached(`concept-mnew:${season}${byState ? '' : ':country'}`, 900, async () => {
    const db = conceptDb();
    if (!db) return [];
    const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
      `WITH t AS (${byState ? TEAM_REGION : TEAM_REGION.replace(/CASE WHEN .* END rs/, "'' rs")}),
       day AS (SELECT DISTINCT ON (t.rc, t.rs, m.date) m.*, t.rc, t.rs
                 FROM season_match_stats m CROSS JOIN LATERAL jsonb_array_elements(m.teams::jsonb) x JOIN t ON t.n = (x->>'number')::int
                WHERE m.season = $1 AND m."npPoints" >= 0${FOULS('np')}
                ORDER BY t.rc, t.rs, m.date, m."npPoints" DESC, m."eventCode", m."matchKey"),
       run AS (SELECT *, MAX("npPoints") OVER (PARTITION BY rc, rs ORDER BY date ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) was FROM day)
       SELECT ${WITH_OTHER} FROM run m ${OTHER_SIDE} WHERE m."npPoints" > m.was ORDER BY m.date DESC, m."npPoints" DESC, m.rc, m.rs`, season));
    return rows.map((r) => ({ ...toMatch(r), rc: String(r.rc), rs: String(r.rs), was: num(r.was) }));
  }, (r) => (r.length ? 900 : 60));
}

/** The best alliance of every day without penalties, the earliest day first: the world record is its running maximum. */
export async function getDayBests(season: number): Promise<ConceptMatch[]> {
  const db = conceptDb(); if (!db) return [];
  const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
    `WITH day AS (SELECT DISTINCT ON (m.date) m.* FROM season_match_stats m WHERE m.season = $1 AND m.date IS NOT NULL AND m."npPoints" >= 0${FOULS('np')} ORDER BY m.date, m."npPoints" DESC, m."eventCode", m."matchKey")
     SELECT ${WITH_OTHER} FROM day m ${OTHER_SIDE} ORDER BY m.date`, season));
  return rows.map(toMatch);
}

/** The winning side of the last playoff match of these events, with the event's size and best score without penalties. */
export async function getEventFinals(season: number, codes: string[]): Promise<(ConceptMatch & { teams: number; matches: number; best: ConceptMatch | null })[]> {
  const db = conceptDb(); if (!db) return [];
  const last = await slot(() => db.$queryRawUnsafe<Row[]>(
    `WITH f AS (SELECT DISTINCT ON (m."eventCode") m.* FROM season_match_stats m WHERE m.season = $1 AND m."eventCode" = ANY($2) AND m.level = 'playoff' AND m.date IS NOT NULL ORDER BY m."eventCode", m.series DESC, m."matchNumber" DESC, m."totalPoints" DESC)
     SELECT ${WITH_OTHER} FROM f m ${OTHER_SIDE}`, season, codes));
  if (!last.length) return [];
  const [size, best] = await Promise.all([
    slot(() => db.$queryRawUnsafe<Row[]>(`SELECT m."eventCode" ec, COUNT(DISTINCT regexp_replace(m."matchKey", ':[a-z]+$', '')) n, COUNT(DISTINCT x->>'number') t FROM season_match_stats m CROSS JOIN LATERAL jsonb_array_elements(m.teams::jsonb) x WHERE m.season = $1 AND m."eventCode" = ANY($2) GROUP BY 1`, season, codes)),
    slot(() => db.$queryRawUnsafe<Row[]>(`SELECT DISTINCT ON (m."eventCode") m.* FROM season_match_stats m WHERE m.season = $1 AND m."eventCode" = ANY($2) AND m."npPoints" >= 0${FOULS('np')} ORDER BY m."eventCode", m."npPoints" DESC, m."matchKey"`, season, codes)),
  ]);
  const by = new Map(size.map((r) => [String(r.ec), r])), top = new Map(best.map((r) => [String(r.eventCode), toMatch(r)]));
  return last.map((r) => { const m = toMatch(r), z = by.get(m.ec); return { ...m, teams: num(z?.t ?? 0), matches: num(z?.n ?? 0), best: top.get(m.ec) ?? null }; });
}

/** Events that had playoffs, the latest first. */
export async function getPlayoffEvents(season: number): Promise<string[]> {
  const db = conceptDb(); if (!db) return [];
  return (await slot(() => db.$queryRawUnsafe<Row[]>(`SELECT "eventCode" ec FROM season_match_stats WHERE season = $1 AND level = 'playoff' AND date IS NOT NULL GROUP BY 1 ORDER BY MAX(date) DESC, 1`, season))).map((r) => String(r.ec));
}

/** What was played every day: events that ended that day, matches, and the points of all alliances without penalties. */
export async function getSeasonDays(season: number): Promise<{ d: string; ends: number; n: number; sum: number; rows: number }[]> {
  const db = conceptDb(); if (!db) return [];
  const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
    `WITH e AS (SELECT "eventCode", MAX(date) d, COUNT(*) rows, SUM("npPoints") sum FROM season_match_stats WHERE season = $1 AND date IS NOT NULL AND "npPoints" >= 0 GROUP BY 1)
     SELECT d, COUNT(*) ends, SUM(rows) rows, SUM(sum) sum FROM e GROUP BY 1 ORDER BY 1`, season));
  return rows.map((r) => ({ d: String(r.d), ends: num(r.ends), rows: Number(r.rows), n: Math.round(Number(r.rows) / 2), sum: Number(r.sum) }));
}

/** Страница лучших альянсов сезона, по 10, с тем, кого они обыграли. */
export function getConceptMatches(season: number, page: number, country = '', by: MatchSort = 'np', size: 10 | 100 = 10): Promise<{ rows: ConceptMatch[]; total: number; max: MatchMax | null; stats: MatchStats | null }> {
  const col = MATCH_COL[by];
  return cached(`concept-mt-5:${season}:${page}:${country}:${by}:${size}`, 300, async () => {
    const db = conceptDb();
    if (!db) return { rows: [], total: 0, max: null, stats: null };
    // Фильтр по стране: альянс, в котором есть команда этой страны.
    const where = country ? ` AND teams::jsonb @> $3::jsonb` : '';
    const extra = country ? [JSON.stringify([{ country }])] : [];
    // Число и максимумы одни для любой сортировки и страницы: считаем раз, рядом со строками.
    const totals = cached(`concept-mt-max-2:${season}:${country}`, 300, () => slot(() => db.$queryRawUnsafe<Row[]>(
      `SELECT COUNT(*) n, ${MATCH_MAX}, COUNT(DISTINCT "eventCode" || regexp_replace("matchKey", ':[a-z]+$', '')) played, ${['AVG("npPoints")', 'percentile_cont(.5) WITHIN GROUP (ORDER BY "npPoints")', 'AVG(COALESCE("autoPoints", 0))', '100.0 * COUNT(*) FILTER (WHERE "totalPoints" <> "npPoints") / NULLIF(COUNT(*), 0)'].map((x, i) => `(${x})::float s${i}`).join(', ')}
         FROM season_match_stats WHERE season = $1 AND "npPoints" >= 0${where.replace('$3', '$2')}`, season, ...extra)));
    const [[total], rows] = await Promise.all([totals, slot(() => db.$queryRawUnsafe<Row[]>(
      `SELECT ${WITH_OTHER} FROM (
         SELECT *, ${col} sortv FROM season_match_stats m WHERE season = $1 AND "npPoints" >= 0${where}${FOULS(by)}
          ORDER BY sortv DESC NULLS LAST, "npPoints" DESC, "eventCode", "matchKey" LIMIT ${size} OFFSET $2) m
       ${OTHER_SIDE}
       ORDER BY m.sortv DESC NULLS LAST, m."npPoints" DESC, m."eventCode", m."matchKey"`, season, (Math.max(1, page) - 1) * size, ...extra))]);
    const max = Object.fromEntries(Object.keys(MATCH_COL).map((k) => [k, num(total?.[k] ?? 0)])) as MatchMax, r1 = (v: unknown) => Math.round(Number(v) * 10) / 10;
    const stats = num(total?.n ?? 0) ? { n: num(total.played), avg: r1(total.s0), mid: Math.round(Number(total.s1)), au: r1(total.s2), te: r1(Number(total.s0) - Number(total.s2)), pen: Math.round(Number(total.s3)) } : null;
    return { rows: rows.map(toMatch), total: num(total?.n ?? 0), max, stats };
  }, (r) => (r.rows.length ? 300 : 15));
}

type T = { number: number; name: string | null }[];
const teamsOf = (j: unknown) => ((j as T) ?? []).map((t) => ({ n: t.number, m: t.name ?? `Team ${t.number}`, g: logoExt(t.number) }));
function toMatch(m: Row): ConceptMatch {
  const tm = (m.teams as T) ?? [];
  const p = num(m.npPoints), au = num(m.autoPoints ?? 0), en = num(m.endgamePoints ?? 0);
  const tot = m.totalPoints == null ? null : num(m.totalPoints);
  const op = m.opp == null ? null : num(m.opp), oau = num(m.oau ?? 0), oen = num(m.oen ?? 0);
  const otot = m.otot == null ? null : num(m.otot);
  const lvl = String(m.level);
  return {
    tot, fo: tot == null ? null : tot - p, side: String(m.alliance ?? ''),
    ec: String(m.eventCode), key: String(m.matchKey).replace(/:(red|blue)$/, ''),
    // В плей-офф номер матча в сетке -- series, а matchNumber -- игра внутри него.
    no: /^qual/i.test(lvl) ? `Qualification ${num(m.matchNumber)}` : `Playoff, match ${num(m.series ?? 0) || num(m.matchNumber)}`,
    o: op == null ? null : { p: op, au: oau, en: oen, te: Math.max(0, op - oau - oen), tot: otot, fo: otot == null ? null : otot - op, tm: teamsOf(m.oteams) },
    p, au, en, te: Math.max(0, p - au - en), opp: m.opp == null ? 0 : num(m.opp),
    lv: String(m.level).replace(/^./, (c) => c.toUpperCase()), ev: String(m.eventName), d: String(m.date ?? ''),
    tm: tm.map((t) => ({ n: t.number, m: t.name ?? `Team ${t.number}`, g: logoExt(t.number) })),
  };
}

/** Страна на странице Countries: сколько команд, средний npOPR, сколько в мировой сотне, лучшие десять. */
export interface ConceptCountry {
  name: string; c: string | null; n: number; avg: number; top100: number;
  best: { n: number; m: string; v: number; r: number; g: string | null }[];
}

export function getConceptCountries(season: number): Promise<ConceptCountry[]> {
  return cached(`concept-countries:${season}`, 300, async () => {
    const db = conceptDb();
    if (!db) return [];
    // Место в мире -- то же, что в рейтинге: лучший npOPR команды за сезон.
    const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
      `WITH best AS (SELECT DISTINCT ON ("teamNumber") "teamNumber", name, country, "npOpr"
                       FROM ${STATS} x WHERE season = $1 AND "npOpr" IS NOT NULL
                      ORDER BY "teamNumber", "npOpr" DESC),
            r AS (SELECT *, ROW_NUMBER() OVER (ORDER BY "npOpr" DESC) wr FROM best)
       SELECT country, COUNT(*) n, AVG("npOpr") avg, SUM((wr <= 100)::int) top100,
              (json_agg(json_build_object('n', "teamNumber", 'm', name, 'v', "npOpr", 'r', wr) ORDER BY "npOpr" DESC))::jsonb best
         FROM r WHERE COALESCE(TRIM(country), '') NOT IN ('', 'Independent') GROUP BY country ORDER BY n DESC, country`, season));
    return rows.map((r) => ({
      name: COUNTRY_NAME[String(r.country)] ?? String(r.country), c: flag(r.country as string),
      n: num(r.n), avg: Math.round(num(r.avg) * 10) / 10, top100: num(r.top100),
      best: ((r.best as { n: number; m: string | null; v: number; r: number }[]) ?? []).slice(0, 10)
        .map((t) => ({ n: num(t.n), m: t.m ?? `Team ${t.n}`, v: Math.round(num(t.v) * 10) / 10, r: num(t.r), g: logoExt(num(t.n)) })),
    }));
  }, (r) => (r.length ? 300 : 15));
}

/*
 * Лучшее значение каждой цифры у каждой команды за сезон -- так считают
 * FTCScout и FIRST: место по Endgame -- по лучшему Endgame команды, а не по
 * Endgame на её лучшем по npOPR турнире. TeleOp -- вместе с endgame (dcOpr).
 */
type Bests = { n: number; np: number | null; au: number | null; te: number | null; en: number | null }[];
function seasonBests(season: number): Promise<Bests> {
  return cached(`concept-bests:${season}`, 300, async () => {
    const db = conceptDb();
    if (!db) return [];
    const rows = await slot(() => db.$queryRawUnsafe<Row[]>(
      `SELECT "teamNumber", MAX("npOpr") np, MAX("autoOpr") au, MAX("dcOpr") te, MAX("endgameOpr") en
         FROM ${STATS} x WHERE season = $1 AND "npOpr" IS NOT NULL GROUP BY "teamNumber"`, season));
    // Без промежуточного округления: иначе 189.449 -> 189.45 -> 189.5, а в шапке 189.4.
    const f = (v: unknown) => (v == null ? null : num(v));
    return rows.map((r) => ({ n: num(r.teamNumber), np: f(r.np), au: f(r.au), te: f(r.te), en: f(r.en) }));
  }, (r) => (r.length ? 300 : 15));
}

/* World rank by best npOPR in every season, from FTCScout: our own base holds the current season only. */
function teamRanks(team: number): Promise<ConceptTeamPage['ranks']> {
  let whole = true;
  return cached(`concept-ranks:${team}`, 86400, async () => {
    const all = await Promise.all(SEASONS.map(async ({ season }) => {
      try {
        const r = await fetch(`https://api.ftcscout.org/rest/v1/teams/${team}/quick-stats?season=${season}`, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) { if (r.status !== 404) whole = false; return null; }
        const j = await r.json() as { tot?: { rank?: number }; count?: number }, rank = j.tot?.rank, of = j.count;
        return Number.isInteger(rank) && Number.isInteger(of) && rank! > 0 && rank! <= of! ? { season, rank: rank!, of: of! } : null;
      } catch { whole = false; return null; }
    }));
    return all.filter((x) => x != null).sort((a, b) => a.season - b.season);
  }, () => (whole ? 86400 : 60));
}

/* Сведения о команде с открытого API FTCScout; держатся сутки. */
function teamInfo(team: number): Promise<ConceptTeamPage['info']> {
  return cached(`concept-info:${team}`, 86400, async () => {
    const empty = { rookie: null, school: null, website: null, sponsors: [] as string[] };
    try {
      const r = await fetch(`https://api.ftcscout.org/rest/v1/teams/${team}`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return empty;
      const j = await r.json() as { rookieYear?: number; schoolName?: string; website?: string; sponsors?: string[] };
      // Сайт -- только http(s): строка пришла извне и пойдёт в ссылку.
      const site = typeof j.website === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(j.website) ? j.website : null;
      return {
        rookie: Number.isInteger(j.rookieYear) ? j.rookieYear! : null,
        school: typeof j.schoolName === 'string' && j.schoolName.trim() ? j.schoolName.trim().slice(0, 120) : null,
        website: site,
        sponsors: Array.isArray(j.sponsors) ? j.sponsors.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6).map((x) => x.slice(0, 80)) : [],
      };
    } catch { return empty; }
  }, (v) => (v.rookie ? 86400 : 60));
}

/*
 * Подробности турнира из API FIRST: по каждому матчу и альянсу -- RP, какие
 * бонусы взяты, очки по фазам, фолы; плюс рейтинг турнира (RS). Поля игры
 * меняются каждый сезон, поэтому бонусы и части счёта находим по именам
 * полей (`...RP`, `...Points`), а не по списку. Держится 6 часов.
 */
export interface AllianceDetail {
  rp: number; bonus: string[]; missed: string[]; auto: number; teleop: number; total: number; preFoul: number;
  major: number; minor: number; foulPts: number;
  /** Seasons up to 2023 name the endgame as one figure; later it is the sum of its parts. */
  end: number | null; parts: [string, number][];
}
export interface EventDetail {
  matches: Record<string, { red?: AllianceDetail; blue?: AllianceDetail }>;
  ranks: Record<number, { rank: number; rs: number }>; teams: number;
}
const label = (k: string) => k.replace(/Points$/, '').replace(/RP$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
function allianceDetail(a: Record<string, unknown>, won: boolean, tie: boolean): AllianceDetail {
  const n = (k: string) => (typeof a[k] === 'number' ? (a[k] as number) : 0);
  const bonus = Object.keys(a).filter((k) => /RP$/.test(k) && a[k] === true).map(label);
  const missed = Object.keys(a).filter((k) => /RP$/.test(k) && a[k] === false).map(label);
  const skip = new Set(['autoPoints', 'teleopPoints', 'totalPoints', 'foulPointsCommitted', 'preFoulTotal', 'endgamePoints']);
  const parts = Object.keys(a).filter((k) => /Points$/.test(k) && !skip.has(k) && typeof a[k] === 'number' && (a[k] as number) !== 0)
    .map((k) => [label(k), a[k] as number] as [string, number]);
  return { rp: (won ? 3 : tie ? 1 : 0) + bonus.length, bonus, missed, auto: n('autoPoints'), teleop: n('teleopPoints'), total: n('totalPoints'),
    preFoul: n('preFoulTotal'), major: n('majorFouls'), minor: n('minorFouls'), foulPts: n('foulPointsCommitted'), end: typeof a.endgamePoints === 'number' ? a.endgamePoints : null, parts };
}
export function getEventDetail(season: number, code: string): Promise<EventDetail> {
  return cached(`concept-ed:${season}:${code}`, 21600, async () => {
    const [q, p, r] = await Promise.all([
      getMatchScores(season, code, 'qualification').catch(() => []),
      getMatchScores(season, code, 'playoff').catch(() => []),
      getRankings(season, code).catch(() => []),
    ]);
    const matches: EventDetail['matches'] = {};
    for (const m of [...q, ...p]) {
      const al = m.alliances as unknown as Record<string, unknown>[];
      const red = al.find((a) => /red/i.test(String(a.alliance))), blue = al.find((a) => /blue/i.test(String(a.alliance)));
      const rt = Number(red?.totalPoints ?? 0), bt = Number(blue?.totalPoints ?? 0);
      const lvl = /qual/i.test(m.matchLevel) ? 'qualification' : 'playoff';
      matches[`${lvl}:${m.matchSeries ?? 0}:${m.matchNumber}`] = {
        red: red ? allianceDetail(red, rt > bt, rt === bt) : undefined,
        blue: blue ? allianceDetail(blue, bt > rt, rt === bt) : undefined,
      };
    }
    const ranks = Object.fromEntries(r.map((x) => [x.teamNumber, { rank: x.rank, rs: Math.round(x.sortOrder1 * 100) / 100 }]));
    return { matches, ranks, teams: r.length };
  }, (d) => (Object.keys(d.matches).length ? 21600 : 300));
}

/* ---------------------------------------------------------------------- *
 * Профиль команды.
 * ---------------------------------------------------------------------- */
type Mini = { n: number; m: string; g: string | null };
export interface ConceptTeamMatch {
  no: string; side: string; p: number; tot: number | null; opp: number | null;
  res: 'W' | 'L' | 'T' | null; with: Mini[]; vs: Mini[];
  /** RP и бонусы своего альянса и соперника (из API FIRST), если есть. */
  rp: number | null; orp: number | null; bonus: string[];
  /** Ключ матча без стороны и код турнира -- для запроса протокола. */
  key: string; ec: string;
}
export interface ConceptTeamEvent {
  code: string; name: string; start: string | null; rank: number | null; w: number; l: number; t: number;
  /** Place in the league: a league meet has no ranking of its own. Taken from FIRST, it moves after every later meet; the stored one is the fallback. */
  lr: number | null;
  np: number | null; au: number | null; te: number | null; en: number | null; mx: number | null; avg: number | null;
  matches: ConceptTeamMatch[];
  /** Средний ranking score команды на турнире (sortOrder1 у FIRST). */
  rs: number | null;
  /** Сколько команд было на турнире (для «1 из 37»). */
  of: number | null;
  /** Место по npOPR среди команд турнира. */
  oprRank: number | null; oprOf: number | null;
  where: string | null;
}
export interface ConceptTeamPage {
  n: number; m: string; city: string | null; state: string | null; country: string | null; c: string | null; g: string | null;
  photo: string | null; instagram: string | null;
  row: ConceptTeamFull | null;
  rank: { world: number; worldOf: number; country: number; countryOf: number; state: number | null; stateOf: number };
  events: ConceptTeamEvent[];
  career: { season: number; events: number; w: number; l: number; t: number; peak: number | null; awards: string[] }[];
  /** Сезоны, в которых команда выступала (по API FIRST и базе), новые первыми. */
  seasons: number[];
  /** Места в мире по каждой цифре сезона: место, из скольких, доля команд ниже. */
  metrics: { k: string; label: string; v: number; rank: number; of: number; pct: number }[];
  /** Места по той же цифре в мире, стране и штате. */
  places: Record<string, (number | null)[]>;
  /** Все награды за все сезоны, с турниром. */
  banners: { season: number; name: string; series: number; event: string; ec: string | null; type: string | null }[];
  /** World rank by best npOPR, season by season, oldest first (FTCScout). */
  ranks: { season: number; rank: number; of: number }[];
  /** Турниры сезона из API, когда в базе по нему нет строк. */
  apiEvents: { code: string; name: string; start: string | null }[];
  /** Что команда пишет о себе (FTCScout): год основания, школа, сайт, спонсоры. */
  info: { rookie: number | null; school: string | null; website: string | null; sponsors: string[] };
  /** Турниры сезона, которые ещё впереди (по API FIRST). */
  upcoming: { code: string; name: string; start: string | null; where: string | null }[];
  /** С кем команда чаще всего играла в одном альянсе: матчи и рекорд. */
  partners: { n: number; m: string; g: string | null; games: number; w: number; l: number }[];
  /** С кем чаще всего играли друг против друга: матчи и рекорд команды против них. */
  rivals: { n: number; m: string; g: string | null; games: number; w: number; l: number }[];
}

/*
 * Карьера команды по API FIRST: в каких сезонах играла, на каких турнирах и
 * что выиграла. Два запроса на сезон, держится сутки -- прошлые сезоны не меняются.
 */
type Career = { seasons: number[]; banners: ConceptTeamPage['banners']; events: Record<number, ConceptTeamPage['upcoming']> };
function teamCareerApi(team: number): Promise<Career> {
  return cached(`concept-career-5:${team}`, 86400, async () => {
    const per = await Promise.all(SEASONS.map(async ({ season }) => {
      const [evs, aws] = await Promise.all([
        within(getTeamEvents(season, team), 8000).then((v) => v ?? []).catch(() => []),
        within(getTeamAwards(season, team), 8000).then((v) => v ?? []).catch(() => []),
      ]);
      const at = new Map(evs.map((e) => [e.code, e]));
      return {
        season, played: evs.length > 0,
        events: evs.map((e) => ({ code: e.code, name: e.name, start: (e as { dateStart?: string }).dateStart?.slice(0, 10) ?? null,
          where: [e.venue, e.city, e.stateprov].filter((x) => x && x !== '-').join(', ') || null })),
        banners: aws.filter((a) => a.teamNumber === team).map((a) => ({ season, name: a.name, series: a.series, event: at.get(a.eventCode ?? '')?.name ?? a.eventCode ?? '', ec: a.eventCode ?? null, type: at.get(a.eventCode ?? '')?.typeName ?? null })),
      };
    }));
    return {
      seasons: per.filter((p) => p.played).map((p) => p.season).sort((a, b) => b - a),
      banners: per.flatMap((p) => p.banners),
      events: Object.fromEntries(per.map((p) => [p.season, p.events])),
    };
  }, (c) => (c.seasons.length ? 86400 : 60));
}

export function getConceptTeam(season: number, team: number): Promise<ConceptTeamPage | null> {
  return cached(`concept-team-6:${season}:${team}`, 300, async () => {
    const db = conceptDb();
    if (!db) return null;
    const [all, evs, ms, past, api] = await Promise.all([
      getConceptTeamsAll(season),
      slot(() => db.$queryRawUnsafe<Row[]>(
        `SELECT "eventCode", "eventName", "eventStart", name, city, state, country, rank, wins, losses, ties,
                "npOpr", "autoOpr", "teleOpr", "endgameOpr", "npMax", "npAvg"
           FROM ${STATS} x WHERE season = $1 AND "teamNumber" = $2 ORDER BY "eventStart", "eventCode"`, season, team)),
      slot(() => db.$queryRawUnsafe<Row[]>(
        `SELECT "eventCode", "matchKey", level, "matchNumber", series, alliance, "npPoints", "totalPoints", "opponentTotal", teams, opponents
           FROM season_match_stats WHERE season = $1 AND teams::jsonb @> $2::jsonb
          ORDER BY "eventCode", level DESC, series, "matchNumber"`, season, JSON.stringify([{ number: team }]))),
      db.teamCareerSeason.findMany({ where: { teamNumber: team }, orderBy: { season: 'asc' } }).catch(() => []),
      teamCareerApi(team),
    ]);
    const [bests, info, ranks] = await Promise.all([seasonBests(season).catch(() => [] as Bests), within(teamInfo(team), 3000), within(teamRanks(team), 4000)]);
    const codes = evs.map((e) => String(e.eventCode));
    const sizes = codes.length ? await slot(() => db.$queryRawUnsafe<Row[]>(
      `SELECT t."eventCode", COUNT(*) n, COUNT(t."npOpr") o, COUNT(*) FILTER (WHERE t."npOpr" > m."npOpr") up
         FROM ${STATS} t JOIN ${STATS} m ON m.season = t.season AND m."eventCode" = t."eventCode" AND m."teamNumber" = $3
        WHERE t.season = $1 AND t."eventCode" = ANY($2::text[]) GROUP BY t."eventCode"`,
      season, codes, team)).catch(() => []) : [];
    const size = new Map(sizes.map((r) => [String(r.eventCode), num(r.n)])), opr = new Map(sizes.map((r) => [String(r.eventCode), { r: num(r.up) + 1, of: num(r.o) }]));
    const apiEv = new Map((api.events[season] ?? []).map((e) => [e.code, e]));
    const me = evs[0];
    const row = all.find((r) => r.n === team) ?? null;
    // Сезона нет ни в базе, ни в API -- такой команды в этом сезоне не было.
    if (!me && !row && !api.seasons.includes(season)) return null;
    // Имя для сезона, которого нет в базе, -- из текущего рейтинга.
    const known = me ?? (season === CURRENT_SEASON ? null : (await getConceptTeamsAll(CURRENT_SEASON)).find((r) => r.n === team));
    // Места в мире по каждой цифре: 1 + сколько команд строго лучше.
    const mine = bests.find((b) => b.n === team);
    const M: ['np' | 'au' | 'te' | 'en', string][] = [['np', 'npOPR'], ['au', 'Auto'], ['te', 'TeleOp'], ['en', 'Endgame']];
    const metrics = mine ? M.filter(([k]) => mine[k] != null).map(([k, label]) => {
      const v = mine[k] as number, have = bests.filter((r) => r[k] != null);
      const rank = 1 + have.filter((r) => (r[k] as number) > v).length;
      return { k, label, v: Math.round(v * 10) / 10, rank, of: have.length, pct: have.length > 1 ? Math.round(((have.length - rank) / (have.length - 1)) * 10000) / 100 : 100 };
    }) : [];
    const mini = (j: unknown): Mini[] => ((j as T) ?? []).map((t) => ({ n: t.number, m: t.name ?? `Team ${t.number}`, g: logoExt(t.number) }));
    const det = new Map(await Promise.all(codes.map(async (c) => [c, await within(getEventDetail(season, c), 8000).catch(() => null)] as const)));
    const meets = new Set((await loadSeasonEvents(season).catch(() => [])).filter((e) => e.type === 'League Meet').map((e) => e.code));
    const byEvent = new Map<string, ConceptTeamMatch[]>();
    for (const m of ms) {
      const lvl = String(m.level);
      const tot = m.totalPoints == null ? null : num(m.totalPoints), opp = m.opponentTotal == null ? null : num(m.opponentTotal);
      const list = byEvent.get(String(m.eventCode)) ?? [];
      list.push({
        no: /^qual/i.test(lvl) ? `Q${num(m.matchNumber)}` : `P${num(m.series ?? 0) || num(m.matchNumber)}`,
        side: String(m.alliance), p: num(m.npPoints ?? 0), tot, opp,
        res: tot == null || opp == null ? null : tot > opp ? 'W' : tot < opp ? 'L' : 'T',
        with: mini(m.teams).filter((t) => t.n !== team), vs: mini(m.opponents),
        ...(() => {
          const key = String(m.matchKey).replace(/:(red|blue)$/, ''), d = det.get(String(m.eventCode))?.matches[key];
          const mine = m.alliance === 'red' ? d?.red : d?.blue, theirs = m.alliance === 'red' ? d?.blue : d?.red;
          return { key, ec: String(m.eventCode), rp: mine?.rp ?? null, orp: theirs?.rp ?? null, bonus: mine?.bonus ?? [] };
        })(),
      });
      byEvent.set(String(m.eventCode), list);
    }
    const f1 = (v: unknown) => (v == null ? null : Math.round(num(v) * 10) / 10);
    const c = row?.c ?? flag((me?.country as string) ?? null);
    const inCountry = all.filter((r) => r.c === c), inState = all.filter((r) => r.c === c && r.s === row?.s);
    const among = (list: { n: number }[] | null, k: 'np' | 'au' | 'te') => {
      if (!mine || mine[k] == null || (list && !list.length)) return null;
      const ids = list && new Set(list.map((r) => r.n));
      return 1 + bests.filter((b) => b[k] != null && (!ids || ids.has(b.n)) && (b[k] as number) > (mine[k] as number)).length;
    };
    return {
      n: team, m: String(me?.name ?? row?.m ?? (known as { m?: string; name?: string } | undefined)?.m ?? (known as { name?: string } | undefined)?.name ?? `Team ${team}`), city: (me?.city as string) ?? row?.ct ?? null, state: (me?.state as string) ?? row?.s ?? null,
      country: COUNTRY_NAME[String(me?.country)] ?? ((me?.country as string) ?? null), c, g: logoExt(team),
      photo: robotPhoto(team), instagram: teamInstagram(team, info?.website), row,
      rank: {
        world: row?.r ?? 0, worldOf: all.length,
        country: row ? inCountry.findIndex((r) => r.n === team) + 1 : 0, countryOf: inCountry.length,
        state: row && row.s ? inState.findIndex((r) => r.n === team) + 1 : null, stateOf: inState.length,
      },
      events: evs.map((e) => ({
        code: String(e.eventCode), name: String(e.eventName), start: (e.eventStart as string) ?? null,
        of: det.get(String(e.eventCode))?.teams || size.get(String(e.eventCode)) || null, where: apiEv.get(String(e.eventCode))?.where ?? null,
        rs: meets.has(String(e.eventCode)) ? null : det.get(String(e.eventCode))?.ranks[team]?.rs ?? null,
        oprRank: e.npOpr == null ? null : opr.get(String(e.eventCode))?.r ?? null, oprOf: opr.get(String(e.eventCode))?.of ?? null,
        rank: e.rank == null || meets.has(String(e.eventCode)) ? null : num(e.rank), lr: e.rank != null && meets.has(String(e.eventCode)) ? det.get(String(e.eventCode))?.ranks[team]?.rank ?? num(e.rank) : null,
        ...((l) => ({ w: l('W'), l: l('L'), t: l('T') }))((r: string) => (byEvent.get(String(e.eventCode)) ?? []).filter((m) => m.no.startsWith('Q') && m.res === r).length),
        np: f1(e.npOpr), au: f1(e.autoOpr), te: f1(e.teleOpr), en: f1(e.endgameOpr), mx: e.npMax == null ? null : num(e.npMax), avg: f1(e.npAvg),
        matches: byEvent.get(String(e.eventCode)) ?? [],
      })),
      career: past.map((p) => ({ season: p.season, events: p.events, w: p.wins, l: p.losses, t: p.ties, peak: p.peakPlacement,
        awards: ((p.awards as { type: string }[]) ?? []).map((a) => a.type) })),
      ranks: ranks ?? [],
      info: info ?? { rookie: null, school: null, website: null, sponsors: [] },
      seasons: [...new Set([...api.seasons, ...(row || me ? [season] : [])])].sort((a, b) => b - a),
      metrics, places: Object.fromEntries((['np', 'au', 'te'] as const).map((k) => [k, [among(null, k), among(inCountry, k), row?.s ? among(inState, k) : null]])),
      // FIRST lists a division's winners twice: at the division and again at the whole event. The division keeps the award.
      banners: api.banners.filter((x) => { const m = /^(.+ Division) (Winning|Finalist) Alliance/.exec(x.name);
        return !m || x.event.endsWith(m[1]) || !api.banners.some((o) => o !== x && o.season === x.season && o.event.endsWith(m[1]) && o.name.includes(`${m[2]} Alliance`)); }).sort((a, b) => b.season - a.season || (a.name.startsWith('Inspire') ? -1 : 0) - (b.name.startsWith('Inspire') ? -1 : 0)),
      apiEvents: evs.length ? [] : api.events[season] ?? [],
      upcoming: (api.events[season] ?? []).filter((e) => !codes.includes(e.code) && (e.start ?? '') > new Date().toISOString().slice(0, 10))
        .sort((a, b) => String(a.start).localeCompare(String(b.start))),
      rivals: (() => {
        const p = new Map<number, { n: number; m: string; g: string | null; games: number; w: number; l: number }>();
        for (const list of byEvent.values()) for (const m of list) for (const t of m.vs) {
          const x = p.get(t.n) ?? { ...t, games: 0, w: 0, l: 0 };
          x.games++; if (m.res === 'W') x.w++; if (m.res === 'L') x.l++;
          p.set(t.n, x);
        }
        return [...p.values()].sort((a, b) => b.games - a.games || b.l - a.l).slice(0, 6);
      })(),
      partners: (() => {
        const p = new Map<number, { n: number; m: string; g: string | null; games: number; w: number; l: number }>();
        for (const list of byEvent.values()) for (const m of list) for (const t of m.with) {
          const x = p.get(t.n) ?? { ...t, games: 0, w: 0, l: 0 };
          x.games++; if (m.res === 'W') x.w++; if (m.res === 'L') x.l++;
          p.set(t.n, x);
        }
        return [...p.values()].sort((a, b) => b.games - a.games || b.w - a.w).slice(0, 6);
      })(),
    };
  }, (r) => (r ? 300 : 15));
}
