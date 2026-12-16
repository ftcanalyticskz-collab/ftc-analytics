/**
 * Снимок мирового рейтинга и рекордов сезона -- в `data/world-rankings/`.
 *
 * То же, что считает `/api/world-rankings/[season]`, но запущенное прямо
 * здесь, в GitHub Actions, а не на Vercel: обход всех регионов сезона
 * занимает по десять-двадцать минут, и Vercel Hobby такую функцию просто
 * убьёт по таймауту. Здесь предела нет -- тот же код, что и в `src/lib`,
 * только без обёртки роута.
 *
 * Запуск: node scripts/snapshot-world-rankings.ts <season> [season...]
 */
import { writeFile } from 'node:fs/promises';
import { scanRegions, scanSeason, type ScanAllianceRow, type ScanTeamRow } from '../src/lib/seasonScan.ts';

const REGION_CONCURRENCY = 2;

async function pool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await run(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return results;
}

async function snapshotSeason(season: number): Promise<void> {
  console.log(`Season ${season}: scanning regions...`);
  const regions = (await scanRegions(season)).filter((region) => region !== 'All');

  const perRegion = await pool(regions, REGION_CONCURRENCY, async (region) => {
    const { teams, alliances } = await scanSeason(season, region);
    return { rows: teams.map((team) => ({ ...team, region })), alliances };
  });

  const rows: (ScanTeamRow & { region: string })[] = perRegion.flatMap((entry) => entry.rows);
  const alliances: ScanAllianceRow[] = perRegion.flatMap((entry) => entry.alliances);

  const snapshot = { season, generatedAt: new Date().toISOString(), rows, alliances };
  const path = `data/world-rankings/${season}.json`;
  await writeFile(path, JSON.stringify(snapshot));
  console.log(`Season ${season}: ${rows.length} rows, ${alliances.length} alliances -> ${path}`);
}

async function main() {
  const seasons = process.argv.slice(2).map((s) => Number.parseInt(s, 10));
  if (seasons.length === 0 || seasons.some((s) => !Number.isInteger(s))) {
    console.error('Usage: node scripts/snapshot-world-rankings.ts <season> [season...]');
    process.exit(1);
  }

  for (const season of seasons) await snapshotSeason(season);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
