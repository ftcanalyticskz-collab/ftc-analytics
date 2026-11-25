import { cached } from './cache';
import { config, currentSeason } from './config';
import { getRegionCounts, type RegionCounts } from './regionCounts';
import type { Dict } from './i18n';
import { regionName } from './regions';

/**
 * Разборы -- аналитические сюжеты, собранные из данных сезона.
 *
 * Разница между этим модулем и лентой: лента отвечает «что случилось», разбор
 * отвечает «что из этого следует». «Команда 19163 выиграла Астану» -- новость.
 * «Казахстан по среднему OPR сильнее двадцати восьми регионов» -- разбор.
 *
 * Жёсткое правило то же: каждое утверждение опирается на величину, которую
 * можно показать рядом. Поэтому разбор здесь -- не текст, а таблица с
 * заголовком: сюжет состоит из строк с числами, а словесную часть -- название,
 * вопрос, пояснение к столбцу -- даёт словарь. Фразы вида «эта команда
 * выглядит сильной» в разборах не бывает: либо есть число, либо строки нет.
 *
 * Каждый сюжет считается одним запросом к провайдеру и кэшируется, так что
 * страница разборов -- это один запрос на сюжет на окно, а не на посетителя.
 */

export type StorySlug =
  | 'country-strength'
  | 'top-auto'
  | 'most-consistent'
  | 'record-breakers'
  | 'rookie-watch'
  | 'region-growth'
  | 'season-scale';

/** Как показывать число в столбце. */
export type StoryFormat = 'number' | 'decimal' | 'integer' | 'percent' | 'team' | 'text';

export interface StoryColumn {
  /** Ключ в `values` строки. */
  key: string;
  /** Ключ подписи в словаре разборов. */
  label: string;
  format: StoryFormat;
  /** Столбец, по которому сюжет отсортирован. Выделяется в таблице. */
  lead?: boolean;
}

export interface StoryRow {
  /** Место в этом сюжете, 1-based. */
  place: number;
  /** Что это за строка: команда, регион, сезон. */
  title: string;
  subtitle: string | null;
  /** Команда, когда строка о команде -- чтобы строка вела в профиль. */
  teamNumber: number | null;
  country: string | null;
  values: Record<string, number | string | null>;
}

export interface Story {
  slug: StorySlug;
  /** Главная величина сюжета, для карточки на обзорной странице. */
  headline: { value: number | string | null; format: StoryFormat; of: string | null } | null;
  columns: StoryColumn[];
  rows: StoryRow[];
  /** Сколько строк всего, когда показана только верхушка. */
  total: number | null;
  /** Сезон, о котором сюжет. */
  season: number;
  /** Данные получить не удалось: сюжет пустой, и это видно. */
  stale: boolean;
}

/**
 * Ключ сюжета в словаре.
 *
 * Адрес сюжета -- через дефис (`country-strength`), ключ в словаре -- одним
 * словом (`countryStrength`): адрес читает человек, ключ -- TypeScript, и
 * выводить одно из другого строковой операцией значит потерять проверку типов
 * на именах, которых семь и которые легко разъезжаются.
 */
export const STORY_KEY: Record<StorySlug, keyof Dict['stories']['names']> = {
  'country-strength': 'countryStrength',
  'top-auto': 'topAuto',
  'most-consistent': 'mostConsistent',
  'record-breakers': 'recordBreakers',
  'rookie-watch': 'rookieWatch',
  'region-growth': 'regionGrowth',
  'season-scale': 'seasonScale',
};

/** Сколько строк показывать в сюжете. */
const ROWS = 15;

/** Порядок сюжетов на обзорной странице: сначала те, что о сезоне целиком. */
export const STORY_ORDER: StorySlug[] = [
  'country-strength',
  'record-breakers',
  'top-auto',
  'most-consistent',
  'region-growth',
  'rookie-watch',
  'season-scale',
];

// ---------------------------------------------------------------------------
// Запросы
// ---------------------------------------------------------------------------

