import { NextResponse } from 'next/server';
import { isKnownSeason } from '@/lib/seasons';
import { getSeasonRecap } from '@/lib/seasonRecap';

/** One season as a report: standing, events, partners and progression. */
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ team: string; season: string }> },
): Promise<NextResponse> {
  const { team, season } = await params;
  const teamNumber = Number.parseInt(team, 10);
  const year = Number.parseInt(season, 10);

  if (!Number.isInteger(teamNumber) || teamNumber < 1 || teamNumber > 99999) {
    return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
  }
  if (!Number.isFinite(year) || !isKnownSeason(year)) {
    return NextResponse.json({ error: 'Unknown season.' }, { status: 400 });
  }

  const recap = await getSeasonRecap(teamNumber, year);
  if (!recap) return NextResponse.json({ error: 'Team not found.' }, { status: 404 });

  return NextResponse.json(recap);
}
