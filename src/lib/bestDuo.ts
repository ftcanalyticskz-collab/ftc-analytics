import { cached } from './cache';
import { config } from './config';

/**
 * Лучший альянсный счёт сезона в каждом регионе.
 *
 * Величина -- не OPR команды, а то, что две команды набрали в одном матче:
 * вопрос «кто сильнее» и вопрос «какая пара дала максимум» -- разные, и второй
 * в альянс-селекшене весит больше. Сильная команда с слабым напарником даёт
 * меньше, чем две средних, которые друг друга дополняют.
 *
 * Регионы берутся из самой схемы провайдера, а не списком в коде: он их
 * переименовывает между сезонами (USTX разошёлся на USTXCE, USTXNO, USTXSO и
 * USTXWP), и зашитый список молча устарел бы -- запрос продолжал бы
 * выполняться, просто половина мира выпала бы из ответа.
 */

export interface DuoTeam {
  teamNumber: number;
  name: string;
}

export interface DuoRow {
  /** Код региона у провайдера: `CN`, `KZ`, `USMI`. */
  region: string;
  np: number;
  total: number | null;
  auto: number | null;
  teleop: number | null;
  teams: DuoTeam[];
  eventName: string | null;
  eventStart: string | null;
  city: string | null;
  country: string | null;
}

/**
 * Пакет псевдонимов за один заход.
 *
 * Сто тридцать регионов одним запросом провайдер отдаёт больше минуты, а
 * сорока отвечает за секунды -- ограничение не в объёме ответа, а в том, как
 * он разбирает запрос.
 */
const CHUNK = 40;

/** Сводные строки провайдера -- не регионы: `All` занял бы первое место. */
const NOT_A_REGION = new Set(['All', 'UnitedStates', 'International']);

/** Турниры, на которых разыгрывается продвижение. Скримиджи -- не они. */
const OFFICIAL = new Set([
  'Qualifier',
  'LeagueMeet',
  'LeagueTournament',
  'Championship',
  'FIRSTChampionship',
  'SuperQualifier',
  'Premier',
]);

/** Тренировка: счёт настоящий, но условия другие. */
const PRACTICE = /scrimmage|practice|skirmish/i;

/**
 * Идёт ли матч этого турнира в зачёт.
 *
 * Официальные типы -- да, всегда. Сложность в `NonAdvancement`: под одним
 * типом у провайдера лежат и товарищеские игры, и крупные региональные кубки,
 * которые просто не дают путёвки дальше -- «AI & Digital Bridge Cup» в Астане
 * собрал 248 очков и стоит в одном ряду с квалификациями, а «NTX Metrocon
 * Scrimmage» -- тренировка на полполя. Отличить их типом нельзя, он один;
 * организаторы помечают разницу в названии, и это единственный признак,
 * который в данных есть.
 */
function counts(type: string, name: string): boolean {
  if (OFFICIAL.has(type)) return true;
  return type === 'NonAdvancement' && !PRACTICE.test(name);
}

/**
 * Регион для показа: страна, а у США -- штат.
 *
 * Провайдер режет и то, и другое мельче: Техас у него разошёлся на четыре
 * кода, Онтарио и Альберта стоят отдельно от Канады. В списке «лучшая пара
 * региона» это даёт Техас дважды подряд с разными числами, что читается как
 * ошибка. Хвост кода отбрасывается, и в строке остаётся то, чем регион
 * называют вслух.
 */
function displayRegion(code: string): string {
  if (code.startsWith('US') && code.length > 2) return `US${code.slice(2, 4)}`;
  return code.length > 2 ? code.slice(0, 2) : code;
}

interface RawMatch {
  alliance: string;
  match: {
    event?: {
      name?: string | null;
      start?: string | null;
      type?: string | null;
      location?: { city?: string | null; country?: string | null } | null;
    } | null;
    scores?: Record<string, { totalPoints?: number; totalPointsNp?: number; autoPoints?: number; dcPoints?: number } | null> | null;
    teams?: { teamNumber: number; alliance: string; team?: { name?: string | null } | null }[] | null;
  };
}

