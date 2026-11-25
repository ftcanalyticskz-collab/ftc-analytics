import { NextResponse } from 'next/server';
import { getTeamEvolution, type TeamEvolution } from '@/lib/evolution';

/**
 * The shape every Team Evolution endpoint starts from.
 *
 * All four read the same history; they differ only in what they project out of
 * it, so the reading, the validation and the "not found" answer live here once.
 */
export async function withEvolution(
  params: Promise<{ team: string }>,
  project: (evolution: TeamEvolution) => unknown,
): Promise<NextResponse> {
  const { team } = await params;
  const teamNumber = Number.parseInt(team, 10);

  if (!Number.isInteger(teamNumber) || teamNumber < 1 || teamNumber > 99999) {
    return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
  }

  const evolution = await getTeamEvolution(teamNumber);
  if (!evolution) return NextResponse.json({ error: 'Team not found.' }, { status: 404 });

  return NextResponse.json(project(evolution));
}