async function graph<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      cache: 'no-store',
    } as RequestInit);

    if (!response.ok) return null;
    const json = (await response.json()) as { data?: T };
    return json.data ?? null;
  } catch {
    return null;
  }
}

/**
 * Показатели команды за турнир -- та же объединённая структура, что в рейтинге.
 *
 * Провайдер меняет состав полей каждый сезон, поэтому запрос называет
 * конкретный тип сезона. Общими остаются `opr`, `avg`, `dev` и место.
 */
function statsType(season: number): string {
  if (season === 2020 || season === 2021) return `TeamEventStats${season}Trad`;
  return `TeamEventStats${season}`;
}

export interface TepRow {
  filterSkipRank: number;
  data: {
    teamNumber: number;
    eventCode: string;
    team?: {
      name?: string | null;
      location?: { city: string | null; state: string | null; country: string | null } | null;
    } | null;
    event?: { name?: string | null; start?: string | null } | null;
    stats?: {
      rank?: number | null;
      opr?: { totalPointsNp?: number | null; autoPoints?: number | null; dcPoints?: number | null } | null;
      avg?: { totalPointsNp?: number | null } | null;
      dev?: { totalPointsNp?: number | null } | null;
      max?: { totalPointsNp?: number | null } | null;
    } | null;
  };
}

/**
 * Страницами по пятьдесят -- потому что иначе провайдер отдаёт пятьдесят.
 *
 * `take` он принимает любой и молча обрезает ответ: на `take: 1000` приходит
 * ровно пятьдесят строк и никакой ошибки. Разбор «у какой страны сильнейшие
 * команды» на такой выборке насчитал пять стран из ста с лишним и объявил, что
 * в США тридцать три команды с результатом -- при шести тысячах в сезоне.
 * Ошибка не выглядела ошибкой: таблица была заполнена и числа в ней верные,
 * просто не те.
 *
 * Поэтому страницы запрашиваются псевдонимами в одном запросе: двадцать по
 * пятьдесят -- это тысяча строк и по-прежнему один круг к провайдеру.
 */
const TEP_PAGE = 50;

/**
 * Верхние строки рейтинга команд по выбранному показателю.
 *
 * `sortBy` -- строка, которую провайдер понимает; неизвестную он молча
 * игнорирует и отдаёт сортировку по умолчанию, поэтому здесь используются
 * только проверенные ключи его собственной таблицы.
 */
export async function tepTop(
  season: number,
  sortBy: string,
  take: number,
  region = 'All',
  extraTeamFields = '',
): Promise<{ rows: TepRow[]; count: number } | null> {
  const type = statsType(season);
  const pages = Math.max(1, Math.ceil(take / TEP_PAGE));

  const body = `{
        count
        data {
          filterSkipRank
          data {
            teamNumber
            eventCode
            team { name location { city state country }${extraTeamFields} }
            event { name start }
            stats {
              ... on ${type} {
                rank
                opr { totalPointsNp autoPoints dcPoints }
                avg { totalPointsNp }
                dev { totalPointsNp }
                max { totalPointsNp }
              }
            }
          }
        }
      }`;

  const fields = Array.from({ length: pages }, (_, index) =>
    `p${index}: tepRecords(season: $season, sortBy: $sortBy, sortDir: Desc, region: $region, skip: ${index * TEP_PAGE}, take: ${TEP_PAGE}) ${body}`,
  ).join('\n      ');

  const query = `query StoryTep($season: Int!, $sortBy: String!, $region: RegionOption!) {\n      ${fields}\n    }`;

  const data = await graph<Record<string, { count: number; data: TepRow[] } | null>>(query, {
    season,
    sortBy,
    region,
  });
  if (!data) return null;

  const rows: TepRow[] = [];
  let count = 0;
  for (let index = 0; index < pages; index += 1) {
    const page = data[`p${index}`];
    if (!page) continue;
    count = page.count;
    rows.push(...page.data);
    // Страница пришла неполной -- дальше строк нет, и остальные псевдонимы
    // вернули пустоту.
    if (page.data.length < TEP_PAGE) break;
  }

  return { rows: rows.slice(0, take), count };
}

