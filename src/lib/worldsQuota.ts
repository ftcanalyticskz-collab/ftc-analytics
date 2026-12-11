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
  return cached(`regionQuota:${season}`, config.ttl.static, () => fetchRegionQuotas(season));
}

async function fetchRegionQuotas(season: number): Promise<Map<string, RegionQuota>> {
  const byRegion = new Map<string, RegionQuota>();

  let html: string;
  try {
    const res = await fetch(`https://ftc-events.firstinspires.org/${season}/FTCCMP1/advancement`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!res.ok) return byRegion;
    html = await res.text();
  } catch {
    return byRegion;
  }

  // Один блок на регион: код в ссылке на сам регион, следом -- первая
  // строка «Advancing N total teams» этого блока. Берётся только первая:
  // у региона с двумя дивизионами (Michigan - FiM) обе строки повторяют ту
  // же общую квоту, а не складывают её.
  for (const block of html.split('<div class="row">').slice(1)) {
    const code = block.match(/\/region\/([A-Za-z0-9]+)"/)?.[1];
    if (!code) continue;

    const total = Number(block.match(/Advancing\s+(\d+)\s+total team/)?.[1]);
    if (!Number.isInteger(total)) continue;

    const houston = Number(block.match(/\((\d+)\s+reserved for\s*<i>FIRST<\/i>\s*Championship\)/)?.[1] ?? 0);
    byRegion.set(code, { total, houston });
  }

  return byRegion;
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
      fetchRegionQuotas(season).then(groupByCountry),
      fetchRegionQuotas(season - 1).then(groupByCountry),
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
  });
}
