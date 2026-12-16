import { ImageResponse } from 'next/og';
import { getTeamPage } from '@/lib/team';
import { getSeasonRecap } from '@/lib/seasonRecap';
import { getEventPage } from '@/lib/event';
import { getRegionStanding } from '@/lib/regionRank';
import { allianceRole, placementLabel } from '@/lib/awards';
import { countryCode, flagSrc } from '@/lib/flags';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, dateRange, num } from '@/lib/postChrome';
import type { TeamMatchView } from '@/lib/types';

interface MiniTeamData {
  teamNumber: number;
  name: string | null;
  avatar: string | null;
}

interface RankColData {
  label: string;
  total: number | null;
  rank: number | null;
}

interface MatchLineData {
  label: string;
  score: number | null;
  partner: MiniTeamData | null;
  opponents: MiniTeamData[];
  opponentScore: number | null;
}

/**
 * Разбор одного турнира команды картинкой -- тот же макет, что открывает
 * кнопка «Скачать PNG» под карточкой турнира на странице команды
 * (`EventRecap` в `TeamEventCard.tsx`). Рендерится Satori (`next/og`), как
 * два других recap-PNG: headless Chromium (прежний рендер через
 * `htmlCardRender.ts`) требовал системных библиотек, которых не было в
 * серверлес-окружении Vercel -- см. git-историю этого файла.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Палитра один в один с живой карточкой Season Wrapped
// (`SeasonRecapCard.tsx`, переменные из `globals.css`): акцент -- приглушённый
// сине-серый `--c-crimson-text`, а не кричащий красный, как было тут раньше.
const D = {
  bg: '#0d0d0d',
  card: '#171717',
  line: '#2c2c2c',
  ink: '#ededed',
  muted: '#a3a3a3',
  faint: '#8a8a8a',
  accent: '#809095',
  loss: '#b91c1c',
  win: '#34d399',
} as const;

const CARD_W = 940;

const compact = (value: number | null): string => {
  if (value === null) return '--';
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(value);
};

function MiniTeam({ team, size = 28 }: { team: MiniTeamData; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {team.avatar ? (
        <img src={team.avatar} width={size} height={size} style={{ width: size, height: size, borderRadius: Math.round(size / 4), objectFit: 'cover' }} />
      ) : (
        <div style={{ display: 'flex', width: size, height: size, flexShrink: 0 }} />
      )}
      <span style={{ display: 'flex', fontSize: 15, color: D.ink, fontWeight: 800 }}>{team.teamNumber}</span>
      {team.name && <span style={{ display: 'flex', fontSize: 15, color: D.muted, fontWeight: 500 }}>{cleanName(team.name, 18)}</span>}
    </div>
  );
}

function GlobeIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={D.faint} strokeWidth={1.6}>
      <circle cx={12} cy={12} r={9} />
      <ellipse cx={12} cy={12} rx={4} ry={9} />
      <line x1={3} y1={12} x2={21} y2={12} />
    </svg>
  );
}

function RankColumn({ data, icon, autoTele, first }: { data: RankColData; icon?: React.ReactNode; autoTele: [number | null, number | null]; first: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        flex: 1,
        padding: '0 8px',
        borderLeft: first ? 'none' : `1px solid ${D.line}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 800, color: D.muted }}>
        {icon}
        <span style={{ display: 'flex' }}>{data.label}</span>
        <span style={{ display: 'flex', color: '#666', fontWeight: 500 }}>{compact(data.total)}</span>
      </div>
      <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.ink, marginTop: 10 }}>{data.rank ? `#${data.rank}` : '--'}</span>
      <span style={{ display: 'flex', fontSize: 11, color: '#555', fontWeight: 600, marginTop: 2 }}>OPR rank</span>
    </div>
  );
}

function AutoTeleColumn({ autoTele }: { autoTele: [number | null, number | null] }) {
  const [auto, tele] = autoTele;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
      <span style={{ display: 'flex', fontSize: 15, fontWeight: 700, color: D.muted }}>
        {auto ? `#${auto}` : '--'} / {tele ? `#${tele}` : '--'}
      </span>
      <span style={{ display: 'flex', fontSize: 11, color: '#555', fontWeight: 600, marginTop: 2 }}>auOPR / teOPR rank</span>
    </div>
  );
}

function PillRow({ outcomes }: { outcomes: { outcome: 'win' | 'loss' | 'tie' | 'unplayed' }[] }) {
  return (
    <div style={{ display: 'flex', gap: 7, marginBottom: 18 }}>
      {outcomes.map(({ outcome }, i) => {
        const bg = outcome === 'win' ? D.win : outcome === 'loss' ? D.loss : '#3a3a3a';
        const ink = outcome === 'win' ? '#06281c' : outcome === 'loss' ? '#2a0a08' : D.muted;
        const label = outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : outcome === 'tie' ? 'T' : '--';
        return (
          <div key={i} style={{ display: 'flex', flex: 1, height: 30, background: bg, color: ink, borderRadius: 7, alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>
            {label}
          </div>
        );
      })}
    </div>
  );
}

function MatchLine({ m }: { m: MatchLineData }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%', alignItems: 'flex-start', gap: 32 }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ display: 'flex', fontSize: 14, color: D.faint, fontWeight: 600 }}>{m.label}</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
          <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.accent }}>{num(m.score, 0)}</span>
          <span style={{ display: 'flex', fontSize: 14, color: D.faint, fontWeight: 700 }}>npPts</span>
        </div>
      </div>
      {m.partner && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ display: 'flex', fontSize: 13, color: '#666', fontWeight: 600 }}>with</span>
          <div style={{ display: 'flex', marginTop: 6 }}>
            <MiniTeam team={m.partner} />
          </div>
        </div>
      )}
      {m.opponents.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <span style={{ display: 'flex', fontSize: 14, color: D.accent, fontWeight: 700 }}>vs</span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ display: 'flex', fontSize: 14, color: D.accent, fontWeight: 700, marginBottom: 6 }}>Total {num(m.opponentScore, 0)}</span>
            {m.opponents.map((o, i) => (
              <div key={o.teamNumber} style={{ display: 'flex', marginTop: i > 0 ? 6 : 0 }}>
                <MiniTeam team={o} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', padding: 22, borderRadius: 16, background: D.card, border: `1px solid ${D.line}` }}>
      {children}
    </div>
  );
}

function Hdiv() {
  return <div style={{ display: 'flex', width: '100%', height: 1, background: D.line, margin: '16px 0' }} />;
}

function Label({ children }: { children: React.ReactNode }) {
  return <span style={{ display: 'flex', fontSize: 13, color: D.faint, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{children}</span>;
}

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
  const page = await getTeamPage(teamNumber, season);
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
    return `${place}/${field.length}`;
  })();

  const tilt = performance?.scheduleTilt ?? null;
  const schedule =
    tilt !== null
      ? tilt >= 0.08
        ? { word: 'Tough', bg: 'rgba(185, 28, 28, 0.18)', ink: D.loss }
        : tilt <= -0.08
          ? { word: 'Easy', bg: 'rgba(52, 211, 153, 0.18)', ink: '#34d399' }
          : { word: 'Fair', bg: '#2c2c2c', ink: '#a3a3a3' }
      : null;

  const rankText = performance?.rank ? `${performance.rank}/${event.teamsAtEvent ?? '?'}` : '--';

  const iso = countryCode(page.profile.country);
  const countryRegion = iso === 'US' ? 'UnitedStates' : iso;
  const noStanding = Promise.resolve({ rank: null, total: null });
  const [country, region, countryAuto, countryTele, regionAuto, regionTele, seasonRecap, eventPage] = await Promise.all([
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber) : noStanding,
    countryRegion && page.profile.state
      ? getRegionStanding(season, countryRegion, teamNumber, page.profile.state)
      : noStanding,
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber, undefined, 'autoOpr') : noStanding,
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber, undefined, 'teleOpr') : noStanding,
    countryRegion && page.profile.state
      ? getRegionStanding(season, countryRegion, teamNumber, page.profile.state, 'autoOpr')
      : noStanding,
    countryRegion && page.profile.state
      ? getRegionStanding(season, countryRegion, teamNumber, page.profile.state, 'teleOpr')
      : noStanding,
    getSeasonRecap(teamNumber, season).catch(() => null),
    getEventPage(season, code).catch(() => null),
  ]);

  // `page.analytics` runs its own `metricStandings` call and silently falls
  // back to null on any error (see `team.ts`); `seasonRecap.stats`, already
  // fetched above for the best-match figures, comes from the same ranking
  // data and is there whenever `page.analytics`'s own call happened to fail.
  const worldStats = seasonRecap?.stats;
  const seasonBest = {
    opr: page.analytics.opr,
    autoOpr: page.analytics.autoOpr,
    teleOpr: page.analytics.teleOpr,
    autoRank: page.analytics.autoRank ?? worldStats?.scopes.world.auto.rank ?? null,
    teleRank: page.analytics.teleRank ?? worldStats?.scopes.world.teleop.rank ?? null,
    bestMatch: seasonRecap?.bestMatch ?? page.records.highestScore,
    world: {
      rank: page.analytics.worldRank ?? worldStats?.worldRank ?? null,
      total: page.analytics.rankedTeams ?? worldStats?.worldTotal ?? null,
    },
    country: { name: page.profile.country, rank: country.rank, total: country.total, autoRank: countryAuto.rank, teleRank: countryTele.rank },
    region: { name: page.profile.state, rank: region.rank, total: region.total, autoRank: regionAuto.rank, teleRank: regionTele.rank },
  };
  const bestOprHere = performance?.opr !== null && performance?.opr !== undefined && performance.opr === seasonBest.opr;

  /** Партнёр и турнир лучшего матча сезона -- из общесезонного разбора, а не
   * только этого турнира: лучший матч мог случиться и на другом этапе. */
  const seasonBestMatch = seasonRecap?.bestMatchDetail ?? null;
  const seasonBestMatchHere = seasonBestMatch?.eventCode === code;
  const seasonBestPartner = seasonBestMatch?.partners[0] ?? null;
  const seasonBestView = seasonBestMatchHere
    ? event.played.find((v) => v.match.played && npOf(v) === seasonBest.bestMatch) ?? null
    : null;
  const seasonBestRawTotal = seasonBestView ? ourSide(seasonBestView).total : null;

  /** Место этой команды в альянсе на этом турнире -- «Alliance N (1st Pick)». */
  const seatLabel = (placement: number): string =>
    placement <= 1 ? 'Captain' : placement === 2 ? '1st Pick' : placement === 3 ? '2nd Pick' : 'Backup';

  let allianceSeat: { number: number; role: string } | null = null;
  let alliancePartner: { teamNumber: number; name: string | null } | null = null;
  if (eventPage) {
    for (const alliance of eventPage.alliances) {
      const pickIndex = alliance.picks.indexOf(teamNumber);
      const onSeat = alliance.captain === teamNumber || pickIndex >= 0 || alliance.backup === teamNumber;
      if (!onSeat) continue;
      const placement = alliance.captain === teamNumber ? 1 : pickIndex >= 0 ? pickIndex + 2 : alliance.picks.length + 2;
      allianceSeat = { number: alliance.number, role: seatLabel(placement) };
      const otherNumber = alliance.captain === teamNumber ? alliance.picks[0] : alliance.captain;
      if (typeof otherNumber === 'number') {
        alliancePartner = {
          teamNumber: otherNumber,
          name: eventPage.teams.find((row) => row.teamNumber === otherNumber)?.name ?? null,
        };
      }
      break;
    }
  }

  const avatarNumbers = [
    teamNumber,
    ...[...partners.keys()].slice(0, 3),
    ...(bestQualSides ? [bestQualSides.partner?.teamNumber, ...bestQualSides.opponents.map((o) => o.teamNumber)] : []),
    ...(bestPlayoffSides ? [bestPlayoffSides.partner?.teamNumber, ...bestPlayoffSides.opponents.map((o) => o.teamNumber)] : []),
    seasonBestPartner?.teamNumber,
    alliancePartner?.teamNumber,
  ].filter((n): n is number => typeof n === 'number');
  const avatars = await teamAvatars(avatarNumbers, origin);

  const game = seasonInfo(season);
  const flag = countryCode(page.profile.country);
  const where = [summary?.city, summary?.state, summary?.country].filter(Boolean).join(', ');
  const dates = summary?.startDate ? dateRange(summary.startDate, summary.endDate ?? summary.startDate) : null;

  const mini = (team: { teamNumber: number; name: string | null } | null | undefined): MiniTeamData | null =>
    team ? { teamNumber: team.teamNumber, name: team.name, avatar: avatars.get(team.teamNumber) ?? null } : null;

  const faAward = awards.some((a) => !/inspire/i.test(a.name));
  const inspireRaw = awards.find((a) => /inspire/i.test(a.name));
  const inspireAward = inspireRaw ? { season, place: placementLabel(inspireRaw.name, inspireRaw.placement) ?? 'Winner' } : null;

  const qualTotal = qualRecord.wins + qualRecord.losses + qualRecord.ties;
  const bestQualLine = bestQual && bestQualSides
    ? {
        label: `Best qual match Q${bestQual.match.matchNumber}`,
        score: npOf(bestQual),
        partner: mini(bestQualSides.partner),
        opponents: bestQualSides.opponents.map((o) => mini(o) as MiniTeamData),
        opponentScore: theirNpOf(bestQual),
      }
    : null;
  const bestPlayoffLine = bestPlayoff && bestPlayoffSides
    ? {
        label: `Best match ${bestPlayoff.match.label}`,
        score: npOf(bestPlayoff),
        partner: mini(bestPlayoffSides.partner),
        opponents: bestPlayoffSides.opponents.map((o) => mini(o) as MiniTeamData),
        opponentScore: theirNpOf(bestPlayoff),
      }
    : null;
  const bestMatchPartner = mini(seasonBestPartner);
  const playoffPartner = mini(alliancePartner);
  const hasQuals = quals.length > 0;
  const hasPlayoffs = playoffs.length > 0;
  const qualRecordText = hasQuals ? `${qualRecord.wins}-${qualRecord.losses}-${qualRecord.ties}` : null;
  const playoffRecordText = hasPlayoffs ? `${playoffRecord.wins}-${playoffRecord.losses}-${playoffRecord.ties}` : null;
  const winPct = hasQuals && qualTotal > 0 ? `${Math.round((qualRecord.wins / qualTotal) * 100)}% win` : null;
  const worldCol: RankColData = { label: 'World', total: seasonBest.world.total, rank: seasonBest.world.rank };
  const countryCol: RankColData = { label: seasonBest.country.name ?? 'Country', total: seasonBest.country.total, rank: seasonBest.country.rank };
  const regionCol: RankColData = { label: seasonBest.region.name ?? 'Region', total: seasonBest.region.total, rank: seasonBest.region.rank };
  const flagImg = flag ? <img src={`${origin}${flagSrc(flag, 40)}`} width={16} height={12} style={{ borderRadius: 2 }} /> : null;

  // Satori рендерит в фиксированный холст -- он не ужимается под контент,
  // а обрезает всё, что ниже заданной высоты. Оценки щедрые, с запасом
  // под перенос строк: лучше немного пустого места внизу, чем обрезанная
  // карточка (как было, пока это не было строкой tuned по месту).
  let height = 72 + 150 + 20 + 310;
  if (bestOprHere) height += 30;
  if (seasonBest.bestMatch !== null) height += 70;
  if (hasQuals) height += 20 + 260 + (bestQualLine ? 110 : 0);
  if (hasPlayoffs) height += 20 + 190 + (playoffPartner || avgPlayoff !== null || synergy !== null ? 80 : 0) + (bestPlayoffLine || faAward || inspireAward ? 110 : 0);
  height += 20 + 60;

  const fonts = await recapFonts();
  const filename = `ftc-${teamNumber}-${code}-${season}.png`;
  return new ImageResponse(
    (
      <div
        style={{
          width: CARD_W,
          height,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          background: D.bg,
          padding: '40px 44px 32px',
          fontFamily: 'Manrope',
          color: D.ink,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            {avatars.get(teamNumber) ? (
              <img src={avatars.get(teamNumber)} width={83} height={83} style={{ width: 83, height: 83, borderRadius: 10, objectFit: 'cover' }} />
            ) : (
              <div style={{ display: 'flex', width: 83, height: 83, borderRadius: 10, background: D.card, border: `1px solid ${D.line}` }} />
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                <span style={{ display: 'flex', fontSize: 28, fontWeight: 800, color: D.accent }}>{teamNumber}</span>
                {(page.profile.state ?? page.profile.country) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 16, fontWeight: 700, color: '#b5b5b5' }}>
                    {flagImg}
                    <span style={{ display: 'flex' }}>{page.profile.state ?? page.profile.country}</span>
                  </div>
                )}
              </div>
              <span style={{ display: 'flex', fontSize: 25, fontWeight: 800, color: '#ffffff' }}>{page.profile.name.toUpperCase()}</span>
              <span style={{ display: 'flex', fontSize: 16, color: '#c4c4c4', fontWeight: 700 }}>{cleanName(summary?.name ?? event.eventName, 40)}</span>
              <div style={{ display: 'flex', gap: 12, fontSize: 14, color: '#b5b5b5', fontWeight: 600 }}>
                {dates && <span style={{ display: 'flex' }}>{dates}</span>}
                {where && <span style={{ display: 'flex' }}>{where}</span>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
            <span style={{ display: 'flex', fontSize: 18, fontWeight: 800, color: D.ink }}>FTCANALYTICS</span>
            <img src={`${origin}${game.logo}`} width={62} height={62} style={{ height: 62, width: 'auto' }} />
          </div>
        </div>

        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <Label>Season best OPR/Match so far</Label>
            <span style={{ display: 'flex', fontSize: 13, color: '#666', fontWeight: 600 }}>as of {new Date().toISOString().slice(0, 10)}</span>
          </div>
          {bestOprHere && (
            <span style={{ display: 'flex', fontSize: 13, color: D.faint, fontWeight: 600, marginBottom: 8 }}>Best OPR happened at this event</span>
          )}
          <div style={{ display: 'flex', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flex: 1.2, paddingRight: 18 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 50, fontWeight: 800, color: D.accent }}>
                {num(seasonBest.opr, 0)}
                <span style={{ display: 'flex', fontSize: 16, color: D.faint, fontWeight: 700 }}>npOPR</span>
              </span>
            </div>
            <RankColumn data={worldCol} icon={<GlobeIcon />} autoTele={[seasonBest.autoRank, seasonBest.teleRank]} first />
            <RankColumn data={countryCol} icon={flagImg} autoTele={[seasonBest.country.autoRank, seasonBest.country.teleRank]} first={false} />
            <RankColumn data={regionCol} autoTele={[seasonBest.region.autoRank, seasonBest.region.teleRank]} first={false} />
          </div>
          <Hdiv />
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', flex: 1.2, gap: 16 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 15, fontWeight: 700, color: D.ink }}>
                <span style={{ display: 'flex', fontSize: 22, color: D.accent }}>{num(seasonBest.autoOpr, 0)}</span>auOPR
              </span>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 15, fontWeight: 700, color: D.ink }}>
                <span style={{ display: 'flex', fontSize: 22, color: D.accent }}>{num(seasonBest.teleOpr, 0)}</span>teOPR
              </span>
            </div>
            <AutoTeleColumn autoTele={[seasonBest.autoRank, seasonBest.teleRank]} />
            <AutoTeleColumn autoTele={[seasonBest.country.autoRank, seasonBest.country.teleRank]} />
            <AutoTeleColumn autoTele={[seasonBest.region.autoRank, seasonBest.region.teleRank]} />
          </div>
          {seasonBest.bestMatch !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
              <Hdiv />
              <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%', alignItems: 'baseline', gap: 14 }}>
                <span style={{ display: 'flex', fontSize: 25, fontWeight: 800, color: D.accent }}>{num(seasonBest.bestMatch, 0)}</span>
                <span style={{ display: 'flex', fontSize: 14, color: D.faint, fontWeight: 700 }}>
                  {seasonBestRawTotal !== null && seasonBestRawTotal !== seasonBest.bestMatch ? 'npPts' : 'highest match'}
                </span>
                {seasonBestRawTotal !== null && seasonBestRawTotal !== seasonBest.bestMatch && (
                  <span style={{ display: 'flex', fontSize: 14, color: D.faint, fontWeight: 600 }}>{seasonBestRawTotal} Total</span>
                )}
                <span style={{ display: 'flex', fontSize: 13, color: '#666' }}>
                  {seasonBestRawTotal !== null ? 'Best Match happened at this event, with' : 'this season, with'}
                </span>
                {bestMatchPartner && <MiniTeam team={bestMatchPartner} size={24} />}
              </div>
            </div>
          )}
        </Card>

        {hasQuals && qualRecordText && (
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Label>Qualification</Label>
              <span style={{ display: 'flex', gap: 8, fontSize: 17, fontWeight: 800, color: D.ink }}>
                {qualRecordText}
                {winPct && <span style={{ display: 'flex', color: D.faint, fontWeight: 600 }}>| {winPct}</span>}
              </span>
            </div>
            <PillRow outcomes={quals.map((v) => ({ outcome: v.outcome === 'unplayed' ? 'unplayed' : v.outcome }))} />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <Label>RP Rank</Label>
                <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.accent, marginTop: 6 }}>{rankText}</span>
                {performance?.rankingPoints !== null && performance?.rankingPoints !== undefined && (
                  <span style={{ display: 'flex', fontSize: 13, color: D.faint, fontWeight: 600, marginTop: 4 }}>
                    avg RP <span style={{ display: 'flex', color: D.ink, marginLeft: 4 }}>{num(performance.rankingPoints, 2)}</span>
                  </span>
                )}
                {avgQual !== null && (
                  <span style={{ display: 'flex', fontSize: 13, color: D.faint, fontWeight: 600 }}>
                    avg total <span style={{ display: 'flex', color: D.ink, marginLeft: 4 }}>{num(avgQual, 0)}</span>
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <Label>OPR Rank</Label>
                <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.accent, marginTop: 6 }}>{oprRankText ?? '--'}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <span style={{ display: 'flex', fontSize: 14, fontWeight: 700, color: '#a3a3a3' }}>npOPR <span style={{ display: 'flex', color: D.ink, marginLeft: 4 }}>{num(performance?.opr ?? null, 0)}</span></span>
                <span style={{ display: 'flex', fontSize: 14, fontWeight: 700, color: '#a3a3a3' }}>auOPR <span style={{ display: 'flex', color: D.ink, marginLeft: 4 }}>{num(performance?.autoOpr ?? null, 0)}</span></span>
                <span style={{ display: 'flex', fontSize: 14, fontWeight: 700, color: '#a3a3a3' }}>teOPR <span style={{ display: 'flex', color: D.ink, marginLeft: 4 }}>{num(performance?.teleOpr ?? null, 0)}</span></span>
              </div>
              {schedule && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <Label>Schedule</Label>
                  <div style={{ display: 'flex', marginTop: 8, background: schedule.bg, color: schedule.ink, padding: '7px 16px', borderRadius: 7, fontSize: 13, fontWeight: 800 }}>
                    {schedule.word}
                  </div>
                </div>
              )}
            </div>
            {bestQualLine && (
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                <Hdiv />
                <MatchLine m={bestQualLine} />
              </div>
            )}
          </Card>
        )}

        {hasPlayoffs && playoffRecordText && (
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Label>Playoffs</Label>
              <span style={{ display: 'flex', fontSize: 15, fontWeight: 700, color: D.ink }}>
                {allianceSeat && `Alliance ${allianceSeat.number} (${allianceSeat.role}) | `}
                {playoffRecordText}
              </span>
            </div>
            {(playoffPartner || avgPlayoff !== null || synergy !== null) && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{ display: 'flex' }}>{playoffPartner && <MiniTeam team={playoffPartner} size={32} />}</div>
                <div style={{ display: 'flex', gap: 32 }}>
                  {avgPlayoff !== null && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      <Label>Avg total pts</Label>
                      <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.ink }}>{num(avgPlayoff, 0)}</span>
                    </div>
                  )}
                  {synergy !== null && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      <Label>Playoff multiplier</Label>
                      <span style={{ display: 'flex', fontSize: 30, fontWeight: 800, color: D.ink }}>{num(synergy, 2)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            <PillRow outcomes={playoffs.map((v) => ({ outcome: v.outcome === 'unplayed' ? 'unplayed' : v.outcome }))} />
            {(bestPlayoffLine || faAward || inspireAward) && (
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                <Hdiv />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', flex: 1 }}>{bestPlayoffLine && <MatchLine m={bestPlayoffLine} />}</div>
                  {(faAward || inspireAward) && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                      <Label>Awards</Label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        {faAward && (
                          <div style={{ display: 'flex', background: '#2c2c2c', color: D.muted, padding: '6px 14px', borderRadius: 7, alignItems: 'center', fontSize: 13, fontWeight: 800 }}>
                            FA
                          </div>
                        )}
                        {inspireAward && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              alignItems: 'center',
                              width: 58,
                              height: 70,
                              borderRadius: 8,
                              background: 'linear-gradient(180deg,#f2a93c,#dd7e18)',
                              color: '#fff',
                              textAlign: 'center',
                            }}
                          >
                            <span style={{ display: 'flex', fontSize: 9, fontWeight: 800 }}>{inspireAward.season}</span>
                            <span style={{ display: 'flex', fontSize: 9.5, fontWeight: 900, marginTop: 1 }}>INSPIRE</span>
                            <span style={{ display: 'flex', fontSize: 7, fontWeight: 700, marginTop: 3 }}>{inspireAward.place}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
          <span style={{ display: 'flex', fontSize: 14, color: D.faint, fontWeight: 700 }}>SEE STATS &amp; ADVANCED WRAPPED AT FTCANALYTICS.KZ</span>
        </div>
      </div>
    ),
    {
      width: CARD_W,
      height,
      fonts,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    },
  );
}
