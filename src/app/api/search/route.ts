import { NextResponse } from 'next/server';
import { search } from '@/lib/search';
import { CURRENT_SEASON, isKnownSeason } from '@/lib/seasons';

export const dynamic = 'force-dynamic';

/** Backs the live search box in the top bar. */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const query = url.searchParams.get('q') ?? '';
  const seasonParam = Number.parseInt(url.searchParams.get('season') ?? '', 10);
  const season = isKnownSeason(seasonParam) ? seasonParam : CURRENT_SEASON;

  const results = await search(query, season);

  /**
   * Этот ответ нельзя отдавать из общего кэша.
   *
   * Ключ кэша у CDN может не учитывать `q`: однажды первый ответ получали все,
   * и по запросу «iqanat» приходило «celestial».
   *
   * Поэтому кэш выключен совсем. Это почти ничего не стоит -- сам `search()` держит
   * результат в памяти процесса на статический TTL, и повторный запрос всё
   * равно не ходит к провайдеру.
   */
  return NextResponse.json(results, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
