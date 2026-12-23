import { getConceptTeamsAll, logoExt } from '@/lib/conceptData';
import { loadSeasonEvents } from '@/lib/eventList';
import { EVENTS_COOKIE, parseEvents } from '@/lib/eventWatch';
import { countryCode } from '@/lib/flags';
import { getWatchlist } from '@/lib/persistence';
import { hasPersistence } from '@/lib/db';
import { isKnownSeason } from '@/lib/seasons';
import { WATCHLIST_COOKIE, parseWatchlist } from '@/lib/watchlist';

export const dynamic = 'force-dynamic';

/** Избранное этого браузера с названиями: для окна в шапке. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const season = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(season)) return Response.json({ error: 'Unknown season.' }, { status: 400 });
  const cookie = (n: string) => req.headers.get('cookie')?.match(new RegExp(`${n}=([^;]+)`))?.[1];
  // Тот же порядок, что в /api/watchlist: база, если отвечает, иначе кука.
  const stored = hasPersistence() ? await getWatchlist(cookie('ftc_session')) : [];
  const numbers = stored.length ? stored : parseWatchlist(cookie(WATCHLIST_COOKIE)), codes = parseEvents(cookie(EVENTS_COOKIE));
  const [all, list] = await Promise.all([numbers.length ? getConceptTeamsAll(season).catch(() => []) : [], codes.length ? loadSeasonEvents(season).catch(() => []) : []]);
  return Response.json({
    teams: numbers.map((n) => { const r = all.find((x) => x.n === n); return { n, m: r?.m ?? `Team ${n}`, g: logoExt(n), r: r?.r ?? null, np: r?.np ?? null }; }),
    events: codes.flatMap((k) => { const e = list.find((x) => x.code === k); return e ? [{ k, n: e.name, a: e.start, v: e.activity, c: countryCode(e.country)?.toLowerCase() ?? null }] : []; }),
  });
}