function placeLine(row: TepRow['data']): string | null {
  const parts = [row.team?.location?.city, row.team?.location?.state, row.team?.location?.country].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

/** Строка о команде, одинаково собранная во всех сюжетах. */
function teamRow(place: number, row: TepRow['data'], values: StoryRow['values']): StoryRow {
  return {
    place,
    title: row.team?.name?.trim() || `Team ${row.teamNumber}`,
    subtitle: placeLine(row),
    teamNumber: row.teamNumber,
    country: row.team?.location?.country ?? null,
    values,
  };
}

const EMPTY = (slug: StorySlug, season: number, columns: StoryColumn[]): Story => ({
  slug,
  headline: null,
  columns,
  rows: [],
  total: null,
  season,
  stale: true,
});

// ---------------------------------------------------------------------------
// Сюжеты
// ---------------------------------------------------------------------------

/**
 * Какая страна сильнее.
 *
 * Считается по странам, а не по регионам провайдера: у США регионов пятьдесят с
 * лишним, и в списке регионов страна целиком не видна. Сравнивается медиана
 * OPR лучших команд страны, а не среднее по всем: среднее по стране с тысячей
 * команд и по стране с четырьмя -- величины разной природы, и у первой оно
 * всегда ниже просто потому, что в неё входит длинный хвост.
 *
 * Поэтому строка требует порога: страна с одной командой из сравнения
 * исключается -- не потому, что её команда слабая, а потому, что одна команда
 * не описывает страну.
 */
const COUNTRY_MIN_TEAMS = 3;
const COUNTRY_SAMPLE = 10;

async function countryStrength(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'median', label: 'medianOpr', format: 'decimal', lead: true },
    { key: 'best', label: 'bestOpr', format: 'decimal' },
    { key: 'teams', label: 'rankedTeams', format: 'integer' },
  ];

  /**
   * Тысяча верхних строк рейтинга -- достаточная выборка.
   *
   * Сюжет о том, у кого сильные команды, а не о полном списке: за тысячей
   * строк OPR уже ниже медианы любой страны из верхушки, и на порядок стран
   * хвост не влияет. Зато один запрос вместо ста двадцати восьми.
   */
  const top = await tepTop(season, 'totalPointsNpOpr', 1000);
  if (!top) return EMPTY('country-strength', season, columns);

  const byCountry = new Map<string, number[]>();
  for (const entry of top.rows) {
    // Рейтинг считает команду один раз, по лучшему турниру; остальные её
    // строки помечены нулевым местом и в выборку не идут.
    if (entry.filterSkipRank <= 0) continue;
    const country = entry.data.team?.location?.country;
    const opr = entry.data.stats?.opr?.totalPointsNp;
    if (!country || typeof opr !== 'number') continue;
    const list = byCountry.get(country) ?? [];
    list.push(opr);
    byCountry.set(country, list);
  }

  const median = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => b - a).slice(0, COUNTRY_SAMPLE);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  };

  const rows = [...byCountry.entries()]
    .filter(([, values]) => values.length >= COUNTRY_MIN_TEAMS)
    .map(([country, values]) => ({ country, median: median(values), best: values[0], teams: values.length }))
    .sort((a, b) => b.median - a.median)
    .slice(0, ROWS)
    .map((row, index) => ({
      place: index + 1,
      title: row.country,
      subtitle: null,
      teamNumber: null,
      country: row.country,
      // Выборка пришла отсортированной по OPR, поэтому первое значение
      // страны -- её лучшая команда; искать максимум заново не нужно.
      values: { median: row.median, best: row.best, teams: row.teams },
    }));

  return {
    slug: 'country-strength',
    headline: rows[0] ? { value: rows[0].title, format: 'text', of: null } : null,
    columns,
    rows,
    total: byCountry.size,
    season,
    stale: false,
  };
}

