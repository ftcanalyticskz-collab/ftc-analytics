import { ImageResponse } from 'next/og';
import { getEventPage } from '@/lib/event';
import { advancePoints } from '@/lib/advancePoints';
import { teamsAlreadyAdvanced } from '@/lib/advancedAlready';
import { getEventOverride, type EventOverride } from '@/lib/adminStore';
import { allianceRole, awardMeta } from '@/lib/awards';
import { eventTypeLabel, advancesTo } from '@/lib/eventTypes';
import { countryCode, flagSrc } from '@/lib/flags';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, dateRange, num, shortDate, POST_W, POST_H } from '@/lib/postChrome';

/**
 * Итоги турнира картинкой, 1080x1350 -- тот же макет, что открывается на
 * самой странице турнира кнопкой «Wrapped» (`EventRecapPanel.tsx`), только
 * запечённый в PNG для пересылки. Раньше у картинки была своя, отдельная от
 * экрана палитра (тёмно-бордовое звёздное небо, общее для всех картинок
 * соцсетей из `postChrome.tsx`) -- после переделки экрана под плоскую тёмную
 * тему с огненно-красным и золотом это стало выглядеть как два разных
 * продукта. Здесь -- своя копия палитры и примитивов (не общие из
 * `postChrome.tsx`): они завязаны на старое бордовое небо, и трогать их
 * означало бы перекрасить ещё восемь других картинок постов, которым это
 * небо как раз нужно.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const D = {
  bg: '#0d0d0d',
  card: '#171717',
  line: '#2c2c2c',
  ink: '#ededed',
  muted: '#a3a3a3',
  faint: '#8a8a8a',
  red: '#ff2a1f',
  gold: '#e0b84a',
} as const;

/** Сколько строк в каждой таблице -- держит картинку в пределах 1350px. */
const ADVANCE_ROWS = 7;
const TOP_OPR_ROWS = 4;

/** Листок календаря -- тот же рисунок, что у недельных постов, но в палитре D. */
function CalendarGlyph({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <rect x="4" y="9" width="40" height="35" rx="5" fill={D.ink} />
      <rect x="11" y="3" width="6" height="11" rx="3" fill={D.ink} />
      <rect x="31" y="3" width="6" height="11" rx="3" fill={D.ink} />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect key={`${row}-${col}`} x={9 + col * 8.2} y={23 + row * 6.6} width={5} height={4} rx={1} fill={D.bg} />
        )),
      )}
    </svg>
  );
}

function Col({
  width,
  align = 'right',
  children,
}: {
  width: number;
  align?: 'left' | 'right';
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width,
        minWidth: width,
        maxWidth: width,
        flexShrink: 0,
        overflow: 'hidden',
        alignItems: align === 'right' ? 'flex-end' : 'flex-start',
      }}
    >
      {children}
    </div>
  );
}

/**
 * Раньше в каждой числовой колонке под цифрой ещё стояла мелкая подпись
 * («Rank 8», «Judges' Choice»): на экране, где колонка резиновая, это
 * помещается, а в этой картинке колонки фиксированной ширины -- широкая
 * подпись перелезает за свою колонку и ложится на соседнюю. Поэтому здесь
 * колонка -- голое число, а весь разбор одной строкой лежит под именем
 * команды, как было в прежней версии этой картинки.
 */
function Value({ value, color = D.ink }: { value: string; color?: string }) {
  return <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color, lineHeight: 1.1 }}>{value}</span>;
}

