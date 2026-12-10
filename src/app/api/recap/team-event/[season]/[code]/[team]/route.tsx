import { getTeamPage } from '@/lib/team';
import { getSeasonRecap } from '@/lib/seasonRecap';
import { getEventPage } from '@/lib/event';
import { getRegionStanding } from '@/lib/regionRank';
import { allianceRole, placementLabel } from '@/lib/awards';
import { countryCode, flagSrc } from '@/lib/flags';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
import { teamAvatars } from '@/lib/recapAssets';
import { cleanName, dateRange } from '@/lib/postChrome';
import { buildTeamCardHtml, type MiniTeamData, type TeamCardData } from '@/lib/teamCardHtml';
import { renderHtmlToPng } from '@/lib/htmlCardRender';
import type { TeamMatchView } from '@/lib/types';

/**
 * Разбор одного турнира команды картинкой -- тот же макет, что открывает
 * кнопка «Скачать PNG» под карточкой турнира на странице команды
 * (`EventRecap` в `TeamEventCard.tsx`). Рендерится настоящим Chromium
 * (`htmlCardRender.ts`) по разметке эталонного артефакта (`teamCardHtml.ts`),
 * а не Satori -- так все CSS-возможности референса (grid, clip-path) работают
 * без приближения на flexbox.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
        ? { word: 'Tough', bg: 'rgba(255, 42, 31, 0.18)', ink: '#ff2a1f' }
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

  const flagSvg = flag ? `<img src="${origin}${flagSrc(flag, 40)}" width="16" height="12" style="border-radius:2px; display:inline-block; vertical-align:middle;">` : null;

  const mini = (team: { teamNumber: number; name: string | null } | null | undefined): MiniTeamData | null =>
    team ? { teamNumber: team.teamNumber, name: team.name, avatar: avatars.get(team.teamNumber) ?? null } : null;

  const faAward = awards.some((a) => !/inspire/i.test(a.name));
  const inspireRaw = awards.find((a) => /inspire/i.test(a.name));
  const inspireAward = inspireRaw ? { season, place: placementLabel(inspireRaw.name, inspireRaw.placement) ?? 'Winner' } : null;

  const qualTotal = qualRecord.wins + qualRecord.losses + qualRecord.ties;

  const data: TeamCardData = {
    teamNumber,
    teamName: page.profile.name,
    avatar: avatars.get(teamNumber) ?? null,
    flagSvg,
    region: page.profile.state ?? page.profile.country ?? null,
    eventName: cleanName(summary?.name ?? event.eventName, 40),
    eventDate: dates,
    eventLocation: where || null,
    seasonLogo: `${origin}${game.logo}`,
    asOf: new Date().toISOString().slice(0, 10),

    bestOprHere,
    npOpr: seasonBest.opr,
    world: { label: 'World', total: seasonBest.world.total, rank: seasonBest.world.rank },
    country: { label: seasonBest.country.name ?? 'Country', total: seasonBest.country.total, rank: seasonBest.country.rank },
    region2: { label: seasonBest.region.name ?? 'Region', total: seasonBest.region.total, rank: seasonBest.region.rank },
    autoOpr: seasonBest.autoOpr,
    teleOpr: seasonBest.teleOpr,
    worldAutoTeleRank: [seasonBest.autoRank, seasonBest.teleRank],
    countryAutoTeleRank: [seasonBest.country.autoRank, seasonBest.country.teleRank],
    regionAutoTeleRank: [seasonBest.region.autoRank, seasonBest.region.teleRank],
    bestMatchScore: seasonBest.bestMatch,
    bestMatchRawTotal: seasonBestRawTotal,
    bestMatchAtThisEvent: seasonBestRawTotal !== null,
    bestMatchPartner: mini(seasonBestPartner),

    quals: quals.length > 0 ? quals.map((v) => ({ outcome: v.outcome === 'unplayed' ? 'unplayed' : v.outcome })) : null,
    qualRecord: quals.length > 0 ? `${qualRecord.wins}-${qualRecord.losses}-${qualRecord.ties}` : null,
    qualWinPct: qualTotal > 0 ? qualRecord.wins / qualTotal : null,
    rpRank: quals.length > 0 ? rankText : null,
    avgRp: performance?.rankingPoints ?? null,
    avgQualTotal: avgQual,
    oprRank: oprRankText,
    qualNpOpr: performance?.opr ?? null,
    qualAuOpr: performance?.autoOpr ?? null,
    qualTeOpr: performance?.teleOpr ?? null,
    schedule,
    bestQual:
      bestQual && bestQualSides
        ? {
            label: `Best qual match Q${bestQual.match.matchNumber}`,
            score: npOf(bestQual),
            partner: mini(bestQualSides.partner),
            opponents: bestQualSides.opponents.map((o) => mini(o) as MiniTeamData),
            opponentScore: theirNpOf(bestQual),
          }
        : null,

    playoffs: playoffs.length > 0 ? playoffs.map((v) => ({ outcome: v.outcome === 'unplayed' ? 'unplayed' : v.outcome })) : null,
    playoffRecord: playoffs.length > 0 ? `${playoffRecord.wins}-${playoffRecord.losses}-${playoffRecord.ties}` : null,
    allianceSeat: allianceSeat ? `Alliance ${allianceSeat.number} (${allianceSeat.role})` : null,
    avgPlayoffPts: avgPlayoff,
    playoffMultiplier: synergy,
    playoffPartner: mini(alliancePartner),
    bestPlayoff:
      bestPlayoff && bestPlayoffSides
        ? {
            label: `Best match ${bestPlayoff.match.label}`,
            score: npOf(bestPlayoff),
            partner: mini(bestPlayoffSides.partner),
            opponents: bestPlayoffSides.opponents.map((o) => mini(o) as MiniTeamData),
            opponentScore: theirNpOf(bestPlayoff),
          }
        : null,
    faAward,
    inspireAward,
  };

  const html = buildTeamCardHtml(data);
  const png = await renderHtmlToPng(html, 940, 1600);

  const filename = `ftc-${teamNumber}-${code}-${season}.png`;
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
