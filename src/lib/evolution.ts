import { cached } from './cache';
import { config } from './config';
import { SEASONS } from './seasons';
import { getRegions } from './leaderboard';
import { countryCode } from './flags';

/**
 * A team's history, season by season.
 *
 * The profile answers "how is this team doing now". This answers "how did it
 * get here", which is the question a judge, a scout or the team itself asks
 * second -- and the only one the season pages cannot answer at all.
 *
 * Every figure is read from the provider for that season: the world and
 * regional ranks it published, the events entered, the awards won. A season the
 * team did not compete in comes back empty and is shown as such; nothing is
 * interpolated, carried forward or invented to fill a gap in a chart.
 *
 * It is one request for the whole history -- a season per alias -- so a profile
 * costs the same whether the team is a rookie or has eight years behind it.
 */

export interface SeasonAward {
  type: string;
  placement: number;
}

/** One measurement and where it placed, inside one scope. */
export interface ScopedStat {
  value: number | null;
  rank: number | null;
}

/** A team's standing inside one field: the world, its country, its region. */
export interface ScopeStanding {
  /** How many teams that scope ranked. */
  total: number | null;
  opr: ScopedStat;
  auto: ScopedStat;
  teleop: ScopedStat;
  endgame: ScopedStat;
}

export interface SeasonEvolution {
  season: number;
  /** False when the team did not compete that season. */
  competed: boolean;
  opr: number | null;
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  worldRank: number | null;
  worldTotal: number | null;
  /** Rank divided by the field size: lower is better. */
  percentile: number | null;
  countryRank: number | null;
  countryTotal: number | null;
  regionRank: number | null;
  regionTotal: number | null;
  /**
   * The same figures in each scope, with the rank each one earned there. A
   * rank is only meaningful next to the field it was earned in, which is why
   * these travel together rather than as loose numbers.
   */
  scopes: { world: ScopeStanding; country: ScopeStanding | null; region: ScopeStanding | null };
  events: number;
  wins: number;
  losses: number;
  ties: number;
  winRate: number | null;
  /** Best qualification finish at any event that season. */
  peakPlacement: number | null;
  awards: SeasonAward[];
}

export interface EvolutionInsight {
  key:
    | 'bestSeason'
    | 'bestOpr'
    | 'rankMoved'
    | 'awardsMoved'
    | 'biggestJump'
    | 'currentStrongest'
    | 'firstSeason';
  values: Record<string, string | number>;
}

export interface TeamEvolution {
  teamNumber: number;
  name: string | null;
  country: string | null;
  state: string | null;
  seasons: SeasonEvolution[];
  insights: EvolutionInsight[];
}

/**
 * The per-season stats type, or types, to ask for.
 *
 * Most seasons have one. The 2020 and 2021 seasons were split into traditional
 * and remote competition, each with its own type and its own fields -- a remote
 * event has no opponents, so it publishes no win-loss record at all. Asking for
 * `TeamEventStats2020` fails validation and takes the whole query with it,
 * which is why this is read from the schema's own naming rather than assumed.
 */
function statsFragments(season: number): string {
  if (season === 2020 || season === 2021) {
    return `... on TeamEventStats${season}Trad { rank wins losses ties }
            ... on TeamEventStats${season}Remote { rank }`;
  }
  return `... on TeamEventStats${season} { rank wins losses ties }`;
}

/** Which RegionOption, if any, stands for this team's country and state. */
async function regionCodes(country: string | null, state: string | null) {
  const regions = new Set(await getRegions());
  const iso = countryCode(country);

  const countryCodeName = iso === 'US' ? 'UnitedStates' : iso;
  const stateCode = iso === 'US' && state ? `US${state.toUpperCase()}` : null;

  return {
    country: countryCodeName && regions.has(countryCodeName) ? countryCodeName : null,
    region: stateCode && regions.has(stateCode) ? stateCode : null,
  };
}

interface RawQuick {
  count: number;
  tot?: { value: number; rank?: number } | null;
  auto?: { value: number; rank?: number } | null;
  dc?: { value: number; rank?: number } | null;
  eg?: { value: number; rank?: number } | null;
}

