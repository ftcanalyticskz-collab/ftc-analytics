import { getRegions } from '@/lib/leaderboard';
import { ALL_REGIONS, getTickets, isTicketStage } from '@/lib/tickets';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/**
 * Концепт главной: кто уже прошёл в Хьюстон / на национальный.
 * Те же билеты, что на странице Countries -> Tickets, -- getTickets, без своей формулы.
 */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return Response.json({ error: 'unknown season' }, { status: 404 });
  const q = new URL(req.url).searchParams;
  const stage = q.get('stage') ?? 'worlds';
  if (!isTicketStage(stage)) return Response.json({ error: 'unknown stage' }, { status: 400 });
  const regions = await getRegions();
  // Регион -- официальный код FIRST из списка, иначе весь мир.
  const raw = q.get('region') ?? ALL_REGIONS;
  const region = regions.includes(raw) ? raw : ALL_REGIONS;
  const t = await getTickets(year, region, stage);
  return Response.json({
    stage, region, regions, slots: t.slots, secured: t.secured, houston: t.houston,
    rows: t.rows.map((r) => ({
      s: r.slot, n: r.teamNumber, m: r.teamName, st: r.state, c: r.country, ec: r.eventCode, ev: r.eventName,
      ty: r.eventType, a: r.activity, d: r.date, p: r.points, o: r.opr, aw: r.award, as: r.assumed,
    })),
  }, { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } });
}
