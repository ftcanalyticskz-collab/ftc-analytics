import { cached } from './cache';
import { config } from './config';
import { scanSeason } from './seasonScan';
import { storedTeamRows } from './seasonStore';

/**
 * Где команда стоит внутри своего региона -- и внутри своего штата.
 *
 * Считается по нашему же сезонному хранилищу: у каждой команды берётся её
 * лучший npOpr за сезон, регион сортируется по нему, и место команды -- это её
 * позиция в этом списке. Та же величина, по которой строится рейтинг команд,
 * так что цифры на странице команды и в рейтинге не разойдутся.
 */

/**
 * По какой величине строить место.
 *
 * Раньше была зашита одна -- npOpr. Но «лучший автоном страны» и «лучший матч
 * страны» -- это тот же расчёт по другой колонке, и ради них незачем заводить
 * вторую функцию.
 */
export type RankMetric = 'npOpr' | 'autoOpr' | 'teleOpr' | 'npMax';

export interface RegionStanding {
  /** Место внутри региона, или null, если команда там ещё не выступала. */
  rank: number | null;
  /** Сколько команд региона вообще отранжировано. */
  total: number | null;
}

export async function getRegionStanding(
  season: number,
  region: string,
  teamNumber: number,
  withinState?: string | null,
  metric: RankMetric = 'npOpr',
): Promise<RegionStanding> {
  if (!region) return { rank: null, total: null };

  return cached(
    `regionRank:${season}:${region}:${teamNumber}:${withinState ?? ''}:${metric}`,
    config.ttl.static,
    async () => {
    /**
     * «UnitedStates» -- наша собственная группа, а не код региона FTC.
     *
     * США разбиты на полсотни региональных кодов (USTXCE, USFL, USCALA), и
     * строки лежат под ними; региона с таким именем в хранилище нет и не
     * будет. Из-за этого у каждой команды из США место по стране и по штату
     * выходило пустым. Берём сезон целиком и отбираем по стране -- штат
     * отбирается дальше, общим кодом.
     */
    const rows =
      region === 'UnitedStates'
        ? ((await storedTeamRows(season, 'All')) ?? []).filter((row) => row.country === 'USA')
        : ((await storedTeamRows(season, region)) ??
          (await scanSeason(season, region).catch(() => null))?.teams);
    if (!rows || rows.length === 0) return { rank: null, total: null };

    // Команда играет несколько турниров -- в рейтинге стоит по лучшему из них.
    const best = new Map<number, { value: number; state: string }>();
    for (const row of rows) {
      const value = row[metric];
      if (typeof value !== 'number') continue;
      const prev = best.get(row.teamNumber);
      if (!prev || value > prev.value) {
        best.set(row.teamNumber, { value, state: (row.state ?? '').toUpperCase() });
      }
    }

    const wanted = withinState
      ? [...best].filter(([, entry]) => entry.state === withinState.toUpperCase())
      : [...best];

    wanted.sort((a, b) => b[1].value - a[1].value);
    const index = wanted.findIndex(([number]) => number === teamNumber);

      return {
        rank: index === -1 ? null : index + 1,
        total: wanted.length || null,
      };
    },
  );
}
