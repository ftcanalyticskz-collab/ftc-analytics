import { NextResponse } from 'next/server';
import { config } from '@/lib/config';
import * as scout from '@/lib/providers/ftcScout';
import { getTeamRecords, getRegions } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { getRegionSummary } from '@/lib/regionSummary';
import { getEliteHistory } from '@/lib/eliteTeams';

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
  let overview: Awaited<ReturnType<typeof scout.getSeasonOverview>> = null;
  let threw: string | null = null;

  try {
    overview = await scout.getSeasonOverview(season);
  } catch (error) {
    threw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }
  const overviewMs = Date.now() - started;

  // The same host, asked the simplest possible question, so a failure above
  // can be told apart from the provider being unreachable at all.
  const pingStart = Date.now();
  const ping = await fetch(config.ftcScout.graphqlUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: '{ activeTeamsCount(season: 2026) }' }),
    cache: 'no-store',
  } as RequestInit)
    .then(async (response) => ({
      status: response.status,
      ms: Date.now() - pingStart,
      body: (await response.text()).slice(0, 200),
    }))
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

  return NextResponse.json({
    season,
    teamsPage,
    overview: {
      ms: overviewMs,
      ok: overview !== null,
      threw,
      activeTeams: overview?.activeTeams ?? null,
      matchesPlayed: overview?.matchesPlayed ?? null,
      events: overview?.events.length ?? null,
      hasWorldRecord: Boolean(overview?.worldRecord),
      topAuto: Boolean(overview?.topAuto),
      topTeleOp: Boolean(overview?.topTeleOp),
      topEndgame: Boolean(overview?.topEndgame),
    },
    ping,
  });
}
