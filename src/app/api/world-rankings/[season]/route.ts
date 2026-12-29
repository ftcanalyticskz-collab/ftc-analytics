import { NextResponse, type NextRequest } from 'next/server';
import { isKnownSeason } from '@/lib/seasons';
import { scanRegions, scanSeason, type ScanAllianceRow, type ScanTeamRow } from '@/lib/seasonScan';

/**
 * Снимок мирового рейтинга -- JSON, одним проходом по всем регионам сезона
 * напрямую из FIRST API, без базы.
 *
 * `storedTeamRows` не может так работать на каждый обычный запрос: регионов
 * за сотню, и проход по всем -- это минуты, а не доля секунды бюджета
 * страницы. Здесь же время не поджимает: это разовый снимок для `data/`,
 * собираемый вручную или по расписанию, а не часть ответа пользователю.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 800;

export interface WorldRankingsSnapshot {
  season: number;
  generatedAt: string;
  rows: (ScanTeamRow & { region: string })[];
  alliances: ScanAllianceRow[];
}

/**
 * Сколько регионов сканировать одновременно.
 *
 * Каждый регион сам шлёт пачками запросы на турнир (`CONCURRENCY` в
 * `seasonScan.ts`); выше 2 здесь FIRST отвечает таймаутами подключения на
 * часть запросов, и в снимке остаются дыры вместо команд.
 */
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ season: string }> },
): Promise<NextResponse> {
  // One call reads the whole season from FIRST for minutes: on the live site only with the secret of the data jobs.
  const secret = process.env.CRON_SECRET;
  if (process.env.NODE_ENV === 'production' && (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { season: seasonParam } = await params;
  const asked = Number.parseInt(seasonParam, 10);
  if (!isKnownSeason(asked)) {
    return NextResponse.json({ error: 'unknown season' }, { status: 400 });
  }

  const regions = (await scanRegions(asked)).filter((region) => region !== 'All');
  const perRegion = await pool(regions, REGION_CONCURRENCY, async (region) => {
    const { teams, alliances } = await scanSeason(asked, region);
    return { rows: teams.map((team) => ({ ...team, region })), alliances };
  });

  const snapshot: WorldRankingsSnapshot = {
    season: asked,
    generatedAt: new Date().toISOString(),
    rows: perRegion.flatMap((entry) => entry.rows),
    alliances: perRegion.flatMap((entry) => entry.alliances),
  };
  return NextResponse.json(snapshot);
}