function TeamCell({
  teamNumber,
  name,
  avatar,
  numberColor = D.red,
  grow = true,
  breakdown,
}: {
  teamNumber: number;
  name: string;
  avatar: string | undefined;
  numberColor?: string;
  /**
   * `flex: 1` растягивает ячейку вдоль остатка строки -- то, что нужно в
   * таблицах. В карточке альянса строки стоят друг под другом (`flexDirection:
   * column`), и там же `flex: 1` растягивает ячейку по высоте, а не по
   * ширине: несколько таких ячеек делят высоту карточки поровну и наезжают
   * друг на друга. Там нужна просто собственная высота.
   */
  grow?: boolean;
  /** Разбор очков одной строкой под именем -- только для таблицы продвижения. */
  breakdown?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, ...(grow ? { flex: 1 } : {}), overflow: 'hidden' }}>
      {avatar ? (
        <img src={avatar} width={36} height={36} style={{ width: 36, height: 36, borderRadius: 36, objectFit: 'cover', border: `2px solid ${D.line}` }} />
      ) : (
        <div style={{ display: 'flex', width: 36, height: 36 }} />
      )}
      <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: numberColor, lineHeight: 1.1 }}>
        {teamNumber}
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <span style={{ display: 'flex', fontSize: 17, color: D.ink, lineHeight: 1.2, overflow: 'hidden' }}>
          {name}
        </span>
        {breakdown && (
          <span style={{ display: 'flex', fontSize: 13, color: D.faint, lineHeight: 1.3, overflow: 'hidden' }}>
            {breakdown}
          </span>
        )}
      </div>
    </div>
  );
}

function PlaceCircle({ place, hero }: { place: number; hero: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 34,
        height: 34,
        borderRadius: 34,
        background: hero ? D.ink : '#242424',
        color: hero ? '#1a1200' : D.muted,
        fontSize: 17,
        fontFamily: 'Archivo',
      }}
    >
      {place}
    </div>
  );
}

