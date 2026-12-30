import { PAGE_HEADERS, renderFavourites, missing } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** Избранное отдельной страницей. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  const { season } = await params;
  const year = Number.parseInt(season, 10);
  if (!isKnownSeason(year)) return missing(year, 'Page not found');
  return new Response(conceptify(renderFavourites(year), 'favourites'), { headers: PAGE_HEADERS });
}
