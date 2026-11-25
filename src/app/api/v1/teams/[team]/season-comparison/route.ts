import { withEvolution } from '../_shared';

/** Every season's statistics, including the phases behind the OPR. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ team: string }> }) {
  return withEvolution(params, (evolution) => ({
    team: evolution.teamNumber,
    name: evolution.name,
    country: evolution.country,
    state: evolution.state,
    seasons: evolution.seasons,
  }));
}
