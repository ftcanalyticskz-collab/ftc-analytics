import { PAGE_HEADERS, renderClock, missing } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** Match Analysis: two matches side by side on one match clock. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return missing(year, 'Page not found');
  return new Response(conceptify(renderClock(year), 'clock'), { headers: PAGE_HEADERS });
}
