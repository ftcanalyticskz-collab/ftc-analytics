import { NextResponse } from 'next/server';
import { isKnownSeason } from '@/lib/seasons';
import { simulate } from '@/lib/simulator';

/**
 * The alliance simulator's answer for four chosen teams.
 *
 * Kept as an endpoint rather than a server action because the page lets people
 * try pairing after pairing: each one is a read, and a read should not reload
 * the page around it.
 */
export const dynamic = 'force-dynamic';

function parseTeams(raw: string | null): number[] {
  return (raw ?? '')
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((team) => Number.isInteger(team) && team > 0 && team <= 99999)
    .slice(0, 2);
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const season = Number.parseInt(url.searchParams.get('season') ?? '', 10);
  const red = parseTeams(url.searchParams.get('red'));
  const blue = parseTeams(url.searchParams.get('blue'));

  if (!Number.isFinite(season) || !isKnownSeason(season)) {
    return NextResponse.json({ error: 'Unknown season.' }, { status: 400 });
  }
  if (red.length === 0 || blue.length === 0) {
    return NextResponse.json({ error: 'Pick a team on each alliance.' }, { status: 400 });
  }

  const result = await simulate(season, red, blue);
  if (!result) return NextResponse.json({ error: 'No season data for these teams.' }, { status: 404 });

  return NextResponse.json(result);
}
