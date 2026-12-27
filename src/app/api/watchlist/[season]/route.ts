import { getConceptTeamsAll, logoExt } from '@/lib/conceptData';
import { loadSeasonEvents } from '@/lib/eventList';
import { EVENTS_COOKIE, parseEvents } from '@/lib/eventWatch';
import { countryCode } from '@/lib/flags';
import { WATCHLIST_LIMIT, findWatchlist } from '@/lib/persistence';
import { hasPersistence } from '@/lib/db';
import { isKnownSeason } from '@/lib/seasons';
import { getRankings, getTeamAwards, getTeamEvents } from '@/lib/providers/ftcEvents';
import { getTeamPage } from '@/lib/team';
import { WATCHLIST_COOKIE, parseWatchlist } from '@/lib/watchlist';

export const dynamic = 'force-dynamic';

/** Избранное этого браузера с названиями: для страницы избранного. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const season = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(season)) return Response.json({ error: 'Unknown season.' }, { status: 400 });
  // Последний турнир, награда и следующий матч одной команды: страница догружает их по одной, чтобы открываться сразу.
  const one = new URL(req.url).searchParams.get('team');
  if (one !== null) {
    if (!/^[1-9]\d{0,4}$/.test(one)) return Response.json({ error: 'Invalid team number.' }, { status: 400 });
    // Три коротких запроса по сезону; полный загрузчик команды (вся карьера, до 14 с) нужен только ради матча идущего турнира.
    const n = Number(one), today = new Date().toISOString().slice(0, 10), of = (d?: string | null) => (d ?? '').slice(0, 10);
    const [evs, aws] = await Promise.all([getTeamEvents(season, n), getTeamAwards(season, n)]).catch(() => [null, null] as const);
    if (!evs || !aws) return Response.json({ error: 'FIRST is not answering.' }, { status: 502 });
    const line = [...evs].sort((a, b) => of(a.dateStart).localeCompare(of(b.dateStart))), last = line.filter((e) => of(e.dateStart) && of(e.dateStart) <= today).at(-1), live = !!last && of(last.dateEnd) >= today, after = line.find((e) => of(e.dateStart) > today);
    const ranks = last ? await getRankings(season, last.code).catch(() => []) : [], me = ranks.find((r) => r.teamNumber === n);
    const match = live ? (await getTeamPage(n, season).catch(() => null))?.standing?.upcoming[0] : undefined;
    const day = new Map(line.map((e) => [e.code, e])), aw = [...aws].sort((a, b) => of(day.get(b.eventCode ?? '')?.dateStart).localeCompare(of(day.get(a.eventCode ?? '')?.dateStart)))[0];
    return Response.json({
      ev: last ? { k: last.code, n: last.name, live, a: of(last.dateStart), city: last.city, c: countryCode(last.country)?.toLowerCase() ?? null, r: me?.rank ?? null, of: ranks.length, w: me?.wins ?? 0, l: me?.losses ?? 0, t: me?.ties ?? 0 } : null,
      aw: aw ? { m: aw.name.replace(/ sponsored by.*$/i, '').replace(/ - .*$/, '').replace(/ (2nd|3rd) Place$/, ''), p: /Alliance/.test(aw.name) ? 1 : aw.series, n: day.get(aw.eventCode ?? '')?.name ?? aw.eventCode } : null,
      next: match ? { no: match.match.label, side: match.alliance, w: match.partners, v: match.opponents } : null,
      then: after ? { k: after.code, n: after.name, a: of(after.dateStart), city: after.city, c: countryCode(after.country)?.toLowerCase() ?? null } : null,
    });
  }
  const cookie = (n: string) => req.headers.get('cookie')?.match(new RegExp(`${n}=([^;]+)`))?.[1];
  // Тот же порядок, что в /api/watchlist: база, если отвечает, иначе кука.
  const stored = hasPersistence() ? await findWatchlist(cookie('ftc_session')) : [];
  const numbers = stored?.length ? stored : parseWatchlist(cookie(WATCHLIST_COOKIE)), codes = parseEvents(cookie(EVENTS_COOKIE));
  if (!stored && !numbers.length) return Response.json({ error: 'The saved list is not answering.' }, { status: 503 });
  const [all, list] = await Promise.all([getConceptTeamsAll(season).catch(() => []), codes.length ? loadSeasonEvents(season).catch(() => []) : []]);
  const team = (n: number) => { const r = all.find((x) => x.n === n); return { n, m: r?.m ?? `Team ${n}`, g: logoExt(n), c: r?.c?.toLowerCase() ?? null, r: r?.r ?? null, np: r?.np ?? null, au: r?.au ?? null, te: r?.te ?? null, en: r?.en ?? null }; };
  return Response.json({
    of: all.length, max: WATCHLIST_LIMIT, teams: numbers.map(team), top: numbers.length ? [] : all.slice(0, 3).map((x) => team(x.n)),
    events: codes.flatMap((k) => { const e = list.find((x) => x.code === k); return e ? [{ k, n: e.name, a: e.start, city: e.city, v: e.activity, c: countryCode(e.country)?.toLowerCase() ?? null }] : []; }),
  });
}
