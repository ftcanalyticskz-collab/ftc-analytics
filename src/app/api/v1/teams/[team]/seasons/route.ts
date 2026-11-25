import { withEvolution } from '../_shared';

/** Which seasons this team actually competed in, newest first. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ team: string }> }) {
  return withEvolution(params, (evolution) => ({
    team: evolution.teamNumber,
    name: evolution.name,
    seasons: evolution.seasons
      .filter((row) => row.competed)
      .map((row) => row.season)
      .sort((a, b) => b - a),
  }));
}
