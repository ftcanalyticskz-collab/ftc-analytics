import { PAGE_HEADERS, renderEvent } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isEventCode } from '@/lib/eventWatch';
import { isKnownSeason } from '@/lib/seasons';

/** Концепт страницы турнира. Открывается по `/events/{код}?concept`: туда ведёт middleware. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string; code: string }> }) {
  const { season, code } = await params;
  const year = Number.parseInt(season, 10);
  const html = isKnownSeason(year) && isEventCode(code) ? await renderEvent(year, code.toUpperCase()) : null;
  if (!html) return new Response('No such event this season', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response(conceptify(html, 'event'), { headers: PAGE_HEADERS });
}
