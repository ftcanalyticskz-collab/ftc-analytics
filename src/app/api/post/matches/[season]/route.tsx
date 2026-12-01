import { ImageResponse } from 'next/og';
import { getLandingOverview } from '@/lib/landing';
import { countryCode, flagSrc } from '@/lib/flags';
import { weekNow } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import {
  Avatar,
  C,
  Eyebrow,
  FreshArrow,
  isFresh,
  POST_H,
  POST_W,
  Pill,
  PostFooter,
  PostFrame,
  PostHeader,
  cleanName,
  shortDate,
} from '@/lib/postChrome';

/**
 * Лучшие матчи сезона картинкой, 1080x1350.
 *
 * Матч, а не команда -- вот что отличает этот пост от рейтинга. Рейтинг
 * отвечает «кто сильнее всех вообще», а здесь ответ на другой вопрос: что
 * было самым крупным из сыгранного. Поэтому в строке стоит альянс целиком:
 * матч выигрывают вдвоём, и строка про матч обязана назвать обоих.
 *
 * Счёт -- без штрафов. Это та же величина, на которой ведутся рекорды сезона
 * на сайте: очки, которые альянс заработал сам, а не те, что ему добавил фол
 * соперника. Иначе «лучший матч» достаётся тому, против кого больше нарушали.
 * Полный счёт по табло стоит рядом мелко -- когда он отличается, разница и
 * есть штрафы соперника.
 *
 * Раскладка «герой и список»: сверху заголовок-вывод, под ним лучший матч
 * вдвое крупнее остальных. Десять одинаковых строк не сообщают ничего, а пост
 * в ленте смотрят секунду.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Герой плюс шесть строк: строка матча выше строки рейтинга -- в ней два имени. */
const ROWS = 7;

/** Дорожка со шкалой: видно, насколько матч отстал от лучшего в сезоне. */
function Bar({ share, width }: { share: number; width: number }) {
  const fill = Math.max(0, Math.min(1, share));
  return (
    <div style={{ display: 'flex', width, height: 10, borderRadius: 5, background: C.line, overflow: 'hidden' }}>
      <div style={{ display: 'flex', width: Math.round(width * fill), height: 10, background: C.redBar }} />
    </div>
  );
}

/**
 * Флаг турнира.
 *
 * Адрес абсолютный: Satori не знает, с какой страницы его позвали, и на
 * относительный путь отвечает пятисоткой на весь пост.
 */
