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
   * На Netlify рантайм Next сам выставляет
   * `Netlify-Vary: query=__nextDataReq|_rsc` -- то есть ключ кэша считается
   * только по этим двум параметрам, а все остальные, включая `q`, в него не
   * входят. С `s-maxage=60` это означало, что первый же запрос оседал в
   * Durable Cache и дальше любой поиск, чем бы его ни набрали, получал этот
   * первый ответ: на живом сайте по запросу «iqanat» приходило «celestial».
   *
   * Вариант «починить ключ» здесь не наш: заголовок ставит рантайм. Поэтому
   * кэш выключен совсем. Это почти ничего не стоит -- сам `search()` держит
   * результат в памяти процесса на статический TTL, и повторный запрос всё
   * равно не ходит к провайдеру.
   */
  return NextResponse.json(results, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
