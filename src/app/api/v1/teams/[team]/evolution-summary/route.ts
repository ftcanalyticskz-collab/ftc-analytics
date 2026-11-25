import { withEvolution } from '../_shared';

/**
 * The generated findings.
 *
 * Returned as keys and numbers rather than sentences: the caller phrases them,
 * which is what keeps them true in any language and for any team.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ team: string }> }) {
  return withEvolution(params, (evolution) => ({
    team: evolution.teamNumber,
    seasons_competed: evolution.seasons.filter((row) => row.competed).length,
    insights: evolution.insights,
  }));
}
