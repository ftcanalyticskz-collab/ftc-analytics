import { ImageResponse } from 'next/og';
import { getLandingOverview } from '@/lib/landing';
import { countryCode, flagSrc } from '@/lib/flags';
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
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROWS = 10;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string }> },
) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;
  /** Тридцать матчей -- это три слайда по десять, как в карусели. */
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

  // От лучшего в сезоне, а не на слайде: иначе три картинки подряд врали бы
  // о масштабе -- одиннадцатый матч выглядел бы как первый.
  const best = all[0]?.value ?? 1;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="Top"
          accent="Matches"
          week={week ? `Week ${week}` : 'Season'}
          date={dated}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 18 }}>
          {rows.map((row, index) => {
            const cc = countryCode(row.teams[0]?.country ?? null);
            // Табло отличается от заработанного только на штрафы соперника;
            // когда они равны, вторая цифра ничего не добавляет и не ставится.
            const scoreboard = row.matchTotal !== null && row.matchTotal !== row.value ? row.matchTotal : null;

            return (
              <Pill key={`${row.eventCode}:${row.matchNumber}:${row.value}`}>
                <Place n={(slide - 1) * ROWS + index + 1} />
                <div style={{ display: 'flex', width: 28, justifyContent: 'center' }}>
                  {isFresh(row.date, 7, today) && <FreshArrow size={26} />}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 46,
                  }}
                >
                  {cc && (
                    <img
                      src={`${origin}${flagSrc(cc, 80)}`}
                      width={40}
                      height={30}
                      style={{ width: 40, height: 30, borderRadius: 3, objectFit: 'cover' }}
                    />
                  )}
                </div>

                {/* Оба логотипа рядом -- это альянс, а не две отдельные строки. */}
                <div style={{ display: 'flex', gap: 5 }}>
                  {row.teams.slice(0, 2).map((team) => (
                    <Avatar
                      key={team.number}
                      src={avatars.get(team.number)}
                      tag={teamTag(team.name, team.number)}
                      size={38}
                    />
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  {row.teams.slice(0, 2).map((team) => (
                    <div key={team.number} style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
                      <span style={{ fontSize: 22, fontFamily: 'Archivo', color: C.red }}>
                        {team.number}
                      </span>
                      <span style={{ fontSize: 21, fontFamily: 'Archivo', color: C.ink }}>
                        {cleanName(team.name, 17)}
                      </span>
                    </div>
                  ))}
                  <span style={{ fontSize: 16, color: C.muted, marginTop: 0 }}>
                    {[cleanName(row.eventName, 30), shortDate(row.date)].filter(Boolean).join(' • ')}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <Score
                    value={String(row.value)}
                    unit="npPts"
                    share={best > 0 ? row.value / best : 0}
                    width={225}
                    numberWidth={118}
                  />
                  {/* Из чего сложился счёт.
                      Сумма автонома и управляемого периода и есть число над
                      строкой; «Total» отличается от неё ровно на штрафы
                      соперника, и когда они совпадают, разницы не видно --
                      это и есть матч без нарушений. */}
                  <span style={{ fontSize: 16, fontFamily: 'Archivo', color: C.ink, marginTop: 2 }}>
                    {[
                      row.matchTotal !== null ? `Total ${row.matchTotal}` : null,
                      row.auto !== null ? `Au ${row.auto}` : null,
                      row.teleop !== null ? `Te ${row.teleop}` : null,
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
