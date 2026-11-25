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
  FreshArrow,
  isFresh,
  POST_H,
  POST_W,
  Pill,
  Place,
  PostFooter,
  PostFrame,
  PostHeader,
  Score,
  cleanName,
  num,
  shortDate,
} from '@/lib/postChrome';

/**
 * Мировой рейтинг недели картинкой, 1080x1350.
 *
 * Пост, который выходит каждую неделю и потому обязан нести в себе неделю: в
 * ленте он пролежит год, и без даты в заголовке через месяц его не отличить от
 * свежего. Календарь в шапке -- не украшение, а срок годности.
 *
 * Десять строк. Пятнадцать влезают, но тогда карточка становится ниже подписи
 * внутри неё, а пост смотрят с ладони и секунду.
 *
 * Регион берётся параметром, чтобы тем же маршрутом делать и мировой рейтинг,
 * и рейтинг страны: «кто первый в Казахстане» -- это тот же пост, просто с
 * другим отбором, и второй маршрут ради этого не нужен.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: 74, justifyContent: 'center' }}>
      {cc && (
        <img
          src={src(cc)}
          width={34}
          height={25}
          style={{ width: 34, height: 25, borderRadius: 3, objectFit: 'cover' }}
        />
      )}
      {sc && (
        <img
          src={src(sc)}
          width={34}
          height={25}
          style={{ width: 34, height: 25, borderRadius: 3, objectFit: 'cover' }}
        />
      )}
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
   * Тридцать строк в один пост не помещаются, и резать их на три картинки --
   * это и есть формат: карусель из трёх слайдов. Страница в адресе, а не
   * фиксированная: один маршрут отдаёт все три.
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
   * на картинку идут десять команд, а страница их несёт полсотни.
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
  // втором слайде одиннадцатая команда рисовалась бы такой же длинной, как
  // первая на первом, и три картинки подряд врали бы о масштабе.
  const best = ranked[0]?.npOpr ?? 1;
  const worldwide = region === 'All';

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title={worldwide ? 'Global OPR' : `${regionName(region)} OPR`}
          accent="Leaderboard"
          week={week ? `Week ${week}` : 'Season'}
          date={dated}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 18 }}>
          {rows.map((row, index) => {
            const place = row.place ?? index + 1;
            const where = [row.state, row.country].filter(Boolean).join(', ');

            return (
              <Pill key={row.teamNumber}>
                <Place n={place} />
                {/* Стрелка занимает место всегда, даже пустая: иначе строки
                    со свежим результатом съезжают относительно остальных. */}
                <div style={{ display: 'flex', width: 30, justifyContent: 'center' }}>
                  {isFresh(row.eventEnd ?? row.eventStart, 7, today) && <FreshArrow size={28} />}
                </div>
                <Avatar
                  src={avatars.get(row.teamNumber)}
                  tag={teamTag(row.name, row.teamNumber)}
                  size={50}
                />

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 11 }}>
                    <span style={{ fontSize: 31, fontFamily: 'Archivo', color: C.red }}>
                      {row.teamNumber}
                    </span>
                    <span style={{ fontSize: 30, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(row.name, 20)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <Flags country={row.country} state={row.state} origin={origin} />
                    <span style={{ fontSize: 18, color: C.muted }}>
                      {[where, shortDate(row.eventEnd ?? row.eventStart), cleanName(row.eventName, 30)]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <Score
                    value={num(row.npOpr, 1)}
                    unit="npOPR"
                    share={best > 0 ? (row.npOpr ?? 0) / best : 0}
                    width={290}
                    numberWidth={158}
                  />
                  {/* Из чего сложился OPR: автоном и управляемый период.
                      Одно число говорит, насколько команда сильна; эти два --
                      чем именно, а в альянс-селекшене спрашивают второе. */}
                  <span style={{ fontSize: 16, fontFamily: 'Archivo', color: C.ink, marginTop: 2 }}>
                    {[
                      row.autoOpr !== null ? `Au ${num(row.autoOpr, 1)}` : null,
                      row.dcOpr !== null ? `Te ${num(row.dcOpr, 1)}` : null,
                    ]
                      .filter(Boolean)
                      .join('  •  ')}
                  </span>
                </div>
              </Pill>
            );
          })}
        </div>

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
