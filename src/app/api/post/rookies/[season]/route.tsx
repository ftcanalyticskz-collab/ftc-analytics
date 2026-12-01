import { ImageResponse } from 'next/og';
import { tepTop } from '@/lib/stories';
import { seasonTeams } from '@/lib/teamRegistry';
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
 * Рейтинг новичков сезона, картинкой 1080x1350.
 *
 * Отдельный пост, а не строчка в общем рейтинге, потому что новичку в общем
 * рейтинге места нет: команда первого года стоит там между двухсотой и
 * тысячной, и её результат, который на самом деле выдающийся, читается как
 * провал. Среди своих он читается верно.
 *
 * Новичок -- это `rookieYear`, а не диапазон номеров. Номера выдаются подряд
 * и кажутся надёжным признаком, но команда может взять номер за год до первого
 * турнира, а старая -- перерегистрироваться; на верхушке рейтинга в этом
 * сезоне таких четыре из десяти, и по номеру они бы потерялись.
 *
 * Рядом с результатом стоит место в общем зачёте: без него «155.0» ничего не
 * весит, а «World #4» говорит, что новичок обошёл весь мир, кроме троих.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROWS = 10;

/**
 * Сколько строк общего рейтинга разбирать.
 *
 * Десятый новичок сезона стоит в общем зачёте за сто пятидесятым местом, и на
 * верхушке в двести строк список обрывается на седьмом. Тысяча строк даёт
 * запас на конец сезона, когда результаты уплотняются и новички съезжают вниз.
 */
const DEPTH = 1000;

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
  // Адрес абсолютный: Satori не знает, с какой страницы его позвали, и на
  // относительный отвечает отказом на весь пост, а не пустым флажком.
  const src = (code: string) => `${origin}${flagSrc(code, 80)}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: 74, justifyContent: 'center' }}>
      {cc && (
        <img src={src(cc)} width={34} height={25} style={{ width: 34, height: 25, borderRadius: 3, objectFit: 'cover' }} />
      )}
      {sc && (
        <img src={src(sc)} width={34} height={25} style={{ width: 34, height: 25, borderRadius: 3, objectFit: 'cover' }} />
      )}
    </div>
  );
}

export async function GET(request: Request, { params }: { params: Promise<{ season: string }> }) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;

  const [fonts, top] = await Promise.all([
    recapFonts(),
    tepTop(season, 'npOpr', DEPTH, 'All').catch(() => null),
  ]);

  // Рейтинг считает команду один раз, по лучшему турниру; остальные её строки
  // помечены нулевым местом и в выборку не идут.
  const ranked = (top?.rows ?? []).filter((entry) => entry.filterSkipRank > 0);

  /**
   * Место в своей стране -- счётом по тому же списку, а не отдельным запросом.
   *
   * Общий рейтинг уже отсортирован, так что порядковый номер страны внутри
   * него и есть место в ней. Величина точна настолько, насколько глубок
   * разбор: у страны, чьи команды целиком за тысячной строкой, его просто не
   * будет, и тогда в строке стоит один мировой номер.
   */
  const seenByCountry = new Map<string, number>();
  const countryPlace = new Map<number, number>();
  for (const entry of ranked) {
    const cc = countryCode(entry.data.team?.location?.country ?? null);
    if (!cc) continue;
    const next = (seenByCountry.get(cc) ?? 0) + 1;
    seenByCountry.set(cc, next);
    countryPlace.set(entry.data.teamNumber, next);
  }

  // Год дебюта лежит в реестре сезона у FIRST, а не в строке рейтинга.
  const registry = await seasonTeams(season).catch(() => []);
  const rookieYear = new Map(registry.map((team) => [team.number, team.rookieYear]));

  const rookies = ranked.filter((entry) => rookieYear.get(entry.data.teamNumber) === season).slice(0, ROWS);

  if (rookies.length === 0) return new Response('No rookie results yet', { status: 404 });

  const avatars = await teamAvatars(
    rookies.map((entry) => entry.data.teamNumber),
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

  const best = rookies[0]?.data.stats?.opr?.totalPointsNp ?? 1;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="Global Rookie"
          accent="Leaderboard"
          week={week ? `Week ${week}` : 'Season'}
          date={dated}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 18 }}>
          {rookies.map((entry, index) => {
            const row = entry.data;
            const loc = row.team?.location ?? null;
            const opr = row.stats?.opr?.totalPointsNp ?? null;
            const cc = countryCode(loc?.country ?? null);
            const where = [loc?.state, loc?.country].filter(Boolean).join(', ');
            const within = countryPlace.get(row.teamNumber);

            return (
              <Pill key={`${row.teamNumber}-${row.eventCode}`}>
                <Place n={index + 1} />
                {/* Стрелка держит своё место всегда, даже пустая: иначе строки
                    со свежим результатом съезжают относительно остальных. */}
                <div style={{ display: 'flex', width: 30, justifyContent: 'center' }}>
                  {isFresh(row.event?.start ?? null, 7, today) && <FreshArrow size={28} />}
                </div>
                <Avatar
                  src={avatars.get(row.teamNumber)}
                  tag={teamTag(row.team?.name ?? '', row.teamNumber)}
                  size={50}
                />

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 11 }}>
                    <span style={{ fontSize: 31, fontFamily: 'Archivo', color: C.red }}>{row.teamNumber}</span>
                    <span style={{ fontSize: 30, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(row.team?.name, 20)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <Flags country={loc?.country ?? null} state={loc?.state ?? null} origin={origin} />
                    <span style={{ fontSize: 18, color: C.muted }}>
                      {[where, shortDate(row.event?.start ?? null), cleanName(row.event?.name, 28)]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <Score
                    value={num(opr, 1)}
                    unit="npOPR"
                    share={best > 0 && opr !== null ? opr / best : 0}
                    width={290}
                    numberWidth={158}
                  />
                  {/* Место в общем зачёте: оно и объясняет, зачем этот пост. */}
                  <span style={{ fontSize: 16, fontFamily: 'Archivo', color: C.ink, marginTop: 2 }}>
                    {[`World #${entry.filterSkipRank}`, cc && within ? `${cc} #${within}` : null]
                      .filter(Boolean)
                      .join('  •  ')}
                  </span>
                </div>
              </Pill>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            fontSize: 18,
            color: C.onDarkMuted,
            marginTop: 14,
          }}
        >
          Rookie = first competing season. World rank is the full season ranking, all teams.
        </div>

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
