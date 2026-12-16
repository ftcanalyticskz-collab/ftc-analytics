import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ScanAllianceRow, ScanTeamRow } from './seasonScan';
import { COUNTRY_SENTINEL } from './regions';

/**
 * Снимок мирового рейтинга, собранный заранее `/api/world-rankings/[season]`
 * и сохранённый в `data/`.
 *
 * Резерв на то время, пока база (Neon) недоступна: без него мировой рейтинг
 * (`region === 'All'`) посчитать не из чего -- живой проход по всем регионам
 * за один запрос страницы не укладывается (см. `seasonStore.ts`). Снимок
 * статичен и устаревает, но это куда лучше пустой страницы.
 *
 * Читается через `fs`, а не статичным `import`: файлы по несколько десятков
 * мегабайт, и TypeScript, выводя литеральный тип всего JSON при обычном
 * импорте, не укладывается в память (`tsc --noEmit` падал с OOM). Путь в
 * сборку попадает через `outputFileTracingIncludes` в `next.config.mjs`, как
 * и `/api/avatar/[team]` с логотипами.
 */
export interface WorldRankingsSnapshot {
  season: number;
  generatedAt: string;
  rows: (ScanTeamRow & { region: string })[];
  alliances: ScanAllianceRow[];
}

const cache = new Map<number, WorldRankingsSnapshot | null>();

function load(season: number): WorldRankingsSnapshot | null {
  if (cache.has(season)) return cache.get(season) ?? null;

  let snapshot: WorldRankingsSnapshot | null = null;
  try {
    const path = join(process.cwd(), 'data', 'world-rankings', `${season}.json`);
    snapshot = JSON.parse(readFileSync(path, 'utf8')) as WorldRankingsSnapshot;
  } catch {
    snapshot = null;
  }

  cache.set(season, snapshot);
  return snapshot;
}

export function snapshotRows(season: number, region: string): (ScanTeamRow & { region: string })[] | null {
  const snapshot = load(season);
  if (!snapshot) return null;
  if (!region || region === 'All') return snapshot.rows;
  const country = COUNTRY_SENTINEL[region];
  return snapshot.rows.filter((row) => (country ? row.country === country : row.region === region));
}

export function snapshotAlliances(season: number): ScanAllianceRow[] | null {
  return load(season)?.alliances ?? null;
}
