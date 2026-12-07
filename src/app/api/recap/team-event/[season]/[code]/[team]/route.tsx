import { ImageResponse } from 'next/og';
import { getTeamPage } from '@/lib/team';
import { getRegionStanding } from '@/lib/regionRank';
import { allianceRole, placementLabel } from '@/lib/awards';
import { countryCode, flagSrc } from '@/lib/flags';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, dateRange, num, POST_W, POST_H } from '@/lib/postChrome';
import type { TeamMatchView } from '@/lib/types';

/**
 * Разбор одного турнира команды картинкой -- тот же макет, что открывает
 * кнопка «Скачать PNG» под карточкой турнира на странице команды
 * (`EventRecap` в `TeamEventCard.tsx`). Отдельный от `/api/recap/[season]/[team]`
 * маршрут: тот отдаёт разбор сезона целиком для кнопки «Season Wrapped», и
 * раньше обе кнопки указывали на один и тот же адрес -- после переделки под
 * конкретный турнир это сломало бы скачивание в разборе сезона.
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
  win: '#22c55e',
  loss: '#ff2a1f',
} as const;

function tally(views: TeamMatchView[]) {
  return {
    wins: views.filter((v) => v.outcome === 'win').length,
    losses: views.filter((v) => v.outcome === 'loss').length,
    ties: views.filter((v) => v.outcome === 'tie').length,
  };
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function ourSide(view: TeamMatchView) {
  return view.alliance === 'red' ? view.match.red : view.match.blue;
}

function npOf(view: TeamMatchView): number | null {
  const side = ourSide(view);
  return side.totalNoPenalty ?? side.total;
}

function best(views: TeamMatchView[]): TeamMatchView | null {
  return (
    views
      .filter((v) => v.ourScore !== null)
      .sort((a, b) => (npOf(b) ?? 0) - (npOf(a) ?? 0))[0] ?? null
  );
}

function theirSide(view: TeamMatchView) {
  return view.alliance === 'red' ? view.match.blue : view.match.red;
}

function theirNpOf(view: TeamMatchView): number | null {
  const side = theirSide(view);
  return side.totalNoPenalty ?? side.total;
}

/** Партнёр и соперники одного матча, с именами из его собственного состава участников. */
function matchSides(view: TeamMatchView) {
  const nameOf = (teamNumber: number) => view.match.participants.find((p) => p.teamNumber === teamNumber)?.teamName ?? null;
  const partner = view.partners[0] !== undefined ? { teamNumber: view.partners[0], name: nameOf(view.partners[0]) } : null;
  const opponents = view.opponents.map((teamNumber) => ({ teamNumber, name: nameOf(teamNumber) }));
  return { partner, opponents };
}

function Pill({ outcome }: { outcome: 'win' | 'loss' | 'tie' | 'unplayed' }) {
  const bg = outcome === 'win' ? D.win : outcome === 'loss' ? D.loss : '#3a3a3a';
  const label = outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : outcome === 'tie' ? 'T' : '--';
  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        height: 40,
        borderRadius: 8,
        background: bg,
        color: outcome === 'unplayed' ? D.faint : '#0d0d0d',
        fontSize: 18,
        fontFamily: 'Archivo',
      }}
    >
      {label}
    </div>
  );
}

function Stat({ value, label, sub, color = D.ink }: { value: string; label: string; sub?: string | null; color?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <span style={{ display: 'flex', fontSize: 34, fontFamily: 'Archivo', color, lineHeight: 1.1 }}>{value}</span>
      <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
        {label}
      </span>
      {sub && (
        <span style={{ display: 'flex', fontSize: 13, color: D.muted, marginTop: 2 }}>{sub}</span>
      )}
    </div>
  );
}

