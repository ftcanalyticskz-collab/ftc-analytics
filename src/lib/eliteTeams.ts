import { cached } from './cache';
import { config } from './config';
import { loadSeasonEvents } from './eventList';
import * as events from './providers/ftcEvents';
import { isNationalChampionshipType } from './eventTypes';

/**
 * Which teams reached the two events you cannot enter by registering.
 *
 * A world rank says how a team scores. This says where it got to, which is a
 * different claim and the one people actually trade in: "they went to Worlds"
 * is a fact about a season, not an average.
 *
 * Both are read off the events themselves rather than inferred from results.
 * A team is at the World Championship because it is on a division's roster, and
 * the rosters are published -- so this is a membership test, not a guess about
 * who was good enough.
 *
 * One request for the whole season, cached: a division roster is a few hundred
 * teams, small enough to hold and check numbers against.
 */

export interface EliteTeams {
  /** Teams on a FIRST World Championship division roster. */
  worlds: Set<number>;
  /** Teams on a national championship's roster -- their own country's, not the world's. */
  nationals: Set<number>;
  /**
   * The same two rosters, grouped by the country whose event they're on.
   *
   * A country's count of teams that reached Worlds or Nationals is a fact
   * about the roster, not about who is also ranked in the current season --
   * a team that advanced last season and hasn't played yet this one still
   * advanced. Keyed separately from `worlds`/`nationals` because team-profile
   * badges only ever ask "was this number on the roster", for which the flat
   * set is enough and a country is the wrong unit.
   */
  worldsByCountry: Map<string, Set<number>>;
  nationalsByCountry: Map<string, Set<number>>;
}

/**
 * This season's rosters and last season's, together.
 *
 * The World Championship is in April, so from kickoff until then the current
 * season's roster is empty and the mark appears on nobody -- for most of the
 * year the only true thing to say is where a team got to last time. That is
 * said as its own mark rather than quietly reusing this season's, because
 * "went to Worlds" and "went to Worlds last season" are different claims.
 */
export interface EliteHistory {
  now: EliteTeams;
  previous: EliteTeams;
  previousSeason: number;
}

export async function getEliteHistory(season: number): Promise<EliteHistory> {
  const [now, previous] = await Promise.all([getEliteTeams(season), getEliteTeams(season - 1)]);
  return { now, previous, previousSeason: season - 1 };
}

/**
 * The premier rosters used to be fetched beside these and were never read.
 * Nothing on the site marked a premier team, so every Team Rating and team
 * profile load was carrying 1,805 team numbers a season -- and twice over,
 * once the previous season was added -- to throw them away. Dropping them cut
 * the answer from 52.8 KB to 14.7 KB.
 */
const EMPTY: EliteTeams = {
  worlds: new Set(),
  nationals: new Set(),
  worldsByCountry: new Map(),
  nationalsByCountry: new Map(),
};

/** Adds every roster team to both the flat set and its country's set. */
function addRoster(
  roster: { teamNumber: number; country: string | null }[],
  flat: Set<number>,
  byCountry: Map<string, Set<number>>,
): void {
  for (const team of roster) {
    flat.add(team.teamNumber);
    if (!team.country) continue;
    let bucket = byCountry.get(team.country);
    if (!bucket) byCountry.set(team.country, (bucket = new Set()));
    bucket.add(team.teamNumber);
  }
}

export async function getEliteTeams(season: number): Promise<EliteTeams> {
  return cached(`eliteTeams:${season}`, config.ttl.static, async () => {
    try {
      /**
       * Чемпионат мира -- это несколько дивизионов плюс сам турнир-зонтик.
       * Берутся все, что FIRST помечает типом «FIRST Championship»: состав
       * команды читается из заявки дивизиона, а не угадывается по результатам.
       *
       * Национальный -- тем же способом, но типом `Championship`: он у каждой
       * страны свой турнир, а не один на всех, и реестр ниже группирует
       * команды по стране, а не по турниру.
       */
      const all = await loadSeasonEvents(season);
      const worldEvents = all.filter((event) => isWorldChampionshipType(event.type) || event.region === 'CMPZ2');
      const nationalEvents = all.filter((event) => isNationalChampionshipType(event.type));
      if (worldEvents.length === 0 && nationalEvents.length === 0) return EMPTY;

      const [worldRosters, nationalRosters] = await Promise.all([
        Promise.all(worldEvents.map((event) => events.getEventTeams(season, event.code).catch(() => []))),
        Promise.all(nationalEvents.map((event) => events.getEventTeams(season, event.code).catch(() => []))),
      ]);

      const worlds = new Set<number>();
      const worldsByCountry = new Map<string, Set<number>>();
      for (const roster of worldRosters) addRoster(roster, worlds, worldsByCountry);

      const nationals = new Set<number>();
      const nationalsByCountry = new Map<string, Set<number>>();
      for (const roster of nationalRosters) addRoster(roster, nationals, nationalsByCountry);

      return { worlds, nationals, worldsByCountry, nationalsByCountry };
    } catch {
      return EMPTY;
    }
  // Пустой состав до апреля -- норма, но и отказ FIRST выглядит так же:
  // держим его недолго, чтобы значок появился в тот же день, а не через час.
  }, (value) => (value.worlds.size > 0 || value.nationals.size > 0 ? config.ttl.static : 300));
}

/**
 * Как FIRST называет тип чемпионата мира -- целиком, а не по куску слова.
 *
 * Здесь стояло `/championship/i`, и оно ловило 152 турнира сезона вместо
 * семи: у чемпионата мира тип `FIRST Championship`, а у обычного
 * национального или регионального -- просто `Championship`. То есть состав
 * каждого национального чемпионата попадал в список побывавших на мире, и
 * команда, не прошедшая дальше своей страны, носила значок «была на Worlds».
 * Казахстанских таких турниров три: KZCMP, KZCMPJNB2, KZCMPKER1.
 *
 * Проверяется ещё и код региона `CMPZ2`, которым FIRST помечает тот же
 * чемпионат: хватает любого из двух, и дивизионы попадают по обоим признакам.
 */
const CHAMPIONSHIP = /^first championship$/i;

/** Правда для типа мирового чемпионата и ложь для любого другого. */
export function isWorldChampionshipType(type: string | null | undefined): boolean {
  return CHAMPIONSHIP.test((type ?? '').trim());
}

/**
 * The glow a top-ranked team's number carries.
 *
 * Three steps, widest first: gold for the one team at the top of the world,
 * blue for the top five, white for the top ten. Nothing below that -- a mark
 * most rows have is not a mark.
 */
export function eliteGlow(worldRank: number | null | undefined): string {
  if (!worldRank || worldRank < 1) return '';
  if (worldRank === 1) return 'rank-first';
  if (worldRank <= 5) return 'rank-top5';
  if (worldRank <= 10) return 'rank-top10';
  return '';
}

/**
 * In the world's top ten.
 *
 * It was a share of the field -- the top one percent -- which sounded precise
 * and meant nothing to read: on the first page of a world ranking every row
 * qualified. A flat ten is a thing people already count in.
 */
export function isEliteRank(worldRank: number | null | undefined, _rankedTeams?: number | null): boolean {
  if (!worldRank || worldRank < 1) return false;
  return worldRank <= 10;
}