function Flag({ country, origin, w = 30 }: { country: string | null; origin: string; w?: number }) {
  const cc = countryCode(country);
  if (!cc) return null;
  return (
    <img
      src={`${origin}${flagSrc(cc, 80)}`}
      width={w}
      height={Math.round((w * 3) / 4)}
      style={{ width: w, height: Math.round((w * 3) / 4), borderRadius: 3, objectFit: 'cover' }}
    />
  );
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
  /** Весь топ -- это несколько слайдов карусели по семь матчей. */
  const slide = Math.max(1, Math.min(3, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1));
  const [fonts, overview] = await Promise.all([recapFonts(), getLandingOverview(season)]);

  const all = overview.featured;
  const rows = all.slice((slide - 1) * ROWS, slide * ROWS);
  if (rows.length === 0) return new Response('No matches yet', { status: 404 });

  const avatars = await teamAvatars(
    rows.flatMap((row) => row.teams.map((team) => team.number)),
    origin,
  );

  const today = new Date();
  const week = weekNow(season, today);
  const dated = today.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // От лучшего в сезоне, а не на слайде: иначе картинки подряд врали бы о
  // масштабе -- восьмой матч выглядел бы как первый.
  const best = all[0]?.value ?? 1;

  /**
   * Герой -- только на первом слайде. На втором и третьем первый матч слайда
   * ничем не выдающийся, и поднимать его до героя значило бы врать.
   */
  const hero = slide === 1 ? rows[0] : null;
  const rest = hero ? rows.slice(1) : rows;
  const firstPlace = (slide - 1) * ROWS + 1;
  const lastPlace = firstPlace + rows.length - 1;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="Top matches"
          week={week ? `WEEK ${week}` : 'SEASON'}
          date={dated}
        />

        <div
          style={{
            display: 'flex',
            fontSize: 62,
            fontFamily: 'Archivo',
            color: C.onDark,
            lineHeight: 1.0,
            textTransform: 'uppercase',
            marginTop: 34,
          }}
        >
          {hero ? (
            <span style={{ display: 'flex', flexWrap: 'wrap' }}>
              <span style={{ color: C.red }}>{hero.value} points&nbsp;</span>
              <span>is the best match of the season</span>
            </span>
          ) : (
            <span style={{ display: 'flex' }}>
              Matches&nbsp;<span style={{ color: C.red }}>{firstPlace}–{lastPlace}</span>
            </span>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 24, color: C.onDarkMuted, marginTop: 14 }}>
          Alliance points scored, penalties excluded
        </div>

        {hero && (
          <div style={{ display: 'flex', width: '100%', marginTop: 26 }}>
            <Pill tone="hero">
              {/* Оба логотипа рядом -- это альянс, а не две отдельные строки. */}
              <div style={{ display: 'flex', gap: 6 }}>
                {hero.teams.slice(0, 2).map((team) => (
                  <Avatar key={team.number} src={avatars.get(team.number)} size={62} />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', paddingLeft: 8 }}>
                <Eyebrow>{`#1 of the season`}</Eyebrow>
                {hero.teams.slice(0, 2).map((team) => (
                  <div key={team.number} style={{ display: 'flex', alignItems: 'baseline', gap: 11, marginTop: 4 }}>
                    <span style={{ fontSize: 33, fontFamily: 'Archivo', color: C.muted }}>{team.number}</span>
                    <span style={{ fontSize: 33, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(team.name, 18)}
                    </span>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8 }}>
                  <Flag country={hero.teams[0]?.country ?? null} origin={origin} />
                  <span style={{ fontSize: 20, color: C.muted }}>
                    {[cleanName(hero.eventName, 30), shortDate(hero.date)].filter(Boolean).join(' • ')}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', paddingRight: 6 }}>
                <span style={{ fontSize: 88, fontFamily: 'Archivo', color: C.red, lineHeight: 1 }}>
                  {hero.value}
                </span>
                <span style={{ fontSize: 20, fontFamily: 'Archivo', color: C.faint, marginTop: 4 }}>
                  {hero.matchTotal !== null && hero.matchTotal !== hero.value
                    ? `npPts · ${hero.matchTotal} on the board`
                    : 'npPts'}
                </span>
              </div>
            </Pill>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
          {rest.map((row, index) => (
            <Pill key={`${row.eventCode}:${row.matchNumber}:${row.value}`}>
              <span
                style={{
                  display: 'flex',
                  width: 40,
                  justifyContent: 'center',
                  fontSize: 30,
                  fontFamily: 'Archivo',
                  color: C.faint,
                }}
              >
                {firstPlace + (hero ? index + 1 : index)}
              </span>

              <div style={{ display: 'flex', gap: 5 }}>
                {row.teams.slice(0, 2).map((team) => (
                  <Avatar key={team.number} src={avatars.get(team.number)} size={40} />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
                  <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.muted }}>
                    {row.teams[0]?.number}
                  </span>
                  <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                    {cleanName(row.teams[0]?.name, 16)}
                  </span>
                  <span style={{ fontSize: 22, fontFamily: 'Archivo', color: C.faint }}>+</span>
                  <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.muted }}>
                    {row.teams[1]?.number}
                  </span>
                  <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                    {cleanName(row.teams[1]?.name, 16)}
                  </span>
                  {/* Стрелка стоит при именах, а не отдельной колонкой: пустая
                      колонка у шести строк из семи сообщала ровно ничего. */}
                  {isFresh(row.date, 7, today) && <FreshArrow size={22} />}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <Flag country={row.teams[0]?.country ?? null} origin={origin} w={26} />
                  <span style={{ fontSize: 19, color: C.muted }}>
                    {[cleanName(row.eventName, 30), shortDate(row.date)].filter(Boolean).join(' • ')}
                  </span>
                </div>
              </div>

              <Bar share={best > 0 ? row.value / best : 0} width={130} />

              <span
                style={{
                  display: 'flex',
                  width: 110,
                  justifyContent: 'flex-end',
                  fontSize: 40,
                  fontFamily: 'Archivo',
                  color: C.ink,
                }}
              >
                {row.value}
              </span>
            </Pill>
          ))}
        </div>

        <PostFooter note={`Data as of ${dated} · events are still being added, numbers update after every one`} />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
