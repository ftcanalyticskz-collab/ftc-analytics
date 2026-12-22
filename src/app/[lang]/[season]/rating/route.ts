import { PAGE_HEADERS, renderConcept } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/**
 * Рейтинг -- это главная страница сайта в дизайне концепта: топ команд, топ
 * матчей и рекорды сезона на одной странице. Отдаётся целиком своим HTML,
 * без оболочки старого сайта.
 */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; season: string }> }) {
  const { season } = await params;
  const year = Number.parseInt(season, 10);
  if (!isKnownSeason(year)) return new Response('Not found', { status: 404 });
  const page = await renderConcept(year);
  const html = new URL(_req.url).searchParams.has('concept') ? conceptify(page, 'rating') : page;
  return new Response(html, {
    headers: PAGE_HEADERS,
  });
}
