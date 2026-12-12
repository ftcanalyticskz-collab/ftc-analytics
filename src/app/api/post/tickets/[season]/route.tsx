import { ImageResponse } from 'next/og';
import { getTickets, ALL_REGIONS, isTicketStage, type TicketStage } from '@/lib/tickets';
import { regionName } from '@/lib/regions';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { weekNow } from '@/lib/seasonWeeks';
import {
  Avatar,
  C,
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
 * Кто уже забронировал место дальше, картинкой, 1080x1350.
 *
 * Билет -- факт по турниру, а не по сезону: как только слот занят, место не
 * вернуть, даже если турнир ещё впереди у кого-то другого. Строки сгруппированы
 * по турниру, который их раздал -- так видно не только список фамилий, но и
 * откуда взялось каждое место.
 *
 * `?region=` -- код региона (`KZ`, `UnitedStates`...), по умолчанию весь мир.
 * `?stage=` -- `nationals` или `worlds`, по умолчанию `nationals`: для
 * большинства стран это и есть следующая ступень, а Worlds -- только для тех,
 * кто уже прошёл её же через `?stage=worlds`.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Семь строк, не четырнадцать -- при группах по турниру с заголовками между
 * ними четырнадцать плашек не влезали в кадр и заезжали на подвал (замечено
 * на реальных данных Казахстана: 22 занятых места, три турнира). Подвал и
 * подпись должны остаться видны при любом числе турниров в выборке.
 */
const MAX_ROWS = 7;

const STAGE_LABEL: Record<TicketStage, string> = {
  nationals: 'the National Championship',
  worlds: 'the FIRST Championship',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string }> },
) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;
  const region = url.searchParams.get('region') ?? ALL_REGIONS;
  const stageParam = url.searchParams.get('stage') ?? 'nationals';
  const stage: TicketStage = isTicketStage(stageParam) ? stageParam : 'nationals';

  const [fonts, table] = await Promise.all([recapFonts(), getTickets(season, region, stage)]);

  const secured = table.rows.filter((row) => row.teamNumber !== null);
  if (secured.length === 0) return new Response('No tickets yet', { status: 404 });

  // Свежее поверх старого, и только то, что реально влезает в кадр.
  const rows = [...secured]
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, MAX_ROWS);

  const avatars = await teamAvatars(
    rows.flatMap((row) => (row.teamNumber !== null ? [row.teamNumber] : [])),
    origin,
  );

  const worldwide = region === ALL_REGIONS;
  const code = worldwide ? null : countryCode(rows[0]?.country ?? region);
  const week = weekNow(season, new Date());
  const today = new Date().toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Группировка по турниру: соседние строки одного события идут под одним
  // заголовком, а не повторяют название турнира в каждой.
  const groups: { eventCode: string; eventName: string; date: string | null; rows: typeof rows }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.eventCode === row.eventCode) {
      last.rows.push(row);
    } else {
      groups.push({ eventCode: row.eventCode, eventName: row.eventName, date: row.date, rows: [row] });
    }
  }

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="World Event Analysis"
          week={week ? `WEEK ${week}` : 'SEASON'}
          date={today}
          flag={code ? `${origin}${flagSrc(code, 80)}` : undefined}
        />

        <div
          style={{
            display: 'flex',
            fontSize: 46,
            fontFamily: 'Archivo',
            color: C.onDark,
            lineHeight: 1.05,
            textTransform: 'uppercase',
            marginTop: 30,
          }}
        >
          {worldwide ? 'Booked for Houston' : `${regionName(region)} tickets secured`}
        </div>
        <div style={{ display: 'flex', fontSize: 22, color: C.onDarkMuted, marginTop: 10 }}>
          Road to {STAGE_LABEL[stage]} · {table.secured} of {table.slots} slots taken
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 24 }}>
          {groups.map((group) => (
            <div key={group.eventCode} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>
                  {cleanName(group.eventName, 36)}
                </span>
                <span style={{ fontSize: 19, color: C.faint }}>{shortDate(group.date)}</span>
              </div>

              {group.rows.map((row) => (
                <Pill key={`${group.eventCode}-${row.slot}`}>
                  <span
                    style={{
                      display: 'flex',
                      width: 34,
                      justifyContent: 'center',
                      fontSize: 24,
                      fontFamily: 'Archivo',
                      color: C.faint,
                    }}
                  >
                    {row.slot}
                  </span>
                  <Avatar src={row.teamNumber ? avatars.get(row.teamNumber) : undefined} size={46} />
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 11, flex: 1, overflow: 'hidden' }}>
                    <span style={{ fontSize: 29, fontFamily: 'Archivo', color: C.muted }}>{row.teamNumber}</span>
                    <span style={{ fontSize: 29, fontFamily: 'Archivo', color: C.ink }}>
                      {cleanName(row.teamName, 24)}
                    </span>
                  </div>
                </Pill>
              ))}
            </div>
          ))}
        </div>

        <PostFooter note={`Data as of ${today} · more slots fill in as events finish`} />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
