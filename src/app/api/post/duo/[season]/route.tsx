import { ImageResponse } from 'next/og';
import { bestDuos } from '@/lib/bestDuo';
import { flagSrc } from '@/lib/flags';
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
 * Лучшая пара сезона в каждом регионе, картинкой 1080x1350.
 *
 * Пост отвечает не на «кто сильнее всех», а на «какой альянс дал максимум», и
 * это разные вопросы. Рейтинг OPR меряет команду в отрыве от напарника --
 * величина честная, но в игре её не бывает: на поле всегда двое. Здесь
 * величина та, что реально случилась в одном матче.
 *
 * Строка на регион, а не на матч: иначе весь список заняли бы пять матчей
 * одного сильного турнира, и пост перестал бы быть про мир.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROWS = 10;

/**
 * Флаги региона: страна, а у США ещё и штат.
 *
 * Код региона у провайдера -- это либо ISO страны (`KZ`, `BR`), либо `US` плюс
 * сокращение штата с необязательным хвостом про округ: `USMI`, `USTXCE`,
 * `USNYLI`, `USMOKS`. Хвост для флага не значит ничего -- он делит штат на
 * части, а флаг у них один.
 */
function regionFlags(region: string): string[] {
  const us = /^US([A-Z]{2})/.exec(region);
  if (us) return ['US', `US-${us[1]}`];
  return /^[A-Z]{2}$/.test(region) ? [region] : [];
}

/** `USMI` -> `US/MI`, `KZ` -> `KZ`. Так регион подписан на бланке. */
function regionLabel(region: string): string {
  const us = /^US([A-Z]{2})/.exec(region);
  return us ? `US/${us[1]}` : region;
}

export async function GET(request: Request, { params }: { params: Promise<{ season: string }> }) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;
  /** Страница карусели: десять строк на слайд, как в остальных постах. */
  const slide = Math.max(1, Math.min(3, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1));

  const [fonts, all] = await Promise.all([recapFonts(), bestDuos(season, ROWS * 3).catch(() => [])]);

  const rows = all.slice((slide - 1) * ROWS, slide * ROWS);
  if (rows.length === 0) return new Response('No alliance scores yet', { status: 404 });

  const avatars = await teamAvatars(
    rows.flatMap((row) => row.teams.map((team) => team.teamNumber)),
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

  // Полоса меряется от лучшего в мире, а не от лучшего на слайде: иначе на
  // втором слайде одиннадцатая пара выглядела бы такой же, как первая.
  const best = all[0]?.np ?? 1;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="Global Best Duo"
          accent="by Region"
          week={week ? `Week ${week}` : 'Season'}
          date={dated}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 18 }}>
          {rows.map((row, index) => (
            <Pill key={row.region}>
              <Place n={(slide - 1) * ROWS + index + 1} />

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 76 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  {regionFlags(row.region).map((code) => (
                    <img
                      key={code}
                      src={`${origin}${flagSrc(code, 80)}`}
                      width={32}
                      height={24}
                      style={{ width: 32, height: 24, borderRadius: 3, objectFit: 'cover' }}
                    />
                  ))}
                </div>
                <span style={{ fontSize: 17, fontFamily: 'Archivo', color: C.muted, marginTop: 2 }}>
                  {regionLabel(row.region)}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                {row.teams.slice(0, 2).map((team) => (
                  <Avatar
                    key={team.teamNumber}
                    src={avatars.get(team.teamNumber)}
                    tag={teamTag(team.name, team.teamNumber)}
                    size={46}
                  />
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                {row.teams.slice(0, 2).map((team) => (
                  <div key={team.teamNumber} style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
                    <span style={{ fontSize: 25, fontFamily: 'Archivo', color: C.red }}>{team.teamNumber}</span>
                    <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(team.name, 21)}
                    </span>
                  </div>
                ))}
                <span style={{ fontSize: 17, color: C.muted, marginTop: 1 }}>
                  {[cleanName(row.eventName, 34), shortDate(row.eventStart)].filter(Boolean).join(' • ')}
                </span>
              </div>

              {/* Стрелка держит своё место всегда, даже пустая: иначе строки
                  со свежим результатом съезжают относительно остальных. */}
              <div style={{ display: 'flex', width: 28, justifyContent: 'center' }}>
                {isFresh(row.eventStart, 7, today) && <FreshArrow size={26} />}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <Score
                  value={String(Math.round(row.np))}
                  unit="npPts"
                  share={best > 0 ? row.np / best : 0}
                  width={270}
                  numberWidth={128}
                />
                {/* Из чего сложился счёт: со штрафами, автоном и управляемый
                    период. Один npPts говорит «сколько», эти три -- «как». */}
                <span style={{ fontSize: 15, fontFamily: 'Archivo', color: C.ink, marginTop: 2 }}>
                  {[
                    row.total !== null ? `Total ${Math.round(row.total)}` : null,
                    row.auto !== null ? `Au ${Math.round(row.auto)}` : null,
                    row.teleop !== null ? `Te ${Math.round(row.teleop)}` : null,
                  ]
                    .filter(Boolean)
                    .join('  •  ')}
                </span>
              </div>
            </Pill>
          ))}
        </div>

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