function Block({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 18,
        borderRadius: 14,
        background: D.card,
        border: `1px solid ${D.line}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ display: 'flex', fontSize: 15, fontFamily: 'Archivo', letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
          {title}
        </span>
        {aside}
      </div>
      {children}
    </div>
  );
}

/** Колонка места: сумма сверху, большое место снизу -- как на наградном
 * референсе, а не место сверху и сумма мелко снизу, как было раньше. */
function RankCol({ label, rank, total }: { label: string; rank: number | null; total: number | null }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 130 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: D.muted }}>
        {label} <span style={{ display: 'flex', color: D.ink }}>{total ?? '--'}</span>
      </span>
      <span style={{ display: 'flex', fontSize: 28, fontFamily: 'Archivo', color: D.ink, marginTop: 2 }}>
        {rank ? `#${rank}` : '--'}
      </span>
      <span style={{ display: 'flex', fontSize: 11, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
        OPR rank
      </span>
    </div>
  );
}

/** Команда одной строкой: аватар, номер, имя -- для партнёров и соперников в разборе матча. */
function MiniTeam({ teamNumber, name, avatar }: { teamNumber: number; name: string | null; avatar: string | undefined }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      {avatar ? (
        <img src={avatar} width={22} height={22} style={{ width: 22, height: 22, borderRadius: 22, objectFit: 'cover' }} />
      ) : (
        <div style={{ display: 'flex', width: 22, height: 22 }} />
      )}
      <span style={{ display: 'flex', fontSize: 14, fontFamily: 'Archivo', color: D.ink }}>{teamNumber}</span>
      {name && <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>{cleanName(name, 16)}</span>}
    </div>
  );
}

/** Разбор одного матча: наш счёт слева, "с" партнёром, "против" соперников справа с их суммой. */
function MatchLine({
  label,
  score,
  partner,
  opponents,
  opponentScore,
  avatars,
}: {
  label: string;
  score: number | null;
  partner: { teamNumber: number; name: string | null } | null;
  opponents: { teamNumber: number; name: string | null }[];
  opponentScore: number | null;
  avatars: Map<number, string | undefined>;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ display: 'flex', fontSize: 13, color: D.faint, textTransform: 'uppercase', letterSpacing: 1 }}>
          {label}
        </span>
        <span style={{ display: 'flex', fontSize: 30, fontFamily: 'Archivo', color: D.red }}>{num(score, 0)}</span>
      </div>
      {partner && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ display: 'flex', fontSize: 12, color: D.faint }}>with</span>
          <MiniTeam teamNumber={partner.teamNumber} name={partner.name} avatar={avatars.get(partner.teamNumber)} />
        </div>
      )}
      {opponents.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ display: 'flex', fontSize: 12, color: D.faint }}>
            vs <span style={{ color: D.red, fontFamily: 'Archivo' }}>Total {num(opponentScore, 0)}</span>
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {opponents.map((team) => (
              <MiniTeam key={team.teamNumber} teamNumber={team.teamNumber} name={team.name} avatar={avatars.get(team.teamNumber)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Значок награды наградной лентой (SVG-полигон -- Satori не умеет clip-path):
 * вымпел с заострённым низом, как настоящие банеры на ftc-events.firstinspires.org. */
function AwardRibbon({ season, title, sub, color }: { season: number; title: string; sub: string; color: string }) {
  const w = 92;
  const h = 108;
  return (
    <div style={{ display: 'flex', width: w, height: h, position: 'relative' }}>
      <svg width={w} height={h} style={{ position: 'absolute', top: 0, left: 0 }}>
        <polygon points={`0,0 ${w},0 ${w},${h} ${w / 2},${h - 20} 0,${h}`} fill={color} />
      </svg>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: w,
          paddingTop: 10,
          position: 'relative',
        }}
      >
        <span style={{ display: 'flex', fontSize: 12, fontFamily: 'Archivo', color: '#0d0d0d' }}>{season}</span>
        <span
          style={{
            display: 'flex',
            marginTop: 2,
            fontSize: 11,
            fontFamily: 'Archivo',
            color: '#0d0d0d',
            textAlign: 'center',
            lineHeight: 1.15,
            textTransform: 'uppercase',
          }}
        >
          {title}
        </span>
        <span style={{ display: 'flex', marginTop: 3, fontSize: 9, color: '#0d0d0d', opacity: 0.75, textAlign: 'center', lineHeight: 1.2 }}>
          {sub}
        </span>
      </div>
    </div>
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string; code: string; team: string }> },
) {
  const { season: seasonParam, code, team: teamParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  const teamNumber = Number.parseInt(teamParam, 10);
  if (!Number.isInteger(season) || !Number.isInteger(teamNumber) || !code) {
    return new Response('Bad request', { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const [fonts, page] = await Promise.all([recapFonts(), getTeamPage(teamNumber, season)]);
  if (!page) return new Response('No such team', { status: 404 });

  const event = page.seasonMatches.find((entry) => entry.eventCode === code) ?? page.seasonMatches[0] ?? null;
  if (!event) return new Response('No event to recap', { status: 404 });

  const careerEvent = page.careerEvents.find(
    (entry) => entry.summary.code === event.eventCode && entry.summary.season === season,
  );
  const performance = careerEvent?.performance ?? null;
  const summary = careerEvent?.summary ?? null;
  const awards = page.awards.filter((award) => award.eventCode === event.eventCode && award.season === season);

  const quals = event.played.filter((v) => v.match.level === 'qualification');
  const playoffs = event.played.filter((v) => v.match.level !== 'qualification');
  const qualRecord = tally(quals);
  const playoffRecord = tally(playoffs);

  const avgQual = mean(quals.map((v) => v.ourScore).filter((v): v is number => v !== null));
  const avgPlayoff = mean(playoffs.map((v) => v.ourScore).filter((v): v is number => v !== null));
  const bestQual = best(quals);
  const bestPlayoff = best(playoffs);
  const bestQualSides = bestQual ? matchSides(bestQual) : null;
  const bestPlayoffSides = bestPlayoff ? matchSides(bestPlayoff) : null;
  const synergy = avgQual !== null && avgPlayoff !== null && avgQual > 0 ? avgPlayoff / avgQual : null;

  const partners = new Map<number, string | null>();
  for (const view of playoffs) {
    for (const partnerNumber of view.partners) {
      if (!partners.has(partnerNumber)) {
        partners.set(
          partnerNumber,
          view.match.participants.find((p) => p.teamNumber === partnerNumber)?.teamName ?? null,
        );
      }
    }
  }

  const oprRankText = (() => {
    const own = performance?.opr;
    if (own === null || own === undefined) return null;
    const field = Object.values(event.fieldOpr).filter((v) => Number.isFinite(v));
    if (field.length === 0) return null;
    const place = field.filter((v) => v > own).length + 1;
    return `#${place} / ${field.length}`;
  })();

  const tilt = performance?.scheduleTilt ?? null;
  const schedule =
    tilt !== null
      ? tilt >= 0.08
        ? { word: 'Tough', bg: 'rgb(255, 42, 31, 0.18)', ink: D.red }
        : tilt <= -0.08
          ? { word: 'Easy', bg: 'rgb(34, 197, 94, 0.18)', ink: D.win }
          : { word: 'Fair', bg: D.line, ink: D.muted }
      : null;

  const rankText = performance?.rank ? `${performance.rank}/${event.teamsAtEvent ?? '?'}` : '--';
  const champion = awards.some((a) => /winner/i.test(a.name));
  const finalist = awards.some((a) => /finalist/i.test(a.name));

  const iso = countryCode(page.profile.country);
  const countryRegion = iso === 'US' ? 'UnitedStates' : iso;
  const [country, region] = await Promise.all([
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber) : Promise.resolve({ rank: null, total: null }),
    countryRegion && page.profile.state
      ? getRegionStanding(season, countryRegion, teamNumber, page.profile.state)
      : Promise.resolve({ rank: null, total: null }),
  ]);

  const seasonBest = {
    opr: page.analytics.opr,
    autoOpr: page.analytics.autoOpr,
    teleOpr: page.analytics.teleOpr,
    bestMatch: page.records.highestScore,
    world: { rank: page.analytics.worldRank, total: page.analytics.rankedTeams },
    country: { name: page.profile.country, rank: country.rank, total: country.total },
    region: { name: page.profile.state, rank: region.rank, total: region.total },
  };
  const bestOprHere = performance?.opr !== null && performance?.opr !== undefined && performance.opr === seasonBest.opr;

  const avatarNumbers = [
    teamNumber,
    ...[...partners.keys()].slice(0, 3),
    ...(bestQualSides ? [bestQualSides.partner?.teamNumber, ...bestQualSides.opponents.map((o) => o.teamNumber)] : []),
    ...(bestPlayoffSides ? [bestPlayoffSides.partner?.teamNumber, ...bestPlayoffSides.opponents.map((o) => o.teamNumber)] : []),
  ].filter((n): n is number => typeof n === 'number');
  const avatars = await teamAvatars(avatarNumbers, origin);

  const game = seasonInfo(season);
  const flag = countryCode(page.profile.country);
  const where = [summary?.city, summary?.state, summary?.country].filter(Boolean).join(', ');
  const dates = summary?.startDate ? dateRange(summary.startDate, summary.endDate ?? summary.startDate) : null;
  const week = weekOf(season, summary?.startDate ?? null);

  /* Один турнир даёт куда меньше контента, чем разбор всего сезона -- в
   * фиксированном холсте POST_H (1350, под сезонные картинки с графиком
   * прогрессии) карточка повисала в чёрной пустоте одним куском внизу.
   * Сначала считаем, сколько реально нужно, потом берём ближайший из двух
   * стандартных для Instagram размеров (квадрат 1080×1080 или портрет
   * 1080×1350 -- их максимум без обрезки) и центрируем контент по высоте,
   * чтобы остаток распределился сверху и снизу, а не висел одним пятном. */
  let contentHeight = 96; // верх+низ паддинга
  contentHeight += 118; // шапка
  contentHeight += 18 + (bestOprHere ? 182 : 160); // Season best (теперь первым блоком)
  if (quals.length > 0) contentHeight += 14 + (bestQualSides ? 250 : 196);
  if (playoffs.length > 0) contentHeight += 14 + (bestPlayoffSides || awards.length > 0 ? 230 : 166);
  contentHeight += 18 + 66; // разделитель + подвал

  const height = contentHeight <= 1215 ? 1080 : POST_H;

  return new ImageResponse(
    (
      <div
        style={{
          width: POST_W,
          height,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: contentHeight < height ? 'center' : 'flex-start',
          background: D.bg,
          padding: '40px 44px 36px',
          fontFamily: 'PT Sans',
          color: D.ink,
        }}
      >
        {/* Шапка: команда и турнир. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20 }}>
          {avatars.get(teamNumber) ? (
            <img
              src={avatars.get(teamNumber)}
              width={92}
              height={92}
              style={{ width: 92, height: 92, borderRadius: 16, objectFit: 'cover', border: `1px solid ${D.line}` }}
            />
          ) : (
            <div style={{ display: 'flex', width: 92, height: 92, borderRadius: 16, background: D.card, border: `1px solid ${D.line}` }} />
          )}

          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 2, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span style={{ display: 'flex', fontSize: 50, fontFamily: 'Archivo', color: D.red, lineHeight: 1 }}>
                {teamNumber}
              </span>
              {flag && <img src={`${origin}${flagSrc(flag, 40)}`} width={28} height={21} style={{ borderRadius: 3 }} />}
              {page.profile.state && <span style={{ display: 'flex', fontSize: 18, color: D.muted }}>{page.profile.state}</span>}
            </div>
            <span style={{ display: 'flex', fontSize: 28, fontFamily: 'Archivo', lineHeight: 1.1 }}>
              {page.profile.name}
            </span>
            <span style={{ display: 'flex', fontSize: 18, color: D.muted }}>{cleanName(summary?.name ?? event.eventName, 40)}</span>
            {(where || dates || week !== null) && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: D.faint }}>
                <span style={{ display: 'flex' }}>{[where, dates].filter(Boolean).join(' · ')}</span>
                {week !== null && (
                  <span style={{ display: 'flex', fontFamily: 'Archivo', fontSize: 12, padding: '2px 6px', borderRadius: 4, background: D.card, color: D.faint }}>
                    W{week}
                  </span>
                )}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo' }}>
              <span style={{ color: D.ink }}>FTC</span>
              <span style={{ color: D.red }}>Analytics</span>
            </span>
            <img src={`${origin}${game.logo}`} width={56} height={56} style={{ width: 56, height: 56, borderRadius: 10 }} />
          </div>
        </div>

        {/* Лучшее за сезон -- первым блоком, как на референсе: сначала "что команда
            уже показала в сезоне", потом разбор именно этого турнира. */}
        <div style={{ display: 'flex', marginTop: 18 }}>
          <Block
            title="Season best OPR/match"
            aside={<span style={{ display: 'flex', fontSize: 13, color: D.faint }}>so far</span>}
          >
            {bestOprHere && (
              <span style={{ display: 'flex', fontSize: 14, color: D.muted }}>Best OPR happened at this event</span>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ display: 'flex', fontSize: 44, fontFamily: 'Archivo', color: D.red, lineHeight: 1 }}>
                  {num(seasonBest.opr, 0)}
                </span>
                <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>npOPR</span>
              </div>
              <div style={{ display: 'flex', gap: 24 }}>
                <RankCol label="World" rank={seasonBest.world.rank} total={seasonBest.world.total} />
                <RankCol label={seasonBest.country.name ?? 'Country'} rank={seasonBest.country.rank} total={seasonBest.country.total} />
                <RankCol label={seasonBest.region.name ?? 'Region'} rank={seasonBest.region.rank} total={seasonBest.region.total} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(seasonBest.autoOpr, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>auOPR</span>
              </span>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(seasonBest.teleOpr, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>teOPR</span>
              </span>
              {seasonBest.bestMatch !== null && (
                <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                  {num(seasonBest.bestMatch, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>highest match</span>
                </span>
              )}
            </div>
          </Block>
        </div>

        {/* Квалификация. */}
        {quals.length > 0 && (
          <div style={{ display: 'flex', marginTop: 14 }}>
            <Block
              title="Qualification"
              aside={
                <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.ink }}>
                  {`${qualRecord.wins}-${qualRecord.losses}-${qualRecord.ties}`}
                </span>
              }
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {quals.map((v) => (
                  <Pill key={v.match.key} outcome={v.outcome === 'unplayed' ? 'unplayed' : v.outcome} />
                ))}
              </div>

              <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap' }}>
                <Stat value={rankText} label="RP Rank" sub={performance ? `avg RP ${num(performance.rankingPoints, 2)}` : null} />
                <Stat value={num(performance?.opr ?? null, 0)} label="npOPR" color={D.red} sub={oprRankText ? `${oprRankText}` : null} />
                <Stat value={num(performance?.autoOpr ?? null, 0)} label="auOPR" />
                <Stat value={num(performance?.teleOpr ?? null, 0)} label="teOPR" />
                {schedule && (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
                      Schedule
                    </span>
                    <span
                      style={{
                        display: 'flex',
                        marginTop: 4,
                        padding: '4px 12px',
                        borderRadius: 999,
                        fontSize: 15,
                        fontFamily: 'Archivo',
                        background: schedule.bg,
                        color: schedule.ink,
                      }}
                    >
                      {schedule.word}
                    </span>
                  </div>
                )}
              </div>

              {bestQual && bestQualSides && (
                <MatchLine
                  label={`Best qual match Q${bestQual.match.matchNumber}`}
                  score={npOf(bestQual)}
                  partner={bestQualSides.partner}
                  opponents={bestQualSides.opponents}
                  opponentScore={theirNpOf(bestQual)}
                  avatars={avatars}
                />
              )}
            </Block>
          </div>
        )}

        {/* Плей-офф. */}
        {playoffs.length > 0 && (
          <div style={{ display: 'flex', marginTop: 14 }}>
            <Block
              title="Playoff"
              aside={
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {champion && (
                    <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: '#1a1200', background: D.gold, padding: '3px 9px', borderRadius: 999 }}>
                      CHAMPION
                    </span>
                  )}
                  {!champion && finalist && (
                    <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.muted, background: D.line, padding: '3px 9px', borderRadius: 999 }}>
                      FINALIST
                    </span>
                  )}
                  <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.ink }}>
                    {`${playoffRecord.wins}-${playoffRecord.losses}-${playoffRecord.ties}`}
                  </span>
                </div>
              }
            >
              <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap' }}>
                <Stat value={num(avgPlayoff, 0)} label="Avg score" sub={`${playoffs.length} matches`} />
                {synergy !== null && <Stat value={`${num(synergy, 2)}×`} label="Synergy" color={D.red} />}
                {partners.size > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
                      Partners
                    </span>
                    <div style={{ display: 'flex', gap: 12 }}>
                      {[...partners.entries()].slice(0, 3).map(([number, name]) => (
                        <span key={number} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.ink }}>{number}</span>
                          <span style={{ display: 'flex', fontSize: 14, color: D.muted }}>{cleanName(name, 14)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                {bestPlayoff && bestPlayoffSides ? (
                  <MatchLine
                    label={`Best match ${bestPlayoff.match.label}`}
                    score={npOf(bestPlayoff)}
                    partner={bestPlayoffSides.partner}
                    opponents={bestPlayoffSides.opponents}
                    opponentScore={theirNpOf(bestPlayoff)}
                    avatars={avatars}
                  />
                ) : (
                  <div />
                )}

                {awards.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <span style={{ display: 'flex', fontSize: 12, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
                      Awards
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {awards.map((award) => {
                        const role = allianceRole(award.name, award.placement);
                        const isInspire = /inspire/i.test(award.name);
                        if (isInspire) {
                          const place = placementLabel(award.name, award.placement);
                          return (
                            <AwardRibbon
                              key={`${award.name}-${award.placement}`}
                              season={season}
                              title="Inspire"
                              sub={place ? `${place} place` : 'Winner'}
                              color={D.gold}
                            />
                          );
                        }
                        return (
                          <span
                            key={`${award.name}-${award.placement}`}
                            style={{
                              display: 'flex',
                              alignSelf: 'flex-start',
                              fontSize: 13,
                              fontFamily: 'Archivo',
                              color: role ? '#0d0d0d' : D.ink,
                              background: role ? '#3b82f6' : D.card,
                              border: role ? 'none' : `1px solid ${D.line}`,
                              padding: '5px 10px',
                              borderRadius: 999,
                            }}
                          >
                            {role ? role.code : award.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </Block>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', paddingTop: 18 }}>
          <div style={{ display: 'flex', width: '100%', height: 2, background: D.line }} />
          <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.faint, marginTop: 14 }}>
            every FTC team and event at ftcanalytics.kz
          </span>
        </div>
      </div>
    ),
    { width: POST_W, height, fonts, headers: { 'Cache-Control': 'no-store' } },
  );
}
