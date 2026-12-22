import { getEventDetail } from '@/lib/conceptData';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Протокол одного матча из API FIRST: RP, бонусы, очки по фазам, фолы обоих альянсов. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  const q = new URL(req.url).searchParams;
  const event = q.get('event') ?? '', key = q.get('key') ?? '';
  // Код турнира и ключ матча приходят от браузера: только ожидаемый вид.
  if (!isKnownSeason(year) || !/^[A-Z0-9]{2,20}$/.test(event) || !/^(qualification|playoff):\d{1,4}:\d{1,4}$/.test(key)) {
    return Response.json({ error: 'bad request' }, { status: 400 });
  }
  const d = await getEventDetail(year, event).catch(() => null);
  const m = d?.matches[key];
  if (!m) return Response.json({ error: 'not found' }, { status: 404 });
  return Response.json(m, { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' } });
}
