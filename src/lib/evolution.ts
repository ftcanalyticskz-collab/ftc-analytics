import { cached } from './cache';
import { config, currentSeason } from './config';
import { SEASONS } from './seasons';
import * as events from './providers/ftcEvents';
import { discoverCareerEvents, newSyncStats, type CareerEvent } from './sync';
import { metricStandings } from './seasonStore';
import { getRegionStanding } from './regionRank';
import { readCareerSeasons, writeCareerSeasons, type StoredCareerSeason } from './careerStore';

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
/** Пустая строка показателей: season без результатов. */
const NO_SCOPE: ScopeStanding = {
  total: null,
  opr: { value: null, rank: null },
  auto: { value: null, rank: null },
  teleop: { value: null, rank: null },
  endgame: { value: null, rank: null },
};

export async function getTeamEvolution(teamNumber: number): Promise<TeamEvolution | null> {
  if (!Number.isInteger(teamNumber) || teamNumber < 1) return null;

  return cached(`evolution:${teamNumber}`, config.ttl.static, async () => {
    const identity = await events.getTeam(currentSeason(), teamNumber).catch(() => null);
    if (!identity) return null;

    /**
     * Вся карьера команды -- одним обходом.
     *
     * `discoverCareerEvents` идёт от сезона дебюта и по каждому турниру
     * считает место, счёт побед и OPR из опубликованных матчей. Это и есть
     * история: другого источника «как команда менялась» у FIRST нет, свои
     * сводки по сезонам он не публикует.
     */
    /**
     * За законченными сезонами второй раз не ходим.
     *
     * Обход покрывает самое большее семь сезонов -- текущий и шесть до него.
     * Те из них, что уже закончились и посчитаны, лежат в базе и не меняются.
     * Остаётся сходить за текущим сезоном и за теми прошлыми, которых там
     * ещё нет: обычно это один сезон вместо семи.
     *
     * Если база молчит, карта приходит пустой и всё считается как раньше --
     * медленно, но правильно.
     */
    const current = currentSeason();
    const known = await readCareerSeasons(teamNumber);
    const reach = SEASONS.map((entry) => entry.season).filter(
      (season) => season <= current && season >= current - 6,
    );
    const missing = reach.filter((season) => season < current && !known.has(season));
    const toWalk = [current, ...missing];

    const sync = newSyncStats();
    const discovery = await discoverCareerEvents(
      sync,
      teamNumber,
      current,
      identity.rookieYear ?? null,
      undefined,
      toWalk,
    ).catch(() => null);

    const bySeason = new Map<number, CareerEvent[]>();
    for (const entry of discovery?.events ?? []) {
      const list = bySeason.get(entry.summary.season) ?? [];
      list.push(entry);
      bySeason.set(entry.summary.season, list);
    }

    /**
     * Награды спрашиваются по каждому сезону отдельно: у FIRST этот запрос
     * сезонный, и один вызов вернул бы только текущий год. Спрашиваем лишь те
     * сезоны, в которых команда выступала.
     */
    const awardsBySeason = new Map<number, events.EventsAward[]>(
      await Promise.all(
        [...bySeason.keys()].map(
          async (season) =>
            [season, await events.getTeamAwards(season, teamNumber).catch(() => [])] as const,
        ),
      ),
    );

    /**
     * Места в мире есть только за те сезоны, которые прошёл фоновый проход --
     * сейчас это текущий. За прошлые сезоны места пусты: посчитать их значит
     * пройти ещё семь сезонов целиком, а выдумать -- нельзя.
     */
    const [standings, region] = await Promise.all([
      metricStandings(current, teamNumber).catch(() => null),
      getRegionStanding(current, identity.homeRegion ?? '', teamNumber).catch(() => null),
    ]);

    const rows = SEASONS.map((entry) => entry.season)
      .map((season) => {
        // Сезон, который уже посчитан, собирается из базы; остальные -- из обхода.
        const stored = season < current ? known.get(season) : undefined;
        if (stored && !bySeason.has(season)) return fromStored(stored);
        return toSeason(
          season,
          bySeason.get(season) ?? [],
          awardsBySeason.get(season) ?? [],
          season === current ? standings : null,
          season === current ? region : null,
        );
      })
      .sort((a, b) => a.season - b.season);

    /**
     * Сохраняем то, что только что обошли и что уже не изменится.
     *
     * Пишется и пустой сезон: иначе «команда не выступала» было бы
     * неотличимо от «ещё не считали», и за ним ходили бы снова и снова.
     * Запись идёт мимо ответа -- страница не ждёт базу.
     */
    const settled = rows.filter(
      (row) => row.season < current && reach.includes(row.season) && !known.has(row.season),
    );
    if (settled.length > 0) {
      void writeCareerSeasons(teamNumber, settled.map(toStored));
    }

    return {
      teamNumber,
      name: identity.nameShort || identity.nameFull || null,
      country: identity.country,
      state: identity.stateProv,
      seasons: rows,
      insights: summarise(rows),
    };
  });
}

