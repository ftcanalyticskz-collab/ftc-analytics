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
 * Раскладка «герой и список», а не ровная таблица. Десять одинаковых строк не
 * сообщают ничего: пост в ленте смотрят секунду, и за эту секунду он обязан
 * выдать один факт -- кто первый и насколько оторвался. Поэтому сверху стоит
 * заголовок-вывод, под ним первая команда вдвое крупнее остальных, и только
 * потом шесть компактных строк. Вывод считается из тех же чисел, что и
 * таблица: придумывать нечего.
 *
 * Регион берётся параметром, чтобы тем же маршрутом делать и мировой рейтинг,
 * и рейтинг страны: «кто первый в Казахстане» -- это тот же пост, просто с
 * другим отбором, и второй маршрут ради этого не нужен.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Герой плюс семь строк: ровно столько занимает холст между шапкой и сноской. */
const ROWS = 8;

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
  const where = worldwide ? 'the world' : regionName(region);

  /**
   * Герой -- только на первом слайде.
   *
   * На втором и третьем первая строка слайда ничем не выдающаяся: это
   * восьмая команда рейтинга, и поднимать её до героя значило бы врать.
   */
  const hero = slide === 1 ? rows[0] : null;
  const rest = hero ? rows.slice(1) : rows;

  /**
   * Заголовок -- вывод, а не название рубрики.
   *
   * На первом слайде это отрыв лидера: единственное число, ради которого пост
   * стоит открыть. На остальных -- какие места показаны, потому что никакого
   * вывода в середине таблицы нет.
   */
  const lead = hero && ranked[1]?.npOpr != null ? (hero.npOpr ?? 0) - (ranked[1].npOpr ?? 0) : null;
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
            fontSize: 62,
            fontFamily: 'Archivo',
            color: C.onDark,
            lineHeight: 1.0,
            textTransform: 'uppercase',
            marginTop: 34,
          }}
        >
          {hero && lead !== null ? (
            <span style={{ display: 'flex', flexWrap: 'wrap' }}>
              <span>{cleanName(hero.name, 16) || `Team ${hero.teamNumber}`}&nbsp;leads&nbsp;by&nbsp;</span>
              <span style={{ color: C.red }}>{num(lead, 1)} points</span>
            </span>
          ) : (
            <span style={{ display: 'flex' }}>
              Ranks&nbsp;<span style={{ color: C.red }}>{firstPlace}–{lastPlace}</span>
            </span>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 24, color: C.onDarkMuted, marginTop: 14 }}>
          npOPR across every event played this season
        </div>

        {hero && (
          <div style={{ display: 'flex', width: '100%', marginTop: 26 }}>
            <Pill tone="hero">
              <Avatar
                src={avatars.get(hero.teamNumber)}
                tag={teamTag(hero.name, hero.teamNumber)}
                size={92}
              />
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', paddingLeft: 8 }}>
                <Eyebrow>{`#${hero.place} in ${where}`}</Eyebrow>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 6 }}>
                  <span style={{ fontSize: 48, fontFamily: 'Archivo', color: C.muted }}>{hero.teamNumber}</span>
                  <span style={{ fontSize: 48, fontFamily: 'Archivo', color: C.ink }}>{cleanName(hero.name, 18)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8 }}>
                  <Flags country={hero.country} state={hero.state} origin={origin} />
                  <span style={{ fontSize: 21, color: C.muted }}>
                    {[shortDate(hero.eventEnd ?? hero.eventStart), cleanName(hero.eventName, 28)]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', paddingRight: 6 }}>
                <span style={{ fontSize: 88, fontFamily: 'Archivo', color: C.red, lineHeight: 1 }}>
                  {num(hero.npOpr, 1)}
                </span>
                <span style={{ fontSize: 20, fontFamily: 'Archivo', color: C.faint, marginTop: 4 }}>npOPR</span>
              </div>
            </Pill>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
          {rest.map((row, index) => {
            const place = row.place ?? index + 2;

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
