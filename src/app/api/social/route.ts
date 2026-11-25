import { NextResponse } from 'next/server';
import { getTeamSocial, socialTakenAt } from '@/lib/social';

/**
 * A team's social links, as this server sees them.
 *
 * The profile renders these server-side, so when a link is missing there is no
 * way to tell a team with no handle from a lookup that failed. This endpoint
 * answers that question directly, and is the same data the profile uses.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const team = Number.parseInt(new URL(request.url).searchParams.get('team') ?? '', 10);
  if (!Number.isInteger(team) || team < 1 || team > 99999) {
    return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
  }

  return NextResponse.json({ ...getTeamSocial(team), takenAt: socialTakenAt });
}