/** Законченный сезон из базы -- в ту же форму, что даёт обход. */
function fromStored(row: StoredCareerSeason): SeasonEvolution {
  const scoped = (value: number | null) => ({ value, rank: null });
  const played = row.wins + row.losses + row.ties;
  return {
    season: row.season,
    competed: row.events > 0,
    opr: row.opr,
    auto: row.autoOpr,
    teleop: row.teleOpr,
    endgame: row.endgameOpr,
    // Мест в мире за прошлые сезоны FIRST не публикует: они пусты и из обхода.
    worldRank: null,
    worldTotal: null,
    percentile: null,
    countryRank: null,
    countryTotal: null,
    regionRank: null,
    regionTotal: null,
    scopes: {
      world: {
        ...NO_SCOPE,
        opr: scoped(row.opr),
        auto: scoped(row.autoOpr),
        teleop: scoped(row.teleOpr),
        endgame: scoped(row.endgameOpr),
      },
      country: null,
      region: null,
    },
    events: row.events,
    wins: row.wins,
    losses: row.losses,
    ties: row.ties,
    winRate: played > 0 ? row.wins / played : null,
    peakPlacement: row.peakPlacement,
    awards: row.awards,
  };
}

/** И обратно, для записи. */
function toStored(row: SeasonEvolution): StoredCareerSeason {
  return {
    season: row.season,
    events: row.events,
    wins: row.wins,
    losses: row.losses,
    ties: row.ties,
    peakPlacement: row.peakPlacement,
    opr: row.opr,
    autoOpr: row.auto,
    teleOpr: row.teleop,
    endgameOpr: row.endgame,
    awards: row.awards,
  };
}

function toSeason(
  season: number,
  entries: CareerEvent[],
  awards: events.EventsAward[],
  standings: Awaited<ReturnType<typeof metricStandings>> | null,
  region: { rank: number | null; total: number | null } | null,
): SeasonEvolution {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let peak: number | null = null;

  for (const entry of entries) {
    wins += entry.performance.record.wins;
    losses += entry.performance.record.losses;
    ties += entry.performance.record.ties;
    const rank = entry.performance.rank;
    if (rank !== null && (peak === null || rank < peak)) peak = rank;
  }

  // Сезон описывается лучшим турниром, как и везде на сайте: среднее между
  // слабым и сильным этапом не описывает ни один из них.
  const best = (pick: (entry: CareerEvent) => number | null): number | null =>
    entries.reduce<number | null>((top, entry) => {
      const value = pick(entry);
      return value !== null && (top === null || value > top) ? value : top;
    }, null);

  const played = wins + losses + ties;
  const worldRank = standings?.npOpr.rank ?? null;
  const worldTotal = standings?.npOpr.outOf ?? null;

  const scoped = (value: number | null, rank: number | null) => ({ value, rank });
  const opr = best((entry) => entry.performance.opr);
  const auto = best((entry) => entry.performance.autoOpr);
  const teleop = best((entry) => entry.performance.teleOpr);
  const endgame = best((entry) => entry.performance.endgameOpr);

  return {
    season,
    competed: entries.length > 0,
    opr,
    auto,
    teleop,
    endgame,
    worldRank,
    worldTotal,
    // Перцентиль здесь -- доля поля сверху: меньше значит выше.
    percentile: worldRank && worldTotal ? worldRank / worldTotal : null,
    // Страна отдельной сводкой у FIRST не публикуется; показывается регион.
    countryRank: null,
    countryTotal: null,
    regionRank: region?.rank ?? null,
    regionTotal: region?.total ?? null,
    scopes: {
      world: standings
        ? {
            total: worldTotal,
            opr: scoped(opr, standings.npOpr.rank),
            auto: scoped(auto, standings.autoOpr.rank),
            teleop: scoped(teleop, standings.teleOpr.rank),
            endgame: scoped(endgame, standings.endgameOpr.rank),
          }
        : { ...NO_SCOPE, opr: scoped(opr, null), auto: scoped(auto, null), teleop: scoped(teleop, null), endgame: scoped(endgame, null) },
      country: null,
      region: region?.rank
        ? { total: region.total, opr: scoped(opr, region.rank), auto: scoped(auto, null), teleop: scoped(teleop, null), endgame: scoped(endgame, null) }
        : null,
    },
    events: entries.length,
    wins,
    losses,
    ties,
    winRate: played > 0 ? wins / played : null,
    peakPlacement: peak,
    // Награды уже отобраны по сезону тем, что спрошены по нему же.
    awards: awards.map((award) => ({ type: award.name, placement: award.series })),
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