function toScope(raw: RawQuick | null | undefined): ScopeStanding | null {
  if (!raw) return null;

  const stat = (entry: { value: number; rank?: number } | null | undefined): ScopedStat => ({
    value: entry?.value ?? null,
    rank: entry?.rank ?? null,
  });

  return {
    total: raw.count ?? null,
    opr: stat(raw.tot),
    auto: stat(raw.auto),
    teleop: stat(raw.dc),
    endgame: stat(raw.eg),
  };
}

interface RawEvent {
  eventCode: string;
  stats?: { rank?: number | null; wins?: number; losses?: number; ties?: number } | null;
}

export async function getTeamEvolution(teamNumber: number): Promise<TeamEvolution | null> {
  if (!Number.isInteger(teamNumber) || teamNumber < 1) return null;

  return cached(`evolution:${teamNumber}`, config.ttl.static, async () => {
    // The country is needed to ask for a regional rank, and it comes from the
    // same place, so the history is fetched in two steps rather than guessed.
    const identity = await fetchIdentity(teamNumber);
    if (!identity) return null;

    const codes = await regionCodes(identity.country, identity.state);
    const seasons = SEASONS.map((entry) => entry.season);

    const blocks = seasons
      .map((season) => {
        const scoped = `count tot { value rank } auto { value rank } dc { value rank } eg { value rank }`;
        const country = codes.country
          ? `c${season}: quickStats(season: ${season}, region: ${codes.country}) { ${scoped} }`
          : '';
        const region = codes.region
          ? `r${season}: quickStats(season: ${season}, region: ${codes.region}) { ${scoped} }`
          : '';

        return `
          q${season}: quickStats(season: ${season}) {
            count
            tot { value rank }
            auto { value rank }
            dc { value rank }
            eg { value rank }
          }
          ${country}
          ${region}
          e${season}: events(season: ${season}) {
            eventCode
            stats { ${statsFragments(season)} }
          }
          a${season}: awards(season: ${season}) { type placement }`;
      })
      .join('\n');

    try {
      const response = await fetch(config.ftcScout.graphqlUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: `{ teamByNumber(number: ${teamNumber}) { number name ${blocks} } }` }),
        cache: 'no-store',
      } as RequestInit);

      if (!response.ok) return null;

      const json = (await response.json()) as { data?: { teamByNumber?: Record<string, unknown> | null } };
      const raw = json.data?.teamByNumber;
      if (!raw) return null;

      const rows = seasons
        .map((season) => toSeason(season, raw))
        // Oldest first: a history reads forwards.
        .sort((a, b) => a.season - b.season);

      return {
        teamNumber,
        name: identity.name,
        country: identity.country,
        state: identity.state,
        seasons: rows,
        insights: summarise(rows),
      };
    } catch {
      return null;
    }
  });
}

async function fetchIdentity(
  teamNumber: number,
): Promise<{ name: string | null; country: string | null; state: string | null } | null> {
  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `{ teamByNumber(number: ${teamNumber}) { name location { country state } } }`,
      }),
      cache: 'no-store',
    } as RequestInit);

    if (!response.ok) return null;

    const json = (await response.json()) as {
      data?: { teamByNumber?: { name: string | null; location?: { country: string | null; state: string | null } | null } | null };
    };
    const team = json.data?.teamByNumber;
    if (!team) return null;

    return { name: team.name, country: team.location?.country ?? null, state: team.location?.state ?? null };
  } catch {
    return null;
  }
}

