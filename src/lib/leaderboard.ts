import { currentSeason } from './config';
import { databaseLive } from './db';
import { scanRegions, scanSeason, type ScanTeamRow } from './seasonScan';
import { storedTeamRows, worldRanking } from './seasonStore';

/**
 * Рейтинг сезона: лучший турнир каждой команды, по порядку.
 *
 * Считается нашим проходом по официальным данным FIRST (`seasonScan`): турниры
 * сезона, по каждому рейтинг и матчи, OPR по квалификации. Готового рейтинга
 * сезона FIRST не публикует, поэтому строка здесь -- наш расчёт по его
 * числам, а не чужая таблица.
 *
 * Страница режется здесь же: в регионе бывает больше тысячи строк, и отдавать
 * их все значит мегабайт разметки, который никто не читает.
 */

export interface TeamRecordRow {
  /**
   * Место в рейтинге, или null у второго и дальше турниров команды: место
   * считается один раз, по лучшему результату, но остальные турниры видны.
   */
  place: number | null;
  teamNumber: number;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
  eventCode: string;
  eventName: string;
  eventStart: string | null;
  eventEnd: string | null;
  /** OPR без штрафных -- по нему и строится рейтинг. */
  npOpr: number | null;
  autoOpr: number | null;
  dcOpr: number | null;
  /**
   * Ручное управление и финал матча по отдельности.
   *
   * `dcOpr` складывает их в одно число, и до сих пор этого хватало. Новой
   * странице рейтинга нужны три фазы врозь -- полоса под каждой командой
   * показывает, из чего её OPR сложился, а слитая пара этого не говорит.
   * В `season_team_stats` они и так лежат раздельно.
   */
  teleOpr: number | null;
  endgameOpr: number | null;
  /** Сколько набирал соперник при этой команде. Меньше -- лучше. */
  dpr: number | null;
  /** Вклад в разрыв по счёту: `totalOpr - dpr`. */
  ccwm: number | null;
  /**
   * Сезонный рейтинг: сколько команда прибавляет альянсу к счёту сейчас, по
   * всем её матчам сезона в порядке времени. Одинаковый во всех строках
   * команды -- он не про турнир, а про сезон.
   */
  epa: number | null;
  /** Средний счёт матча без штрафных. */
  npAvg: number | null;
  rank: number | null;
  /**
   * Место в мире и сколько команд в рейтинге -- из фонового прохода по всем
   * турнирам сезона. Пока он не прошёл, оба пусты: придумывать нельзя.
   */
  worldRank: number | null;
  rankedTeams: number | null;
  wins: number | null;
  losses: number | null;
  ties: number | null;
}

