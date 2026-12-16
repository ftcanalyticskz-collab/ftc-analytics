import { NextResponse } from 'next/server';
import { getEventPage } from '@/lib/event';
import { isKnownSeason } from '@/lib/seasons';

/**
 * One event's full page data as JSON -- the same shape the event page
 * renders, for scripts and external consumers. Mirrors FTSee's own
 * `/api/events/:code` endpoint: one public, cacheable resource per event
 * instead of only a server-rendered page.
 */
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ season: string; code: string }> },
): Promise<NextResponse> {
  const { season: seasonParam, code } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!isKnownSeason(season)) {
    return NextResponse.json({ error: 'unknown season' }, { status: 400 });
  }

  const page = await getEventPage(season, code).catch(() => null);
  if (!page) return NextResponse.json({ error: 'event not found' }, { status: 404 });

  return NextResponse.json(page);
}