/** Кто лучше всех играет автономный период. */
async function topAuto(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'auto', label: 'autoOpr', format: 'decimal', lead: true },
    { key: 'total', label: 'npOpr', format: 'decimal' },
    { key: 'share', label: 'autoShare', format: 'percent' },
  ];

  const top = await tepTop(season, 'autoPointsOpr', ROWS * 3);
  if (!top) return EMPTY('top-auto', season, columns);

  const rows = top.rows
    .filter((entry) => entry.filterSkipRank > 0 && typeof entry.data.stats?.opr?.autoPoints === 'number')
    .slice(0, ROWS)
    .map((entry, index) => {
      const auto = entry.data.stats?.opr?.autoPoints as number;
      const total = entry.data.stats?.opr?.totalPointsNp ?? null;
      return teamRow(index + 1, entry.data, {
        auto,
        total,
        // Доля автонома в общем OPR: показывает, на чём держится команда.
        share: total && total > 0 ? auto / total : null,
      });
    });

  return {
    slug: 'top-auto',
    headline: rows[0] ? { value: rows[0].values.auto, format: 'decimal', of: rows[0].title } : null,
    columns,
    rows,
    total: top.count,
    season,
    stale: false,
  };
}

/**
 * Кто играет ровнее всех.
 *
 * Постоянство здесь -- это разброс счёта относительно среднего: команда,
 * которая каждый матч набирает примерно одно и то же, предсказуема, и в
 * альянс-селекшене это стоит дороже, чем один яркий матч.
 *
 * Считается только по тем, у кого средний счёт уже высок. Иначе первое место
 * занимает команда, стабильно набирающая двадцать очков: разброс у неё
 * действительно нулевой, и к вопросу «кто надёжнее» это не относится.
 */
const CONSISTENCY_MIN_AVG = 0.6;

async function mostConsistent(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'consistency', label: 'consistency', format: 'percent', lead: true },
    { key: 'avg', label: 'npAvg', format: 'decimal' },
    { key: 'dev', label: 'deviation', format: 'decimal' },
  ];

  const top = await tepTop(season, 'totalPointsNpAvg', 300);
  if (!top) return EMPTY('most-consistent', season, columns);

  const eligible = top.rows.filter(
    (entry) =>
      entry.filterSkipRank > 0 &&
      typeof entry.data.stats?.avg?.totalPointsNp === 'number' &&
      typeof entry.data.stats?.dev?.totalPointsNp === 'number',
  );

  // Порог -- доля от лучшего среднего счёта сезона, а не фиксированное число:
  // игра меняется каждый год, и «высокий счёт» вместе с ней.
  const bestAvg = eligible[0]?.data.stats?.avg?.totalPointsNp ?? 0;
  const floor = bestAvg * CONSISTENCY_MIN_AVG;

  const rows = eligible
    .filter((entry) => (entry.data.stats?.avg?.totalPointsNp ?? 0) >= floor)
    .map((entry) => {
      const avg = entry.data.stats?.avg?.totalPointsNp as number;
      const dev = entry.data.stats?.dev?.totalPointsNp as number;
      return { entry, avg, dev, consistency: avg > 0 ? Math.max(0, 1 - dev / avg) : 0 };
    })
    .sort((a, b) => b.consistency - a.consistency)
    .slice(0, ROWS)
    .map((row, index) =>
      teamRow(index + 1, row.entry.data, { consistency: row.consistency, avg: row.avg, dev: row.dev }),
    );

  return {
    slug: 'most-consistent',
    headline: rows[0] ? { value: rows[0].values.consistency, format: 'percent', of: rows[0].title } : null,
    columns,
    rows,
    total: eligible.length,
    season,
    stale: false,
  };
}

/** Самые высокие одиночные матчи сезона -- кто поднимал планку. */
async function recordBreakers(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'max', label: 'bestMatch', format: 'integer', lead: true },
    { key: 'avg', label: 'npAvg', format: 'decimal' },
    { key: 'opr', label: 'npOpr', format: 'decimal' },
  ];

  const top = await tepTop(season, 'totalPointsNpMax', ROWS * 2);
  if (!top) return EMPTY('record-breakers', season, columns);

  const rows = top.rows
    .filter((entry) => typeof entry.data.stats?.max?.totalPointsNp === 'number')
    .slice(0, ROWS)
    .map((entry, index) =>
      teamRow(index + 1, entry.data, {
        max: entry.data.stats?.max?.totalPointsNp ?? null,
        avg: entry.data.stats?.avg?.totalPointsNp ?? null,
        opr: entry.data.stats?.opr?.totalPointsNp ?? null,
      }),
    );

  return {
    slug: 'record-breakers',
    headline: rows[0] ? { value: rows[0].values.max, format: 'integer', of: rows[0].title } : null,
    columns,
    rows,
    total: top.count,
    season,
    stale: false,
  };
}

