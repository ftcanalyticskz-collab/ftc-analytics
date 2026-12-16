import { NextResponse, type NextRequest } from 'next/server';
import { isKnownSeason } from '@/lib/seasons';
import { getFeed } from '@/lib/feed';

/** Лента `getFeed` как JSON -- то же, что показывает страница FTC Today, для скриптов. */
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ season: string }> },
): Promise<NextResponse> {
  const { season: seasonParam } = await params;
  const asked = Number.parseInt(seasonParam, 10);
  if (!isKnownSeason(asked)) {
    return NextResponse.json({ error: 'unknown season' }, { status: 400 });
  }

  return NextResponse.json(await getFeed(asked));
}
