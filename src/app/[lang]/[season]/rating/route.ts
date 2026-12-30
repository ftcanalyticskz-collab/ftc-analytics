import { PAGE_HEADERS, newsStrip, renderConcept, missing } from '@/lib/conceptPage';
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
  if (!isKnownSeason(year)) return missing(year, 'Page not found');
  const [page, strip] = await Promise.all([renderConcept(year), newsStrip(year)]);
  const html = conceptify(page.replace('<section class="wrap sec" id="board">', (x) => strip + x), 'rating');
  return new Response(html, {
    headers: PAGE_HEADERS,
  });
}
