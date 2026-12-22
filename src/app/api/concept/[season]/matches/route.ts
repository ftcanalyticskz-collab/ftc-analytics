import { getConceptMatches } from '@/lib/conceptData';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Лучшие альянсы сезона постранично: их десятки тысяч, целиком не отдать. */
export async function GET(req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return Response.json({ error: 'unknown season' }, { status: 404 });
  const page = Math.min(10_000, Math.max(1, Number.parseInt(new URL(req.url).searchParams.get('page') ?? '1', 10) || 1));
  return Response.json(await getConceptMatches(year, page), {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
  });
}
