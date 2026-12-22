import { renderCountries } from '@/lib/conceptPage';
import { isKnownSeason } from '@/lib/seasons';

/** Страны сезона в дизайне главной: отдаётся своим HTML, без оболочки старого сайта. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; season: string }> }) {
  const { season } = await params;
  const year = Number.parseInt(season, 10);
  if (!isKnownSeason(year)) return new Response('Not found', { status: 404 });
  return new Response(await renderCountries(year), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
  });
}