export interface TeamRecordsPage {
  rows: TeamRecordRow[];
  /**
   * Пусто потому, что данные не прочитались, а не потому, что их нет.
   *
   * Без этого страница на любую пустоту отвечала «сезон только начался»: на
   * живой базе с шестью тысячами команд это ложь, и видел её каждый, кто
   * зашёл в ту секунду, когда база не ответила. Два состояния выглядели
   * одинаково, а значат они противоположное.
   */
  unreachable: boolean;
  /** Сколько строк во всём рейтинге после фильтра по региону. */
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export const RECORD_SORTS = ['npOpr', 'epa', 'autoOpr', 'dcOpr', 'ccwm', 'dpr', 'npAvg', 'rank', 'record'] as const;
export type RecordSort = (typeof RECORD_SORTS)[number];

// The sorts the UI actually offers.
const ACTIVE_SORTS: readonly string[] = RECORD_SORTS;

export const PAGE_SIZE = 50;

export function isRecordSort(value: string | undefined): value is RecordSort {
  return !!value && ACTIVE_SORTS.includes(value);
}

/**
 * Чем сортировать.
 *
 * Пусто (команда не играла квалификацию, OPR не определён) всегда уходит в
 * конец, в обе стороны сортировки: иначе при сортировке по возрастанию первыми
 * шли бы команды без результата.
 */
function sortValue(row: ScanTeamRow, sort: RecordSort): number | null {
  switch (sort) {
    case 'npOpr':
      return row.npOpr;
    case 'autoOpr':
      return row.autoOpr;
    case 'dcOpr':
      return row.dcOpr;
    case 'ccwm':
      return row.ccwm;
    case 'epa':
      return row.epa;
    // Пропущенные очки тем лучше, чем их меньше, поэтому знак перевёрнут.
    case 'dpr':
      return row.dpr == null ? null : -row.dpr;
    case 'npAvg':
      return row.npAvg;
    // Место на турнире тем лучше, чем меньше, поэтому знак перевёрнут.
    case 'rank':
      return row.rank == null ? null : -row.rank;
    case 'record': {
      const played = row.wins + row.losses + row.ties;
      return played === 0 ? null : (row.wins + row.ties / 2) / played;
    }
  }
}

export interface TeamRecordsQuery {
  season: number;
  page?: number;
  sort?: RecordSort;
  desc?: boolean;
  region?: string;
  /** Коды турниров, которыми ограничен рейтинг, или null -- без ограничения. */
  codes?: string[] | null;
}

export async function getTeamRecords({
  season,
  page = 1,
  sort = 'npOpr',
  desc = true,
  region = 'All',
  codes = null,
}: TeamRecordsQuery): Promise<TeamRecordsPage> {
  const current = Math.max(1, Math.floor(page));
  const skip = (current - 1) * PAGE_SIZE;

  /**
   * Сначала то, что посчитал фоновый проход: только там есть весь мир.
   * Если региона в базе ещё нет -- считаем его на месте, как и раньше.
   */
  const stored = await storedTeamRows(season, region);
  const all = stored ?? (await scanSeason(season, region)).teams;

  /**
   * Фильтр по типу турнира приходит списком кодов.
   *
   * Место пересчитывается по тому, что осталось: «первый среди официальных
   * турниров» -- отдельное утверждение, и подставлять в него место, занятое
   * на товарищеской игре, нельзя.
   */
  const wanted = codes ? new Set(codes) : null;
  const source = wanted ? all.filter((row) => wanted.has(row.eventCode)) : all;

  // Мировое место -- из той же базы. Регион её ещё не заполнил -- значит
  // прочерк: место в мире по одному региону не считается.
  const world = await worldRanking(season);

  const ordered = [...source].sort((a, b) => {
    const left = sortValue(a, sort);
    const right = sortValue(b, sort);
    if (left == null && right == null) return a.teamNumber - b.teamNumber;
    if (left == null) return 1;
    if (right == null) return -1;
    if (left !== right) return desc ? right - left : left - right;
    return a.teamNumber - b.teamNumber;
  });

  /**
   * Одна строка на команду -- та, что первой встретилась в `ordered`, то
   * есть с её лучшим результатом (сортировка уже поставила его первым).
   *
   * Команда без единого посчитанного npOPR (турнир был, но очков по нему не
   * вышло -- сошла с квалов, данные турнира не разобраны) всё равно попадала
   * сюда строкой, и «1-50 of N» считало N по ней, а плитка «Teams with
   * results» -- по `worldRanking()`, который такую команду не берёт вовсе.
   * Отсюда и разъезд чисел на одной и той же странице: `world` ниже уже
   * хранит ровно тех, у кого есть результат, так что то же условие решает
   * и здесь.
   */
  const seen = new Set<number>();
  const rows: TeamRecordRow[] = [];
  for (const row of ordered) {
    if (seen.has(row.teamNumber)) continue;
    // `world` ещё не наполнен (фоновый проход не прошёл, базы нет на
    // разработке) -- тогда он пуст целиком, и это условие убрало бы всех
    // подряд. Фильтр по результату имеет смысл только когда есть с чем
    // сравнивать.
    if (world.size > 0 && !world.has(row.teamNumber)) continue;
    seen.add(row.teamNumber);

    rows.push({
      place: seen.size,
      teamNumber: row.teamNumber,
      name: row.name,
      city: row.city,
      state: row.state,
      country: row.country,
      eventCode: row.eventCode,
      eventName: row.eventName,
      eventStart: row.eventStart,
      eventEnd: row.eventEnd,
      npOpr: row.npOpr,
      autoOpr: row.autoOpr,
      dcOpr: row.dcOpr,
      teleOpr: row.teleOpr,
      endgameOpr: row.endgameOpr,
      dpr: row.dpr,
      ccwm: row.ccwm,
      epa: row.epa,
      npAvg: row.npAvg,
      rank: row.rank,
      worldRank: world.get(row.teamNumber)?.rank ?? null,
      rankedTeams: world.get(row.teamNumber)?.outOf ?? null,
      wins: row.wins,
      losses: row.losses,
      ties: row.ties,
    });
  }

  return {
    rows: rows.slice(skip, skip + PAGE_SIZE),
    // База спрашивается только когда показывать нечего: в обычном случае
    // ответ уже есть, и лишняя проверка живости ничего не решает.
    unreachable: rows.length === 0 && !(await databaseLive()),
    total: rows.length,
    page: current,
    pageSize: PAGE_SIZE,
    pages: Math.max(1, Math.ceil(rows.length / PAGE_SIZE)),
  };
}

/** Регионы сезона -- официальные коды с турниров FIRST. */
export async function getRegions(): Promise<string[]> {
  const regions = await scanRegions(currentSeason());
  return regions.length > 1 ? regions : ['All'];
}
