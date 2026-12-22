import { PAGE_HEADERS, renderEvents } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';
import { isKnownSeason } from '@/lib/seasons';

/** Концепт страницы турниров. Открывается по `/events?concept`: туда ведёт middleware. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; season: string }> }) {
  const { season } = await params;
  const year = Number.parseInt(season, 10);
  if (!isKnownSeason(year)) return new Response('Not found', { status: 404 });
  return new Response(conceptify(await renderEvents(year), 'events'), { headers: PAGE_HEADERS });
}
