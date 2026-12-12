import { NextResponse } from 'next/server';
import { config } from '@/lib/config';
import * as events from '@/lib/providers/ftcEvents';
import { getTeamRecords, getRegions } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { getRegionSummary } from '@/lib/regionSummary';
import { getEliteHistory } from '@/lib/eliteTeams';
import { databaseLive, hasPersistence } from '@/lib/db';
import { scoutMismatches } from '@/lib/scoutCheck';

/**
 * Why a page is showing degraded data.
 *
 * The site degrades honestly -- "season figures could not be loaded" -- but
 * never says why, and this deployment cannot read its own runtime logs: the
 * logs API answers 403 on this plan and the CLI returns nothing. Without this
 * the only way to investigate was to guess and redeploy.
 *
 * Read-only, carries no credentials, and reports the shape of the provider's
 * answer rather than its contents. It asks for public competition data, so
 * there is nothing here that is not already on the pages.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const season = Number(new URL(request.url).searchParams.get('season') ?? '') || 2026;

  const started = Date.now();
  let overview: Awaited<ReturnType<typeof events.getSeasonEvents>> = [];
  let threw: string | null = null;

  try {
    overview = await events.getSeasonEvents(season);
  } catch (error) {
    threw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }
  const overviewMs = Date.now() - started;

  // Тот же хост, самый простой вопрос: так видно разницу между «запрос выше
  // не получился» и «официальный API вообще недоступен».
  const pingStart = Date.now();
  const ping = await events
    .getEvent(season, 'PING')
    .then(() => ({ status: 200, ms: Date.now() - pingStart, body: 'ok' }))
    .catch((error: unknown) => ({
      status: 0,
      ms: Date.now() - pingStart,
      body: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    }));

  /**
   * The Team Rating page, piece by piece.
   *
   * It is the slowest page on the site and it assembles five things; timing
   * them together says which one is responsible instead of leaving it to
   * guesswork from the outside.
   */
  const time = async <T>(name: string, run: () => Promise<T>) => {
    const at = Date.now();
    try {
      await run();
      return [name, Date.now() - at] as const;
    } catch (error) {
      return [name, Date.now() - at, error instanceof Error ? error.message : String(error)] as const;
    }
  };

  const teamsPage = Object.fromEntries(
    (
      await Promise.all([
        time('teamRecords', () => getTeamRecords({ season, page: 1, sort: 'npOpr', desc: true, region: 'All' })),
        time('regions', () => getRegions()),
        time('regionCounts', () => getRegionCounts(season)),
        time('regionSummary', () => getRegionSummary(season, 'All')),
        time('eliteHistory', () => getEliteHistory(season)),
      ])
    ).map(([name, ms, err]) => [name, err ? `${ms}ms ERROR ${err}` : `${ms}ms`]),
  );

  /**
   * Хранилище: настроено -- не то же самое, что отвечает.
   *
   * Когда Postgres лежал, страницы собирались минутами и молчали: клиент был,
   * сокет мёртв, и каждый запрос ждал своего срока. Здесь эти два состояния
   * разведены, чтобы «сайт тормозит» не приходилось проверять догадками.
   */
  const dbStart = Date.now();
  const live = await databaseLive();

  /**
   * Сверка с FTC Scout -- по флагу, не на каждый вызов: `diag` и так самая
   * медленная страница сайта, а эта проверка -- ещё один HTTP-круг наружу.
   */
  const scout = request.url.includes('scout=1')
    ? await scoutMismatches(season).catch((error: unknown) => ({
        error: error instanceof Error ? error.message : String(error),
      }))
    : null;

  return NextResponse.json({
    season,
    database: {
      configured: hasPersistence(),
      live,
      ms: Date.now() - dbStart,
      note: live
        ? 'хранилище отвечает'
        : hasPersistence()
          ? 'сервер базы не отвечает -- страницы собираются из провайдера, без сохранённого'
          : 'хранилище не настроено (нет DATABASE_URL или не выполнен prisma generate)',
    },
    teamsPage,
    overview: {
      ms: overviewMs,
      ok: overview.length > 0,
      threw,
      events: overview.length,
      credentials: events.available(),
    },
    ping,
    scout,
  });
}