function toSeason(season: number, raw: Record<string, unknown>): SeasonEvolution {
  const quick = raw[`q${season}`] as RawQuick | null | undefined;
  const country = raw[`c${season}`] as RawQuick | null | undefined;
  const region = raw[`r${season}`] as RawQuick | null | undefined;
  const events = (raw[`e${season}`] as RawEvent[] | null | undefined) ?? [];
  const awards = (raw[`a${season}`] as SeasonAward[] | null | undefined) ?? [];

  let wins = 0;
  let losses = 0;
  let ties = 0;
  let peak: number | null = null;

  for (const event of events) {
    wins += event.stats?.wins ?? 0;
    losses += event.stats?.losses ?? 0;
    ties += event.stats?.ties ?? 0;
    const rank = event.stats?.rank ?? null;
    if (rank !== null && (peak === null || rank < peak)) peak = rank;
  }

  const played = wins + losses + ties;
  const worldRank = quick?.tot?.rank ?? null;
  const worldTotal = quick?.count ?? null;

  return {
    season,
    // A season is "competed" only if the provider has stats or events for it.
    competed: Boolean(quick) || events.length > 0,
    opr: quick?.tot?.value ?? null,
    auto: quick?.auto?.value ?? null,
    teleop: quick?.dc?.value ?? null,
    endgame: quick?.eg?.value ?? null,
    worldRank,
    worldTotal,
    percentile: worldRank && worldTotal ? worldRank / worldTotal : null,
    countryRank: country?.tot?.rank ?? null,
    countryTotal: country?.count ?? null,
    regionRank: region?.tot?.rank ?? null,
    regionTotal: region?.count ?? null,
    scopes: {
      world: toScope(quick) ?? {
        total: null,
        opr: { value: null, rank: null },
        auto: { value: null, rank: null },
        teleop: { value: null, rank: null },
        endgame: { value: null, rank: null },
      },
      country: toScope(country),
      region: toScope(region),
    },
    events: events.length,
    wins,
    losses,
    ties,
    winRate: played > 0 ? wins / played : null,
    peakPlacement: peak,
    awards,
  };
}

/**
 * What the history says, as facts rather than sentences.
 *
 * Each insight carries only numbers the table above it also shows, so nothing
 * here can claim more than the data does. The wording lives in the dictionary,
 * which is what makes these work for every team and in either language.
 */
function summarise(rows: SeasonEvolution[]): EvolutionInsight[] {
  const played = rows.filter((row) => row.competed);
  if (played.length === 0) return [];

  const insights: EvolutionInsight[] = [];

  const ranked = played.filter((row) => row.percentile !== null);
  const best = ranked.reduce<SeasonEvolution | null>(
    (found, row) => (!found || (row.percentile ?? 1) < (found.percentile ?? 1) ? row : found),
    null,
  );

  const bestOpr = played.reduce<SeasonEvolution | null>(
    (found, row) => (!found || (row.opr ?? 0) > (found.opr ?? 0) ? row : found),
    null,
  );

  insights.push({ key: 'firstSeason', values: { season: played[0].season, seasons: played.length } });

  if (best?.worldRank) {
    insights.push({
      key: 'bestSeason',
      values: { season: best.season, rank: best.worldRank, percent: Math.round((best.percentile ?? 0) * 100) },
    });
  }

  if (bestOpr?.opr) {
    insights.push({ key: 'bestOpr', values: { season: bestOpr.season, opr: Math.round(bestOpr.opr) } });
  }

  if (ranked.length >= 2) {
    const first = ranked[0];
    const last = ranked[ranked.length - 1];
    if (first.worldRank && last.worldRank && first.worldRank !== last.worldRank) {
      insights.push({
        key: 'rankMoved',
        values: { from: first.worldRank, to: last.worldRank, fromSeason: first.season, toSeason: last.season },
      });
    }

    // The largest season-to-season move, by percentile rather than raw rank:
    // the field size changes, so #200 means different things in different years.
    let jump: { from: SeasonEvolution; to: SeasonEvolution; gain: number } | null = null;
    for (let index = 1; index < ranked.length; index += 1) {
      const gain = (ranked[index - 1].percentile ?? 1) - (ranked[index].percentile ?? 1);
      if (gain > 0 && (!jump || gain > jump.gain)) {
        jump = { from: ranked[index - 1], to: ranked[index], gain };
      }
    }
    if (jump) {
      insights.push({
        key: 'biggestJump',
        values: { from: jump.from.season, to: jump.to.season, points: Math.round(jump.gain * 100) },
      });
    }
  }

  const awardsFirst = played[0].awards.length;
  const awardsLast = played[played.length - 1].awards.length;
  if (played.length >= 2 && awardsLast !== awardsFirst) {
    insights.push({
      key: 'awardsMoved',
      values: { from: awardsFirst, to: awardsLast, season: played[played.length - 1].season },
    });
  }

  const latest = played[played.length - 1];
  if (best && latest.season === best.season && played.length > 1) {
    insights.push({ key: 'currentStrongest', values: { season: latest.season } });
  }

  return insights;
}