/**
 * Лучшие команды-новички.
 *
 * Новичок -- команда, чей год вступления совпадает с сезоном. Провайдер отдаёт
 * `rookieYear` в профиле, а не в таблице рейтинга, поэтому верхушка рейтинга
 * читается вместе с годом вступления одним запросом и фильтруется здесь.
 */
async function rookieWatch(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'opr', label: 'npOpr', format: 'decimal', lead: true },
    { key: 'worldRank', label: 'worldRank', format: 'integer' },
    { key: 'rookieYear', label: 'rookieYear', format: 'integer' },
  ];

  const type = statsType(season);
  const query = `query StoryRookies($season: Int!, $take: Int!) {
    tepRecords(season: $season, sortBy: "totalPointsNpOpr", sortDir: Desc, region: All, skip: 0, take: $take) {
      count
      data {
        filterSkipRank
        data {
          teamNumber
          eventCode
          team {
            name
            rookieYear
            location { city state country }
            quickStats(season: $season) { tot { rank } }
          }
          event { name start }
          stats { ... on ${type} { rank opr { totalPointsNp } avg { totalPointsNp } } }
        }
      }
    }
  }`;

  type RookieRow = TepRow & {
    data: TepRow['data'] & {
      team?: (NonNullable<TepRow['data']['team']> & {
        rookieYear?: number | null;
        quickStats?: { tot?: { rank: number } | null } | null;
      }) | null;
    };
  };

  const data = await graph<{ tepRecords?: { count: number; data: RookieRow[] } | null }>(query, {
    season,
    // Новички редко попадают в первую сотню, поэтому выборка глубже остальных.
    take: 1500,
  });
  if (!data?.tepRecords) return EMPTY('rookie-watch', season, columns);

  const rows = data.tepRecords.data
    .filter((entry) => entry.filterSkipRank > 0 && entry.data.team?.rookieYear === season)
    .slice(0, ROWS)
    .map((entry, index) =>
      teamRow(index + 1, entry.data, {
        opr: entry.data.stats?.opr?.totalPointsNp ?? null,
        worldRank: entry.data.team?.quickStats?.tot?.rank ?? null,
        rookieYear: entry.data.team?.rookieYear ?? null,
      }),
    );

  return {
    slug: 'rookie-watch',
    headline: rows[0] ? { value: rows[0].values.opr, format: 'decimal', of: rows[0].title } : null,
    columns,
    rows,
    total: rows.length,
    season,
    stale: false,
  };
}

/**
 * Где FTC растёт быстрее всего.
 *
 * Сравниваются команды с опубликованным результатом в этом сезоне и в
 * предыдущем, по регионам провайдера. Это не то же, что число
 * зарегистрированных команд: регион, где сезон ещё не начался, здесь выглядит
 * пустым -- и это честно, потому что по результатам о нём пока нечего сказать.
 * Поэтому и подпись к столбцу говорит «команд с результатом», а не «команд».
 */
