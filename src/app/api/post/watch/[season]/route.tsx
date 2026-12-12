import { ImageResponse } from 'next/og';
import { loadSeasonEvents, type SeasonEvent } from '@/lib/eventList';
import { getTeamRecords } from '@/lib/leaderboard';
import { countryCode, flagSrc } from '@/lib/flags';
import { regionName } from '@/lib/regions';
import { weekOf } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, num } from '@/lib/postChrome';
import * as events from '@/lib/providers/ftcEvents';
import {
  F,
  LightAvatar,
  LightCard,
  LightEyebrow,
  LightFooter,
  LightFrame,
  LightHeader,
  LightRule,
  LightTitle,
  POST_H,
  POST_W,
} from '@/lib/lightPostChrome';

/**
 * «Teams to watch» -- кого смотреть на ближайшем турнире, 1080x1350.
 *
 * Первый пост на светлом бланке (`lightPostChrome`), а не на тёмном
 * `postChrome`. Описание бланка -- `press/posts/LIGHT_POSTER_SYSTEM.md`.
 *
 * Отвечает на один вопрос: турнир на носу, за кем следить. Поэтому отбор
 * идёт не по силе вообще, а по месту в своей стране среди тех, кто на этот
 * турнир записан: «пятнадцатая в мире» ничего не говорит зрителю из Алматы,
 * а «первая в Казахстане» -- говорит всё.
 *
 * Семь строк. Восемь влезают по высоте, но тогда подпись под номером команды
 * становится мельче подписи метрики, и строка перестаёт читаться с ладони.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROWS = 7;

/** Дата шапки: `NOV 23-29` -- неделя, в которую попадает турнир. */
function weekRange(start: string): string {
  const day = new Date(`${start}T00:00:00Z`);
  const back = (day.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - back));
  const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
  return `${label(monday)}-${sunday.getUTCDate()}`.toUpperCase();
}

function label(date: Date): string {
  return `${date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })} ${date.getUTCDate()}`;
}

/** Даты турнира крупно: `NOV 28-29`. */
function eventDates(start: string, end: string | null): string {
  const from = new Date(`${start}T00:00:00Z`);
  if (!end || end === start) return label(from).toUpperCase();

  const to = new Date(`${end}T00:00:00Z`);
  if (to.getUTCMonth() === from.getUTCMonth()) {
    return `${label(from)}-${to.getUTCDate()}`.toUpperCase();
  }
  return `${label(from)} - ${label(to)}`.toUpperCase();
}

/**
 * Турнир, про который пост.
 *
 * Либо названный в адресе, либо ближайший ещё не сыгранный в регионе. Второе
 * -- рабочий режим: пост выходит сам, раз в неделю, и не должен требовать,
 * чтобы кто-то вписал код турнира руками.
 */
function pickEvent(all: SeasonEvent[], code: string | null, region: string): SeasonEvent | null {
  if (code) return all.find((event) => event.code.toUpperCase() === code.toUpperCase()) ?? null;

  const upcoming = all
    .filter((event) => event.region === region && event.activity !== 'completed' && event.start)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  return upcoming[0] ?? null;
}

