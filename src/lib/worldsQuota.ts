import { cached } from './cache';
import { config } from './config';
import { groupRegions, COUNTRY_SENTINEL } from './regions';

export interface WorldsQuota {
  /** Slots the region's championship grants in total, Worlds and Premier combined. */
  total: number;
  /** Of those, how many are reserved for the FIRST Championship in Houston. */
  houston: number;
  /** Houston seats this season minus last season's, when both are published. */
  change: number | null;
}

/**
 * Каждой стране -- её квота на Хьюстон, с того же сайта, что и остальные
 * цифры продвижения.
 *
 * Разовый отчёт о продвижении конкретного турнира (`officialAdvancement.ts`)
 * отвечает «кто с этого турнира», а не «сколько у страны мест вообще» -- и у
 * растущей страны с несколькими дивизионами чемпионата своего отчёта может
 * не быть вовсе. Здесь другая страница: `FTCCMP1/advancement` одним списком
 * отдаёт квоту каждого региона на сезон вперёд, до того как сами турниры
 * сыграны. США и Канада в нём -- штаты и провинции по отдельности, как и
 * всюду у FIRST, поэтому они суммируются в страну той же функцией, что
 * группирует регион в выбор по странам.
 */
/** An empty map means the official page did not answer, so it is asked again in a minute. */
const ttlFor = (m: Map<string, unknown>) => (m.size ? config.ttl.static : 60);

export interface RegionQuota {
  total: number;
  houston: number;
}

/**
 * Квоты по регионам, не свёрнутые в страны.
 *
 * Странице билетов нужен именно регион: места на Хьюстон раздаёт чемпионат
 * штата, а не страна целиком, и в США строка «50 мест у США» не отвечает ни
 * на один вопрос, который там задают.
 */
export async function getRegionQuotas(season: number): Promise<Map<string, RegionQuota>> {
  return cached(`regionQuota:${season}`, config.ttl.static, async () => (await fetchQuotas(season)).byRegion, ttlFor);
}

/**
 * Та же квота, но по коду турнира, а не региона -- для редкого случая, когда
 * один регион раздаёт её двумя настоящими отдельными турнирами (Michigan --
 * NW и SE), и региональное число нельзя просто отдать каждому целиком.
 */
export async function getEventQuotas(season: number): Promise<Map<string, RegionQuota>> {
  return cached(`eventQuota:${season}`, config.ttl.static, async () => (await fetchQuotas(season)).byEvent, ttlFor);
}

async function fetchQuotas(season: number): Promise<{ byRegion: Map<string, RegionQuota>; byEvent: Map<string, RegionQuota> }> {
  const byRegion = new Map<string, RegionQuota>();
  const byEvent = new Map<string, RegionQuota>();

  let html: string;
  try {
    const res = await fetch(`https://ftc-events.firstinspires.org/${season}/FTCCMP1/advancement`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { byRegion, byEvent };
    html = await res.text();
  } catch {
    return { byRegion, byEvent };
  }

  /**
   * Один блок -- регион, но строк «Advancing N total teams» в нём может быть
   * несколько: там, где регион раздаёт места двумя настоящими отдельными
   * турнирами (Michigan -- NW и SE, у каждого свой код и своя квота), а не
   * двумя дивизионами одного. Раньше бралась только первая строка, из
   * расчёта, что вторая её же и повторяет -- для Мичигана это было неверно:
   * у NW и SE в отчёте FIRST две свои восьмёрки, а не одна общая, и регион
   * терял половину настоящей квоты.
   */
  for (const block of html.split('<div class="row">').slice(1)) {
    const code = block.match(/\/region\/([A-Za-z0-9]+)"/)?.[1];
    if (!code) continue;

    let total = 0;
    let houston = 0;
    // Строка «Advancing N … (M reserved) - <a href=".../CODE">» -- та же пара
    // чисел, но привязанная к коду турнира сразу под ней, а не к региону.
    for (const match of block.matchAll(
      /Advancing\s+(\d+)\s+total teams?[\s\S]*?\((\d+)\s+reserved for\s*<i>FIRST<\/i>\s*Championship\)-[\s\S]*?<a href="\/\d+\/([A-Za-z0-9]+)"/g,
    )) {
      const eventTotal = Number(match[1]);
      const eventHouston = Number(match[2]);
      total += eventTotal;
      houston += eventHouston;
      byEvent.set(match[3], { total: eventTotal, houston: eventHouston });
    }
    if (total <= 0) continue;
    byRegion.set(code, { total, houston });
  }

  return { byRegion, byEvent };
}

/** Регионы -> страны: штаты и провинции суммируются, остальные коды уже сами по себе страна. */
function groupByCountry(byRegion: Map<string, RegionQuota>): Map<string, RegionQuota> {
  const byCountry = new Map<string, RegionQuota>();
  for (const group of groupRegions([...byRegion.keys()])) {
    const country = COUNTRY_SENTINEL[group.code] ?? group.country;

    if (group.subdivisions.length === 0) {
      const quota = byRegion.get(group.code);
      if (quota) byCountry.set(country, quota);
      continue;
    }

    let total = 0;
    let houston = 0;
    for (const sub of group.subdivisions) {
      const quota = byRegion.get(sub.code);
      if (!quota) continue;
      total += quota.total;
      houston += quota.houston;
    }
    if (total > 0) byCountry.set(country, { total, houston });
  }
  return byCountry;
}

export async function getWorldsQuotas(season: number): Promise<Map<string, WorldsQuota>> {
  return cached(`worldsQuota:${season}`, config.ttl.static, async () => {
    const [current, previous] = await Promise.all([
      fetchQuotas(season).then(({ byRegion }) => groupByCountry(byRegion)),
      fetchQuotas(season - 1).then(({ byRegion }) => groupByCountry(byRegion)),
    ]);

    const result = new Map<string, WorldsQuota>();
    for (const [country, quota] of current) {
      const prevHouston = previous.get(country)?.houston;
      result.set(country, {
        ...quota,
        change: prevHouston === undefined ? null : quota.houston - prevHouston,
      });
    }
    return result;
  }, ttlFor);
}
