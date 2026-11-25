import { NextResponse, type NextRequest } from 'next/server';
import { currentSeason } from '@/lib/config';
import { isKnownSeason } from '@/lib/seasons';
import { refreshPulse } from '@/lib/pulseSync';

/**
 * Фоновое обновление данных.
 *
 * Этот маршрут -- вся «автоматика» платформы, и он делает ровно одно: снимает
 * слепок сезона, сравнивает с прошлым и записывает. Результаты матчей он не
 * копирует: их сайт читает у провайдера на каждый запрос, и своя копия
 * породила бы вопрос, что показывать при расхождении с официальным источником.
 *
 * Вызывает его расписание Netlify (`netlify/functions/pulse.mjs`). Руками его
 * тоже можно вызвать -- это безопасно, слепок перезаписывается целиком, -- но
 * каждый вызов стоит провайдеру около ста тридцати запросов в одном пакете,
 * поэтому при заданном `CRON_SECRET` он закрыт.
 */

/** Ответ собирается на каждый вызов: кэшировать обновление данных бессмысленно. */
export const dynamic = 'force-dynamic';

/**
 * Пятьдесят секунд -- под предел функции Netlify.
 *
 * Полный проход -- сводка сезона, рейтинг и сто двадцать восемь счётчиков по
 * регионам, -- на холодном экземпляре занимает около двадцати секунд. Предел
 * выставлен с запасом, но не до бесконечности: задача, висящая минуту,
 * означает, что провайдер не отвечает, и тогда правильный исход -- отказ, а не
 * ожидание.
 */
export const maxDuration = 50;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET ?? '';
  // Секрет не задан -- маршрут открыт: так он работает на машине разработчика
  // без настройки. На живом сайте секрет задан.
  if (!secret) return true;

  const header = request.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  return bearer === secret || request.nextUrl.searchParams.get('key') === secret;
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const asked = Number.parseInt(request.nextUrl.searchParams.get('season') ?? '', 10);
  const season = isKnownSeason(asked) ? asked : currentSeason();

  try {
    const result = await refreshPulse(season);

    /**
     * В ответе -- что именно заметили, а не только «готово».
     *
     * Задача работает без присмотра, и единственный способ узнать, что она
     * действительно что-то делает, -- увидеть её ответ в журнале Netlify.
     * «ok: true» об этом не говорит ничего.
     */
    return NextResponse.json({
      season: result.season,
      stored: result.stored,
      takenAt: result.snapshot.takenAt,
      durationMs: result.durationMs,
      state: {
        activeTeams: result.snapshot.activeTeams,
        matchesPlayed: result.snapshot.matchesPlayed,
        eventsCompleted: result.snapshot.eventsCompleted,
        records: result.snapshot.records.length,
        leaders: result.snapshot.leaders.length,
        regions: Object.keys(result.snapshot.regionTeams).length,
      },
      changed: {
        since: result.delta.since,
        records: result.delta.records.map((change) => ({
          key: change.key,
          from: change.previous.value,
          to: change.current.value,
          teams: change.current.teams,
        })),
        leaders: result.delta.leaders.map((change) => ({
          place: change.place,
          from: change.previous?.teamNumber ?? null,
          to: change.current.teamNumber,
        })),
        regionGrowth: result.delta.regionGrowth.slice(0, 10),
        teamGrowth: result.delta.teamGrowth,
      },
    });
  } catch (error) {
    console.warn('[pulse] refresh failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'refresh failed' }, { status: 502 });
  }
}