/** `QUALIFIER`, `LEAGUE MEET` -- тип турнира заглавными, как на бланке. */
function kind(type: string | null): string {
  return (type ?? 'EVENT').replace(/[_-]+/g, ' ').toUpperCase();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string }> },
) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;
  const region = url.searchParams.get('region') ?? 'KZ';
  const seasonName = url.searchParams.get('seasonName') ?? 'BIOBUZZ';

  const [fonts, all] = await Promise.all([recapFonts(), loadSeasonEvents(season).catch(() => [])]);

  const event = pickEvent(all, url.searchParams.get('event'), region);
  if (!event?.start) return new Response('No upcoming event', { status: 404 });

  /**
   * Состав турнира и рейтинг страны берутся порознь и сводятся здесь.
   *
   * Состав знает, кто приедет, но не знает, кто из них силён; рейтинг знает
   * силу, но не знает про этот турнир. Пересечение -- и есть ответ.
   */
  const [registered, ranking] = await Promise.all([
    events.getEventTeams(season, event.code).catch(() => []),
    getTeamRecords({ season, page: 1, region }).catch(() => null),
  ]);

  const entered = new Set(registered.map((team) => team.teamNumber));
  const rows = (ranking?.rows ?? [])
    .filter((row) => row.place !== null && entered.has(row.teamNumber))
    .slice(0, ROWS);

  if (rows.length === 0) return new Response('No ranked teams at this event', { status: 404 });

  const avatars = await teamAvatars(rows.map((row) => row.teamNumber), origin);

  const week = weekOf(season, event.start);
  const cc = countryCode(event.country);
  const best = rows[0];
  const country = regionName(region);

  return new ImageResponse(
    (
      <LightFrame>
        <LightHeader
          title="World Event"
          accent="Analysis"
          week={week ? `W${week}` : undefined}
          dates={weekRange(event.start)}
          badgeSrc={`${origin}/seasons/${season}.png`}
          flagSrc={cc ? `${origin}${flagSrc(cc, 80)}` : undefined}
        />
        <LightRule />

        <LightTitle first="TEAM TO WATCH" />

        {/* Карточка турнира: когда, где и насколько он велик. */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            height: 186,
            marginTop: 24,
            padding: '18px 28px',
            borderRadius: 16,
            background: F.teal,
            color: F.onFill,
          }}
        >
          <span style={{ fontSize: 24, opacity: 0.85 }}>
            {[week ? `W${week}` : null, kind(event.type), cleanName(event.name, 44)]
              .filter(Boolean)
              .join('  |  ')}
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
            <span style={{ fontSize: 54, fontFamily: 'Archivo' }}>
              {eventDates(event.start, event.end)}
            </span>
            <span style={{ fontSize: 40, fontFamily: 'Archivo' }}>
              {[event.city, event.state].filter(Boolean).join(', ')}
            </span>
          </div>
          {/* Своя строка, а не хвост предложения: это и есть ответ на вопрос
              поста, остальное -- просто когда и где. */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 19, opacity: 0.8, letterSpacing: 1.2 }}>BEST TEAM IN EVENT</span>
            <span style={{ fontSize: 28, fontFamily: 'Archivo' }}>
              {best.teamNumber} {cleanName(best.name, 14)}
            </span>
            <span style={{ fontSize: 19, opacity: 0.8 }}>· {registered.length} registered</span>
          </div>
        </div>

        <LightEyebrow>{`TOP ${rows.length} BY COUNTRY RANK`}</LightEyebrow>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 12 }}>
          {rows.map((row) => (
            <LightCard key={row.teamNumber} height={88}>
              <LightAvatar src={avatars.get(row.teamNumber)} />

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 16 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 34 }}>
                  <span style={{ fontFamily: 'Archivo', color: F.teal }}>{row.teamNumber}</span>
                  <span style={{ color: F.ink }}>&nbsp;{cleanName(row.name, 22)}</span>
                </div>
                <span style={{ fontSize: 20, color: F.muted }}>
                  {[row.city, cleanName(row.eventName, 34)].filter(Boolean).join(' - ')}
                </span>
                {/* Место в мире только когда фоновый проход его посчитал:
                    прочерк честнее выдуманного номера. */}
                <span style={{ fontSize: 20, fontFamily: 'Archivo', color: F.teal }}>
                  {[row.worldRank ? `World #${row.worldRank}` : null, `${country} #${row.place}`]
                    .filter(Boolean)
                    .join('  |  ')}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <span style={{ fontSize: 44, fontFamily: 'Archivo', color: F.teal, lineHeight: 1.05 }}>
                  {num(row.npOpr, 1)}
                </span>
                <span style={{ fontSize: 18, color: F.muted }}>{`${seasonName} npOPR`}</span>
              </div>
            </LightCard>
          ))}
        </div>

        <LightFooter />
      </LightFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