/** Карточка альянса: лента-плашка победителя или ровная шапка финалиста. */
function AllianceCard({
  label,
  seed,
  teams,
  names,
  avatars,
  win,
}: {
  label: string;
  seed: number | null;
  teams: number[];
  names: Map<number, string | null>;
  avatars: Map<number, string | undefined>;
  win: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        gap: 10,
        padding: 16,
        borderRadius: 14,
        background: D.card,
        border: `1px solid ${D.line}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{
            display: 'flex',
            fontSize: 15,
            fontFamily: 'Archivo',
            letterSpacing: 1,
            color: D.muted,
            background: win ? 'linear-gradient(180deg,#5b8ef0,#2458c9)' : 'transparent',
            padding: win ? '4px 10px' : 0,
            borderRadius: 7,
          }}
        >
          {label}
        </span>
        {seed !== null && (
          <span style={{ display: 'flex', fontSize: 17, fontFamily: 'Archivo', color: D.red }}>
            {`Alliance ${seed}`}
          </span>
        )}
      </div>
      {teams.map((teamNumber) => (
        <TeamCell
          key={teamNumber}
          teamNumber={teamNumber}
          name={cleanName(names.get(teamNumber), 20)}
          avatar={avatars.get(teamNumber)}
          numberColor={win ? D.red : D.ink}
          grow={false}
        />
      ))}
    </div>
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string; code: string }> },
) {
  const { season: seasonParam, code } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season) || !code) return new Response('Bad request', { status: 400 });

  const origin = new URL(request.url).origin;
  const [fonts, page, override] = await Promise.all([
    recapFonts(),
    getEventPage(season, code),
    getEventOverride(code).catch((): EventOverride => ({})),
  ]);
  if (!page) return new Response('No such event', { status: 404 });

  /** Та же квота и тот же расчёт «уже прошли», что на странице турнира (page.tsx). */
  const slots = override.slots ?? 4;
  const alreadyAdvanced = await teamsAlreadyAdvanced(
    season,
    { code: page.event.code, start: page.event.startDate, state: page.event.state, country: page.event.country },
    slots,
  );

  const names = new Map(page.teams.map((row) => [row.teamNumber, row.name ?? null]));
  const teamByNumber = new Map(page.teams.map((row) => [row.teamNumber, row]));

  const winnerAwards = page.awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('W'));
  const finalistAwards = page.awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('F'));
  const winners = winnerAwards.map((award) => award.teamNumber);
  const finalists = finalistAwards.map((award) => award.teamNumber);
  const winnerSet = new Set(winners);
  const finalistSet = new Set(finalists);

  /** Номер альянса каждой команды -- для подписи «Alliance N». */
  const seedOf = new Map<number, number>();
  for (const alliance of page.alliances) {
    for (const team of [alliance.captain, ...alliance.picks, alliance.backup]) {
      if (typeof team === 'number' && !seedOf.has(team)) seedOf.set(team, alliance.number);
    }
  }

  /** Inspire 1-2-3: высшая награда FTC. */
  const inspire = page.awards
    .filter((award) => /inspire/i.test(award.name) && !award.person)
    .sort((a, b) => a.series - b.series)
    .slice(0, 3);

  /** Лучшая судейская награда команды, не альянсовая -- подпись к очкам за неё. */
  const awardLabelOf = new Map<number, string>();
  for (const award of page.awards) {
    if (allianceRole(award.name, award.series) || award.person) continue;
    if (!awardLabelOf.has(award.teamNumber)) {
      const place = award.series > 1 ? ` ${award.series}` : '';
      awardLabelOf.set(award.teamNumber, `${awardMeta(award.name).label.replace(/ Award$/, '')}${place}`);
    }
  }

  /**
   * Кандидаты режутся по реальной квоте плюс тем, кто уже занял место раньше
   * -- тот же алгоритм, что в `EventRecapPanel.tsx` (живая панель турнира):
   * иначе картинка показывала бы ровно семь строк вне зависимости от квоты.
   */
  const fullQueue = advancePoints({
    awards: page.awards,
    alliances: page.alliances,
    matches: page.matches,
    ranking: page.teams.map((row) => ({ teamNumber: row.teamNumber, rank: row.rank, avgScore: row.avgScore })),
  });
  const queue = fullQueue
    .filter((row) => !alreadyAdvanced.has(row.teamNumber))
    .slice(0, Math.min(slots, ADVANCE_ROWS));

  const topOpr = page.teams
    .filter((row) => row.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))
    .slice(0, TOP_OPR_ROWS);

  const quals = page.matches.filter((m) => m.played && m.level === 'qualification').length;
  const playoffs = page.matches.filter((m) => m.played && (m.level === 'playoff' || m.level === 'final')).length;
  const played = page.teams.filter((row) => row.matchesPlayed > 0).length || page.statistics.teamCount;

  const avatars = await teamAvatars(
    [
      ...winners,
      ...finalists,
      ...inspire.map((row) => row.teamNumber),
      ...queue.map((row) => row.teamNumber),
      ...topOpr.map((row) => row.teamNumber),
    ],
    origin,
  );

  const game = seasonInfo(season);
  const cc = countryCode(page.event.country);
  const where = [page.event.city, page.event.country].filter(Boolean).join(', ');
  const dates = dateRange(page.event.startDate ?? null, page.event.endDate ?? null);
  const week = weekOf(season, page.event.startDate);

  const COL = { num: 80, qual: 55, alliance: 75, playoff: 70, award: 55, total: 85 };

  const filename = `ftc-${code}-${season}.png`;
  return new ImageResponse(
    (
      <div
        style={{
          width: POST_W,
          height: POST_H,
          display: 'flex',
          flexDirection: 'column',
          background: D.bg,
          padding: '40px 44px 36px',
          fontFamily: 'PT Sans',
          color: D.ink,
        }}
      >
        {/* Шапка: знак и знак сезона слева, «WRAPPED»-рубрика и название турнира справа. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ display: 'flex', fontSize: 26, fontFamily: 'Archivo' }}>
              <span style={{ color: D.ink }}>FTC</span>
              <span style={{ color: D.red }}>Analytics</span>
            </span>
            <img src={`${origin}${game.logo}`} width={64} height={64} style={{ width: 64, height: 64, borderRadius: 10 }} />
          </div>

          {week !== null && page.event.startDate && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <CalendarGlyph />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: D.ink, lineHeight: 1.15 }}>
                  Week <span style={{ color: D.red }}>{week}</span>
                </span>
                <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.muted, lineHeight: 1.15 }}>
                  {shortDate(page.event.startDate)}
                </span>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, maxWidth: 560 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontFamily: 'Archivo', letterSpacing: 2, color: D.ink }}>
              <span style={{ display: 'flex', width: 8, height: 8, borderRadius: 2, background: D.red }} />
              WRAPPED
            </span>
            <span style={{ display: 'flex', fontSize: 36, fontFamily: 'Archivo', color: D.ink, lineHeight: 1.1 }}>
              {cleanName(page.event.name, 26)}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 19, color: D.ink }}>
              <span style={{ display: 'flex' }}>{where}</span>
              {cc && <img src={`${origin}${flagSrc(cc, 40)}`} width={28} height={21} style={{ borderRadius: 3 }} />}
              {page.event.type && <span style={{ display: 'flex' }}>· {eventTypeLabel(page.event.type)}</span>}
              <span style={{ display: 'flex' }}>· {dates}</span>
            </div>
            <span style={{ display: 'flex', fontSize: 17, color: D.ink }}>
              {`${played} teams · ${quals} qual matches${playoffs > 0 ? ` · ${playoffs} playoff matches` : ''}`}
            </span>
          </div>
        </div>

        {inspire.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              rowGap: 10,
              columnGap: 24,
              marginTop: 20,
              padding: '14px 18px',
              borderRadius: 14,
              background: D.card,
              border: `1px solid ${D.line}`,
            }}
          >
            {inspire.map((award, index) => (
              <div key={award.teamNumber} style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
                <span
                  style={{
                    display: 'flex',
                    fontSize: 15,
                    fontFamily: 'Archivo',
                    color: index === 0 ? '#1a1200' : D.muted,
                    background: index === 0 ? 'linear-gradient(180deg,#f2a93c,#dd7e18)' : '#242424',
                    padding: '5px 10px',
                    borderRadius: 7,
                  }}
                >
                  {index === 0 ? 'INSPIRE' : index === 1 ? '2ND' : '3RD'}
                </span>
                <TeamCell teamNumber={award.teamNumber} name={cleanName(names.get(award.teamNumber), 16)} avatar={avatars.get(award.teamNumber)} numberColor={D.ink} grow={false} />
              </div>
            ))}
          </div>
        )}

        {(winners.length > 0 || finalists.length > 0) && (
          <div style={{ display: 'flex', gap: 14, marginTop: 14 }}>
            {winners.length > 0 && (
              <AllianceCard label="WINNING ALLIANCE" seed={seedOf.get(winners[0]) ?? null} teams={winners} names={names} avatars={avatars} win />
            )}
            {finalists.length > 0 && (
              <AllianceCard label="FINALIST ALLIANCE" seed={seedOf.get(finalists[0]) ?? null} teams={finalists} names={names} avatars={avatars} win={false} />
            )}
          </div>
        )}

        {queue.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 20 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
              <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: D.ink }}>Advance</span>
              {advancesTo(page.event.type, cc) && (
                <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.faint }}>
                  → {advancesTo(page.event.type, cc)}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', fontSize: 12, fontFamily: 'Archivo', letterSpacing: 0.4, color: D.faint, paddingLeft: 44, gap: 8 }}>
              <div style={{ display: 'flex', flex: 1 }}>TEAM</div>
              <Col width={COL.num}>NPOPR</Col>
              <Col width={COL.qual}>QUAL</Col>
              <Col width={COL.alliance}>ALLIANCE</Col>
              <Col width={COL.playoff}>PLAYOFF</Col>
              <Col width={COL.award}>AWARD</Col>
              <Col width={COL.total}>TOTAL</Col>
            </div>
            {queue.map((row, index) => {
              const seed = seedOf.get(row.teamNumber) ?? null;
              const playoffLabel = winnerSet.has(row.teamNumber) ? 'Winner' : finalistSet.has(row.teamNumber) ? 'Finalist' : '';
              const already = alreadyAdvanced.has(row.teamNumber);
              const breakdown = [
                row.qualRank ? `Rank ${row.qualRank}` : null,
                seed !== null ? `Alliance ${seed}` : null,
                playoffLabel || null,
                awardLabelOf.get(row.teamNumber) ?? null,
                already ? 'already advanced' : null,
              ]
                .filter(Boolean)
                .join('  ·  ');
              return (
                <div
                  key={row.teamNumber}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 0',
                    borderTop: `1px solid ${D.line}`,
                    opacity: already ? 0.55 : 1,
                  }}
                >
                  <div style={{ display: 'flex', width: 44 }}>
                    <PlaceCircle place={index + 1} hero={index === 0} />
                  </div>
                  <TeamCell
                    teamNumber={row.teamNumber}
                    name={cleanName(names.get(row.teamNumber), 20)}
                    avatar={avatars.get(row.teamNumber)}
                    breakdown={breakdown}
                  />
                  <Col width={COL.num}>
                    <Value value={num(teamByNumber.get(row.teamNumber)?.opr ?? null, 1)} />
                  </Col>
                  <Col width={COL.qual}>
                    <Value value={String(row.qual)} />
                  </Col>
                  <Col width={COL.alliance}>
                    <Value value={row.alliance !== null ? String(row.alliance) : '--'} />
                  </Col>
                  <Col width={COL.playoff}>
                    <Value value={String(row.playoff)} />
                  </Col>
                  <Col width={COL.award}>
                    <Value value={String(row.award)} />
                  </Col>
                  <Col width={COL.total}>
                    <span style={{ display: 'flex', fontSize: 30, fontFamily: 'Archivo', color: D.red }}>{row.total}</span>
                  </Col>
                </div>
              );
            })}
          </div>
        )}

        {topOpr.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 18 }}>
            <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: D.ink, marginBottom: 10 }}>Top npOPR at this event</span>
            {topOpr.map((row, index) => (
              <div
                key={row.teamNumber}
                style={{ display: 'flex', alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${D.line}` }}
              >
                <div style={{ display: 'flex', width: 44 }}>
                  <PlaceCircle place={index + 1} hero={index === 0} />
                </div>
                <TeamCell teamNumber={row.teamNumber} name={cleanName(names.get(row.teamNumber), 22)} avatar={avatars.get(row.teamNumber)} numberColor={D.ink} />
                <Col width={110}>
                  <span style={{ display: 'flex', fontSize: 26, fontFamily: 'Archivo', color: D.red }}>{num(row.opr, 1)}</span>
                </Col>
                <Col width={90}>
                  <span style={{ display: 'flex', fontSize: 18, color: D.ink }}>{num(row.autoOpr, 1)}</span>
                </Col>
                <Col width={90}>
                  <span style={{ display: 'flex', fontSize: 18, color: D.ink }}>{num(row.teleOpr, 1)}</span>
                </Col>
                <Col width={100}>
                  <span style={{ display: 'flex', fontSize: 18, color: D.ink }}>{`${row.wins}-${row.losses}${row.ties > 0 ? `-${row.ties}` : ''}`}</span>
                </Col>
                <Col width={90}>
                  <span style={{ display: 'flex', fontSize: 18, color: D.ink }}>{row.rank ? `#${row.rank}` : '--'}</span>
                </Col>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', paddingTop: 20 }}>
          <div style={{ display: 'flex', width: '100%', height: 2, background: D.line }} />
          <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: D.faint, marginTop: 16 }}>
            {'every FTC team and event at ftcanalytics.kz'}
          </span>
        </div>
      </div>
    ),
    {
      width: POST_W,
      height: POST_H,
      fonts,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    },
  );
}
