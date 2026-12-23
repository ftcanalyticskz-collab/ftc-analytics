import { loadSeasonEvents } from '@/lib/eventList';
import { getEventTeamCounts } from '@/lib/eventTeamCounts';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Сколько команд заявлено на турниры одной страницы списка: `?codes=A,B`, не больше двадцати. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const season = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(season)) return Response.json({ error: 'Unknown season.' }, { status: 400 });
  // Только коды из списка сезона: чужими строками запросы к FIRST не множатся.
  const real = new Set((await loadSeasonEvents(season).catch(() => [])).map((e) => e.code));
  const codes = (new URL(req.url).searchParams.get('codes') ?? '').split(',').filter((c) => real.has(c)).slice(0, 20);
  return Response.json(await getEventTeamCounts(season, codes));
}