async function graph<T>(query: string): Promise<T | null> {
  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
      cache: 'no-store',
    } as RequestInit);
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: T };
    return json.data ?? null;
  } catch {
    return null;
  }
}

async function regionCodes(): Promise<string[]> {
  const data = await graph<{ __type?: { enumValues?: { name: string }[] } | null }>(
    '{ __type(name: "RegionOption") { enumValues { name } } }',
  );
  return (data?.__type?.enumValues ?? []).map((value) => value.name).filter((name) => !NOT_A_REGION.has(name));
}

function toRow(region: string, raw: RawMatch): DuoRow | null {
  const side = raw.alliance.toLowerCase();
  const score = raw.match.scores?.[side] ?? null;
  const np = score?.totalPointsNp;
  if (typeof np !== 'number') return null;
  if (!counts(raw.match.event?.type ?? '', raw.match.event?.name ?? '')) return null;

  const teams = (raw.match.teams ?? [])
    .filter((entry) => entry.alliance.toLowerCase() === side)
    .map((entry) => ({ teamNumber: entry.teamNumber, name: (entry.team?.name ?? '').trim() }));
  if (teams.length < 2) return null;

  return {
    region,
    np,
    total: score?.totalPoints ?? null,
    auto: score?.autoPoints ?? null,
    teleop: score?.dcPoints ?? null,
    teams,
    eventName: raw.match.event?.name ?? null,
    eventStart: raw.match.event?.start ?? null,
    city: raw.match.event?.location?.city ?? null,
    country: raw.match.event?.location?.country ?? null,
  };
}

/**
 * Лучшие пары сезона, по убыванию счёта.
 *
 * Регионы провайдера перекрываются: тот же матч приходит и под `USTX`, и под
 * `USTXCE`, и в списке он встал бы двумя строками подряд с одинаковыми
 * числами. Матч опознаётся по турниру, счёту и составу; остаётся тот код, что
 * встретился первым, то есть более общий.
 */
export async function bestDuos(season: number, limit = 10): Promise<DuoRow[]> {
  return cached(`bestDuo:${season}:${limit}`, config.ttl.static, async () => {
    const codes = await regionCodes();
    if (codes.length === 0) return [];

    const fragment = `fragment M on MatchRecords { data { data { alliance match {
      event { name start type location { city country } }
      scores { ... on MatchScores${season} {
        red { totalPoints totalPointsNp autoPoints dcPoints }
        blue { totalPoints totalPointsNp autoPoints dcPoints } } }
      teams { teamNumber alliance team { name } }
    } } } }`;

    const found: DuoRow[] = [];

    for (let start = 0; start < codes.length; start += CHUNK) {
      const chunk = codes.slice(start, start + CHUNK);
      const fields = chunk
        .map(
          (code, index) =>
            `r${index}: matchRecords(season: ${season}, sortBy: "totalPointsNp", sortDir: Desc, region: ${code}, skip: 0, take: 1) { ...M }`,
        )
        .join('\n');

      const data = await graph<Record<string, { data?: { data: RawMatch }[] } | null>>(
        `${fragment}\nquery Best {\n${fields}\n}`,
      );
      if (!data) continue;

      chunk.forEach((code, index) => {
        const rows = data[`r${index}`]?.data ?? [];
        if (rows.length === 0) return;
        const row = toRow(code, rows[0].data);
        if (row) found.push(row);
      });
    }

    found.sort((a, b) => b.np - a.np);

    const seen = new Set<string>();
    const unique: DuoRow[] = [];
    for (const row of found) {
      const key = displayRegion(row.region);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push({ ...row, region: key });
    }

    return unique.slice(0, limit);
  });
}
