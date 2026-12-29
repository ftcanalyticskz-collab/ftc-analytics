import { getConceptMatches, getNewRecords, getRegionMatches, isMatchSort } from '@/lib/conceptData';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Лучшие альянсы сезона постранично: их десятки тысяч, целиком не отдать. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return Response.json({ error: 'unknown season' }, { status: 404 });
  const page = Math.min(10_000, Math.max(1, Number.parseInt(new URL(req.url).searchParams.get('page') ?? '1', 10) || 1));
  // Страна из фильтра: буквы, пробелы, точки и дефисы, не длиннее 60 -- в запрос идёт параметром.
  const raw = (new URL(req.url).searchParams.get('country') ?? '').trim();
  const country = /^[\p{L} .'-]{1,60}$/u.test(raw) ? raw : '';
  const by = new URL(req.url).searchParams.get('by') ?? 'np';
  // by=top: the hundred best of the season by the column in `sort`; by=region: the best of every region by it; by=new: when regions beat their own best.
  const sort = new URL(req.url).searchParams.get('sort') ?? 'np';
  const body = by === 'new' ? { rows: await getNewRecords(year) } : by === 'region' ? { rows: await getRegionMatches(year, isMatchSort(sort) ? sort : 'np') } : by === 'top' ? await getConceptMatches(year, 1, country, isMatchSort(sort) ? sort : 'np', 100) : await getConceptMatches(year, page, country, by === 'total' ? 'tot' : isMatchSort(by) ? by : 'np');
  return Response.json(body, {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
  });
}
