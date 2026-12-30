import { PAGE_HEADERS, renderNewsItem, missing } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** One story. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string; id: string }> }) {
  const { season, id } = await params, year = Number.parseInt(season, 10);
  const html = isKnownSeason(year) ? await renderNewsItem(year, id) : null;
  if (!html) return missing(year, 'No such story');
  return new Response(conceptify(html, 'news'), { headers: PAGE_HEADERS });
}
