import { getEventMatches, getEventVideos, getTeamVideos, getTopVideos, getVideoSide } from '@/lib/matchVideo';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Matches that can be watched: one match (`event`, `key`), an event's (`event`), one side by its address (`id`), a team's (`team`), or the season's best. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  const q = new URL(req.url).searchParams, event = q.get('event'), key = q.get('key'), team = q.get('team'), id = q.get('id');
  const bad = () => Response.json({ error: 'bad request' }, { status: 400 });
  if (!isKnownSeason(year)) return bad();
  try {
    let body: unknown;
    if (event != null) {
      if (!/^[A-Z0-9]{2,20}$/.test(event) || (key != null && !/^(qualification|playoff):\d{1,4}:\d{1,4}$/.test(key))) return bad();
      body = key == null ? { rows: await getEventMatches(year, event) } : (await getEventVideos(year, event))[key] ?? null;
    } else if (id != null) body = await getVideoSide(year, id);
    else if (team != null) {
      if (!/^\d{1,5}$/.test(team)) return bad();
      body = { rows: await getTeamVideos(year, Number(team)) };
    } else body = { rows: await getTopVideos(year) };
    return Response.json(body, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } });
  } catch (error) {
    console.warn('[video]', error instanceof Error ? error.message : error);
    return Response.json({ error: 'unavailable' }, { status: 503 });
  }
}
