import { withEvolution } from '../_shared';

/** The four series the profile charts draw, already paired with their season. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ team: string }> }) {
  return withEvolution(params, (evolution) => {
    const played = evolution.seasons.filter((row) => row.competed);

    return {
      team: evolution.teamNumber,
      rank_history: played.map((row) => ({ season: row.season, rank: row.worldRank, percentile: row.percentile })),
      opr_history: played.map((row) => ({ season: row.season, opr: row.opr })),
      awards_history: played.map((row) => ({ season: row.season, awards: row.awards.length })),
      win_rate_history: played.map((row) => ({ season: row.season, win_rate: row.winRate })),
    };
  });
}
