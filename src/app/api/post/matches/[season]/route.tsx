import { ImageResponse } from 'next/og';
import { storedMatchPage } from '@/lib/seasonStore';
import { countryCode, flagSrc } from '@/lib/flags';
import { weekNow } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import {
  Avatar,
  C,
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
 * Раскладка -- ровная таблица, десять строк на слайд, без героя: три слайда
 * дают ровно топ-30 матчей, без остатка.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Десять строк на слайд: три слайда -- ровно топ-30. */
const ROWS = 10;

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
  /** Весь топ -- это несколько слайдов карусели по десять матчей. */
  const slide = Math.max(1, Math.min(3, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1));
  const [fonts, page, top] = await Promise.all([
    recapFonts(),
    storedMatchPage(season, 'All', 'npPoints', true, (slide - 1) * ROWS, ROWS),
    // Лучший в мире отдельным запросом: на втором и третьем слайде его нет
    // среди строк, а дорожка-шкала меряется именно от него.
    storedMatchPage(season, 'All', 'npPoints', true, 0, 1),
  ]);

  const rows = page?.rows ?? [];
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

  // От лучшего в мире, а не на слайде: иначе картинки подряд врали бы о
  // масштабе -- восьмой матч выглядел бы как первый.
  const best = top?.rows[0]?.npPoints ?? 1;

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
            fontSize: 50,
            fontFamily: 'Archivo',
            color: C.onDark,
            lineHeight: 1.0,
            textTransform: 'uppercase',
            marginTop: 30,
          }}
        >
          Top 30 matches
          {slide > 1 && (
            <span style={{ color: C.faint, marginLeft: 14 }}>{firstPlace}–{lastPlace}</span>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 22, color: C.onDarkMuted, marginTop: 10 }}>
          Alliance points scored, penalties excluded
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 20 }}>
          {rows.map((row, index) => (
            <Pill key={`${row.eventCode}:${row.matchNumber}:${row.series}`}>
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
                {firstPlace + index}
              </span>

              <div style={{ display: 'flex', gap: 5 }}>
                {row.teams.slice(0, 2).map((team) => (
                  <Avatar key={team.number} src={avatars.get(team.number)} size={40} />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 9, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: C.muted }}>
                    {row.teams[0]?.number}
                  </span>
                  <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                    {cleanName(row.teams[0]?.name, 12)}
                  </span>
                  <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: C.faint }}>+</span>
                  <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: C.muted }}>
                    {row.teams[1]?.number}
                  </span>
                  <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                    {cleanName(row.teams[1]?.name, 12)}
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

              <Bar share={best > 0 ? (row.npPoints ?? 0) / best : 0} width={130} />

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
                {row.npPoints}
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
