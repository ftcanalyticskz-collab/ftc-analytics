import { getConceptTeamsAll, logoExt } from '@/lib/conceptData';
import { loadSeasonEvents } from '@/lib/eventList';
import { getAwards } from '@/lib/providers/ftcEvents';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Победивший альянс прошедших турниров одной страницы списка: `?codes=A,B`, не больше двадцати. Источник -- награды FIRST. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const season = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(season)) return Response.json({ error: 'Unknown season.' }, { status: 400 });
  // Только прошедшие турниры из списка сезона: чужими строками запросы к FIRST не множатся.
  const real = new Set((await loadSeasonEvents(season).catch(() => [])).filter((e) => e.activity === 'completed').map((e) => e.code));
  const codes = [...new Set((new URL(req.url).searchParams.get('codes') ?? '').split(','))].filter((c) => real.has(c)).slice(0, 20);
  const [teams, ...lists] = await Promise.all([getConceptTeamsAll(season).catch(() => []), ...codes.map((c) => getAwards(season, c).catch(() => null))]);
  const name = new Map(teams.map((t) => [t.n, t.m]));
  return Response.json(Object.fromEntries(codes.flatMap((c, i) => {
    const won = lists[i]; if (!won) return [];
    const n = won.filter((a) => /^Winning Alliance/.test(a.name) && a.teamNumber).sort((a, b) => a.series - b.series).map((a) => a.teamNumber!);
    return [[c, [...new Set(n)].map((t) => ({ n: t, m: name.get(t) ?? `Team ${t}`, g: logoExt(t) }))]];
  })));
}