async function regionGrowth(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'gain', label: 'gain', format: 'integer', lead: true },
    { key: 'now', label: 'teamsNow', format: 'integer' },
    { key: 'before', label: 'teamsBefore', format: 'integer' },
  ];

  const [now, before] = await Promise.all([
    getRegionCounts(season).catch((): RegionCounts => ({})),
    getRegionCounts(season - 1).catch((): RegionCounts => ({})),
  ]);

  if (Object.keys(now).length === 0) return EMPTY('region-growth', season, columns);

  const rows = Object.entries(now)
    .map(([region, count]) => ({ region, now: count, before: before[region] ?? 0 }))
    .map((row) => ({ ...row, gain: row.now - row.before }))
    .filter((row) => row.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, ROWS)
    .map((row, index) => ({
      place: index + 1,
      title: regionName(row.region),
      subtitle: row.region,
      teamNumber: null,
      country: null,
      values: { gain: row.gain, now: row.now, before: row.before },
    }));

  return {
    slug: 'region-growth',
    headline: rows[0] ? { value: rows[0].values.gain, format: 'integer', of: rows[0].title } : null,
    columns,
    rows,
    total: Object.keys(now).length,
    season,
    stale: false,
  };
}

/**
 * Насколько этот сезон крупнее прошлых.
 *
 * Команды и матчи по годам, из собственных счётчиков провайдера. Сезоны 2020 и
 * 2021 в сравнении участвуют на общих правах, хотя они и были разделены на
 * обычный и дистанционный формат: счётчики считают их целиком, и исключать их
 * значило бы потерять два года истории ради аккуратности графика.
 */
async function seasonScale(season: number): Promise<Story> {
  const columns: StoryColumn[] = [
    { key: 'teams', label: 'activeTeams', format: 'integer', lead: true },
    { key: 'matches', label: 'matchesPlayed', format: 'integer' },
    { key: 'perTeam', label: 'matchesPerTeam', format: 'decimal' },
  ];

  const years: number[] = [];
  for (let year = season; year >= Math.max(2019, season - 7); year -= 1) years.push(year);

  const fields = years
    .map(
      (year) => `t${year}: activeTeamsCount(season: ${year})
      m${year}: matchesPlayedCount(season: ${year})`,
    )
    .join('\n    ');

  const data = await graph<Record<string, number | null>>(`query StoryScale {\n    ${fields}\n  }`, {});
  if (!data) return EMPTY('season-scale', season, columns);

  const rows = years
    .map((year) => ({ year, teams: data[`t${year}`] ?? null, matches: data[`m${year}`] ?? null }))
    .filter((row) => row.teams !== null || row.matches !== null)
    .map((row, index) => ({
      place: index + 1,
      title: `${row.year}–${String(row.year + 1).slice(2)}`,
      subtitle: null,
      teamNumber: null,
      country: null,
      values: {
        teams: row.teams,
        matches: row.matches,
        perTeam: row.teams && row.matches && row.teams > 0 ? row.matches / row.teams : null,
      },
    }));

  return {
    slug: 'season-scale',
    headline: rows[0] ? { value: rows[0].values.teams, format: 'integer', of: rows[0].title } : null,
    columns,
    rows,
    // Это не верхушка списка, а весь список: сезонов столько и есть.
    total: null,
    season,
    stale: false,
  };
}

// ---------------------------------------------------------------------------
// Точка входа
// ---------------------------------------------------------------------------

const BUILDERS: Record<StorySlug, (season: number) => Promise<Story>> = {
  'country-strength': countryStrength,
  'top-auto': topAuto,
  'most-consistent': mostConsistent,
  'record-breakers': recordBreakers,
  'rookie-watch': rookieWatch,
  'region-growth': regionGrowth,
  'season-scale': seasonScale,
};

export function isStorySlug(value: string | undefined): value is StorySlug {
  return !!value && value in BUILDERS;
}

/** Один сюжет. Кэшируется на статическое окно: сюжет -- не счёт в матче. */
export async function getStory(slug: StorySlug, season = currentSeason()): Promise<Story> {
  return cached(
    `story:${slug}:${season}`,
    config.ttl.static,
    () => BUILDERS[slug](season),
    // Пустой сюжет держится недолго: отказ провайдера не должен стоить
    // пятнадцати минут пустой страницы.
    (story) => (story.stale ? 30 : config.ttl.static),
  );
}

/** Все сюжеты сезона, в порядке обзорной страницы. */
export async function getStories(season = currentSeason()): Promise<Story[]> {
  return Promise.all(STORY_ORDER.map((slug) => getStory(slug, season)));
}
