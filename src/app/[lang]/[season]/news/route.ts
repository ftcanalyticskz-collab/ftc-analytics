import { PAGE_HEADERS, renderNews, missing } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** News of the season. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return missing(year, 'Page not found');
  return new Response(conceptify(await renderNews(year), 'news'), { headers: PAGE_HEADERS });
}
