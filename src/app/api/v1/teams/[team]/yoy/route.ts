import { withEvolution } from '../_shared';

/** Year over year: one row per season, in the order they happened. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ team: string }> }) {
  return withEvolution(params, (evolution) => ({
    team: evolution.teamNumber,
    name: evolution.name,
    seasons: evolution.seasons.map((row) => ({
      season: row.season,
      competed: row.competed,
      world_rank: row.worldRank,
      world_total: row.worldTotal,
      country_rank: row.countryRank,
      country_total: row.countryTotal,
      region_rank: row.regionRank,
      region_total: row.regionTotal,
      percentile: row.percentile,
      best_opr: row.opr,
      win_rate: row.winRate,
      events: row.events,
      awards: row.awards.length,
      record: `${row.wins}-${row.losses}-${row.ties}`,
    })),
  }));
}
