import { NextResponse, type NextRequest } from 'next/server';
import { currentSeason } from '@/lib/config';
import { isKnownSeason, SEASONS } from '@/lib/seasons';
import { refreshEpa, refreshSeason, scanProgress } from '@/lib/seasonStore';
import { seasonTeams } from '@/lib/teamRegistry';
import { getConceptData, getConceptMatches, getNewRecords, getRegionMatches } from '@/lib/conceptData';

/**
 * Фоновый проход по сезону.
 *
 * Считает турниры по официальным данным FIRST и складывает в базу: рейтинг
 * команд и рекорды по всему миру. За один вызов -- столько, сколько успеет;
 * остальное остаётся в очереди до следующего. Закончившийся турнир больше не
 * перечитывается, поэтому после первого заполнения работы остаётся немного.
 *
 * Вызывает его расписание, но руками вызывать безопасно: каждый турнир
 * переписывается целиком и одной транзакцией.
 */

export const dynamic = 'force-dynamic';

/**
 * Под предел функции на хостинге. Проход всё равно прерываемый, так что
 * упереться в предел -- не потеря, а просто «продолжим в следующий раз».
 */
export const maxDuration = 60;
/** The refresh reads FIRST itself, the event list included, never Next's stored answers. */
export const fetchCache = 'force-no-store';

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET ?? '';
  // Секрет не задан: на машине разработчика маршрут открыт, на живом сайте закрыт.
  if (!secret) return process.env.NODE_ENV !== 'production';

  const header = request.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  return bearer === secret || request.nextUrl.searchParams.get('key') === secret;
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const started = Date.now();
  const askedParam = request.nextUrl.searchParams.get('season') ?? '';
  const asked = Number.parseInt(askedParam, 10);
  const season = isKnownSeason(asked) ? asked : currentSeason();
  const limit = Number.parseInt(request.nextUrl.searchParams.get('limit') ?? '', 10);

  try {
    /**
     * `live=1` -- проход только по идущим сегодня турнирам.
     *
     * Их единицы, проход занимает секунды, и его можно звать часто, не трогая
     * остальной сезон. Это и есть liveSync: отдельного кода он не требует,
     * только другой выборки турниров.
     */
    const live = request.nextUrl.searchParams.get('live') === '1';

    /**
     * `epa=1` -- только пересчёт сезонного рейтинга, без обращений к FIRST.
     *
     * Обычно его делает сам проход после новой пачки матчей. Отдельный вызов
     * нужен, когда база уже полная: гонять весь сезон заново ради одного
     * числа не из чего.
     */
    if (request.nextUrl.searchParams.get('epa') === '1') {
      return NextResponse.json({ season, epaTeams: await refreshEpa(season) });
    }

    const result = await refreshSeason(season, {
      live,
      only: request.nextUrl.searchParams.get('event') || undefined,
      // Запас до предела функции: начатую пачку проход всегда дописывает.
      budgetMs: 45_000,
      ...(Number.isFinite(limit) && limit > 0 ? { limit } : {}),
    });

    // Rebuild the tables everyone opens first, so the next visitor already sees the new matches.
    if (result.scanned > 0) await Promise.all([getConceptData(season), getRegionMatches(season), getNewRecords(season), getConceptMatches(season, 1, '', 'np', 100)]).catch(() => {});

    /**
     * Реестр команд сезона живёт часами, а единственный планировщик зовёт
     * этот маршрут раз в сутки -- без разогрева здесь первый за день поиск
     * или страница страны сами платили за пересборку пятнадцати тысяч
     * команд. Ждём его здесь, а не после ответа: на serverless код после
     * `return` не гарантированно доживает до конца.
     */
    if (!live) await seasonTeams(season).catch(() => {});

    /**
     * Расписание зовёт этот маршрут без `season` -- то есть всегда только
     * текущий сезон, а прошлые так и остаются пустыми, пока кто-то не
     * вспомнит дёрнуть их руками (ровно так Team Rating и стоял пустым для
     * всех сезонов, кроме текущего). Раз в сутки, тем же вызовом, дочитываем
     * и их — на уже заполненном сезоне `refreshSeason` почти не стоит
     * времени, так что это только страхует переход между сезонами.
     */
    const otherSeasons: Record<number, Awaited<ReturnType<typeof refreshSeason>>> = {};
    if (!live && !askedParam) {
      for (const info of SEASONS) {
        if (info.season === season) continue;
        if (Date.now() - started > 45_000) break;
        otherSeasons[info.season] = await refreshSeason(info.season, {
          budgetMs: Math.max(0, 50_000 - (Date.now() - started)),
        });
      }
    }

    return NextResponse.json({ ...result, progress: await scanProgress(season), otherSeasons });
  } catch (error) {
    // Причина -- в ответе: маршрут закрыт секретом, а без неё из журнала
    // хостинга не понять, молчит ли FIRST или недоступна база.
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[scan] failed:', message);
    return NextResponse.json({ error: 'scan failed', message }, { status: 502 });
  }
}
