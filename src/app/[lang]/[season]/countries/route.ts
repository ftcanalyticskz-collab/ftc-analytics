import { PAGE_HEADERS, renderCountries } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** Страны сезона в дизайне главной: отдаётся своим HTML, без оболочки старого сайта. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; season: string }> }) {
  const { season } = await params;
  const year = Number.parseInt(season, 10);
  if (!isKnownSeason(year)) return new Response('Not found', { status: 404 });
  const page = await renderCountries(year);
  return new Response(new URL(_req.url).searchParams.has('concept') ? conceptify(page, 'countries') : page, {
    headers: PAGE_HEADERS,
  });
}
