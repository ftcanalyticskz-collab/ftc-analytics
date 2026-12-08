import { ImageResponse } from 'next/og';
import { getTeamRecords } from '@/lib/leaderboard';
import { regionName } from '@/lib/regions';
import { countryCode, stateCode, flagSrc } from '@/lib/flags';
import { weekNow } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { teamTag } from '@/components/ui';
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
  num,
  shortDate,
} from '@/lib/postChrome';

/**
 * Мировой рейтинг недели картинкой, 1080x1350.
 *
 * Пост, который выходит каждую неделю и потому обязан нести в себе неделю: в
 * ленте он пролежит год, и без даты в заголовке через месяц его не отличить от
 * свежего. Неделя в шапке -- не украшение, а срок годности.
 *
 * Раскладка -- ровная таблица, десять одинаковых строк на слайд, без героя:
 * так читается как бланк, а не как геройская карточка, и ровно десять строк
 * умещаются в три слайда без остатка -- «топ-30», а не «топ-24 плюс хвост».
 *
 * Регион берётся параметром, чтобы тем же маршрутом делать и мировой рейтинг,
 * и рейтинг страны: «кто первый в Казахстане» -- это тот же пост, просто с
 * другим отбором, и второй маршрут ради этого не нужен.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Десять строк на слайд: три слайда -- ровно топ-30. */
const ROWS = 10;

/**
 * Флаг строки: страна, а для США ещё и штат -- как на бланке.
 *
 * Адрес абсолютный. Satori не знает, с какой страницы его позвали, и на
 * относительный `/flags/us-80.png` отвечает «Image source must be an absolute
 * URL» -- то есть пятисоткой на весь пост, а не отсутствующим флажком.
 */
function Flags({
  country,
  state,
  origin,
}: {
  country: string | null;
  state: string | null;
  origin: string;
}) {
  const cc = countryCode(country);
  const sc = stateCode(country, state);
  const src = (code: string) => `${origin}${flagSrc(code, 80)}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      {cc && (
        <img src={src(cc)} width={30} height={22} style={{ width: 30, height: 22, borderRadius: 3, objectFit: 'cover' }} />
      )}
      {sc && (
        <img src={src(sc)} width={30} height={22} style={{ width: 30, height: 22, borderRadius: 3, objectFit: 'cover' }} />
      )}
    </div>
  );
}

/** Дорожка со шкалой: видно, насколько строка отстала от первой в сезоне. */
function Bar({ share, width }: { share: number; width: number }) {
  const fill = Math.max(0, Math.min(1, share));
  return (
    <div style={{ display: 'flex', width, height: 10, borderRadius: 5, background: C.line, overflow: 'hidden' }}>
      <div style={{ display: 'flex', width: Math.round(width * fill), height: 10, background: C.redBar }} />
    </div>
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
  const region = url.searchParams.get('region') ?? 'All';
  /**
   * Какой десяток показывать.
   *
   * Весь рейтинг в один пост не помещается, и резать его на несколько картинок
   * -- это и есть формат: карусель. Страница в адресе, а не фиксированная:
   * один маршрут отдаёт все слайды.
   */
  const slide = Math.max(1, Math.min(3, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1));

  const [fonts, page] = await Promise.all([
    recapFonts(),
    getTeamRecords({ season, page: 1, region }).catch(() => null),
  ]);

  const ranked = (page?.rows ?? []).filter((row) => row.place !== null);
  const rows = ranked.slice((slide - 1) * ROWS, slide * ROWS);
  if (rows.length === 0) return new Response('No ranking yet', { status: 404 });

  /**
   * Аватарки грузятся после отбора строк, а не для всей страницы рейтинга:
   * на картинку идут восемь команд, а страница их несёт полсотни.
   */
  const avatars = await teamAvatars(
    rows.map((row) => row.teamNumber),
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

  // Полоса меряется от лучшего в сезоне, а не от лучшего на слайде: иначе на
  // втором слайде восьмая команда рисовалась бы такой же длинной, как первая
  // на первом, и картинки подряд врали бы о масштабе.
  const best = ranked[0]?.npOpr ?? 1;
  const worldwide = region === 'All';

  const firstPlace = (rows[0]?.place ?? (slide - 1) * ROWS + 1);
  const lastPlace = (rows[rows.length - 1]?.place ?? firstPlace + rows.length - 1);

  const countryFlag = (() => {
    if (worldwide) return undefined;
    const code = countryCode(rows[0]?.country ?? null);
    return code ? `${origin}${flagSrc(code, 80)}` : undefined;
  })();

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title={worldwide ? 'Global leaderboard' : `${regionName(region)} leaderboard`}
          week={week ? `WEEK ${week}` : 'SEASON'}
          date={dated}
          flag={countryFlag}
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
          {worldwide ? 'Top 30 teams' : `${regionName(region)} leaderboard`}
          {slide > 1 && (
            <span style={{ color: C.faint, marginLeft: 14 }}>Ranks {firstPlace}–{lastPlace}</span>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 22, color: C.onDarkMuted, marginTop: 10 }}>
          npOPR across every event played this season
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 20 }}>
          {rows.map((row, index) => {
            const place = row.place ?? firstPlace + index;

            return (
              <Pill key={row.teamNumber}>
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
                  {place}
                </span>
                <Avatar
                  src={avatars.get(row.teamNumber)}
                  tag={teamTag(row.name, row.teamNumber)}
                  size={50}
                />

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 11 }}>
                    <span style={{ fontSize: 31, fontFamily: 'Archivo', color: C.muted }}>
                      {row.teamNumber}
                    </span>
                    <span style={{ fontSize: 31, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(row.name, 18)}
                    </span>
                    {/* Стрелка стоит при имени, а не отдельной колонкой: пустая
                        колонка у шести строк из семи сообщала ровно ничего. */}
                    {isFresh(row.eventEnd ?? row.eventStart, 7, today) && <FreshArrow size={24} />}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                    <Flags country={row.country} state={row.state} origin={origin} />
                    <span style={{ fontSize: 19, color: C.muted }}>
                      {[shortDate(row.eventEnd ?? row.eventStart), cleanName(row.eventName, 30)]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </div>
                </div>

                <Bar share={best > 0 ? (row.npOpr ?? 0) / best : 0} width={130} />

                <span
                  style={{
                    display: 'flex',
                    width: 126,
                    justifyContent: 'flex-end',
                    fontSize: 40,
                    fontFamily: 'Archivo',
                    color: C.ink,
                  }}
                >
                  {num(row.npOpr, 1)}
                </span>
              </Pill>
            );
          })}
        </div>

        <PostFooter note={`Data as of ${dated} · events are still being added, numbers update after every one`} />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
