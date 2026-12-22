import { getConceptTeamsAll } from '@/lib/conceptData';
import { isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Весь рейтинг сезона: главная грузит его один раз и дальше листает сама. */
export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  const year = Number.parseInt((await params).season, 10);
  if (!isKnownSeason(year)) return Response.json({ error: 'unknown season' }, { status: 404 });
  return Response.json(await getConceptTeamsAll(year), {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
  });
}
