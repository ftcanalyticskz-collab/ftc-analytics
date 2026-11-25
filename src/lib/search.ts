import { cached } from './cache';
import { config } from './config';
import { loadSeasonEvents } from './eventList';
import { matchScore, normalize } from './fuzzy';

/**
 * Live search across teams and events.
 *
 * Results are deliberately thin -- just enough to identify a row and navigate
 * to it.
 *
 * Two things make this fast enough to run on every keystroke.
 *
 * The events half is answered from the season's own event list, which the
 * events page already holds in memory. Asking the provider the same question
 * measured about two seconds against roughly nothing for a substring match
 * over a few thousand rows we have anyway -- and the provider ignored the
 * limit, returning 155 events for "Celestial" to fill a dropdown of eight.
 *
 * The teams half still goes out, because the team registry is far too large to
 * hold, but every answer is cached. Typing "32728" asks four questions as the
 * digits arrive, and the earlier ones are asked again every time someone types
 * the same prefix; without a cache each was a cold round trip of one to three
 * seconds.
 */

export interface TeamHit {
  kind: 'team';
  number: number;
  name: string;
  city: string | null;
  state: string | null;
  country: string | null;
}

export interface EventHit {
  kind: 'event';
  season: number;
  code: string;
  name: string;
  city: string | null;
  country: string | null;
  start: string | null;
}

export interface SearchResults {
  teams: TeamHit[];
  events: EventHit[];
  query: string;
}

const QUERY = `
  query Search($text: String!, $limit: Int!) {
    teamsSearch(searchText: $text, limit: $limit) {
      number
      name
      location { city state country }
    }
  }
`;

export async function search(text: string, season: number, limit = 8): Promise<SearchResults> {
  const trimmed = text.trim();
  if (trimmed.length < 2) return { teams: [], events: [], query: trimmed };

  /**
   * Cached per query, which also means two people typing the same thing at the
   * same moment share one request rather than racing.
   *
   * Held for the static period, not the live one. A team's number and name do
   * not change during a season, and at three minutes the entry had almost
   * always expired before the same prefix was typed again -- so a cold
   * provider round trip of about a second was being paid over and over for an
   * answer that had not changed. Measured: 935-1200ms cold, 145-191ms cached.
   *
   * Serving a long query by filtering a short prefix's results was tried and
   * dropped: `teamsSearch` matches loosely, so filtering "ro" down to
   * "robotics" by substring lost seven teams the provider does return --
   * "Robo-TICS", "Robotic SAVAGES". A search that silently stops finding teams
   * is worse than one that takes a second the first time.
   */
  return cached(`search:${season}:${limit}:${trimmed.toLowerCase()}`, config.ttl.static, () =>
    run(trimmed, season, limit),
  );
}

async function run(trimmed: string, season: number, limit: number): Promise<SearchResults> {
  const needle = normalize(trimmed);

  /**
   * Турниры ищутся по списку сезона, который уже лежит в памяти.
   *
   * Совпадение -- по словам, а не по подстроке. «Astana regional» подстрокой
   * не входит в «Astana FIRST Regional»: между словами стоит «FIRST». Теперь
   * ищется каждое слово запроса отдельно, в любом порядке, по названию, коду,
   * городу и стране, и с допуском на опечатку.
   */
  const events: EventHit[] = (await loadSeasonEvents(season).catch(() => []))
    .map((event) => ({
      event,
      score: matchScore(trimmed, [event.name, event.code, event.city, event.country].filter(Boolean).join(' ')),
    }))
    .filter((row): row is { event: (typeof row)['event']; score: number } => row.score !== null)
    // Код, набранный целиком, -- это именно он; дальше по качеству совпадения,
    // а при равном -- ближайший по времени.
    .sort(
      (a, b) =>
        Number(normalize(b.event.code) === needle) - Number(normalize(a.event.code) === needle) ||
        a.score - b.score ||
        (b.event.start ?? '').localeCompare(a.event.start ?? ''),
    )
    .slice(0, limit)
    .map(({ event }) => ({
      kind: 'event',
      season,
      code: event.code,
      name: event.name,
      city: event.city,
      country: event.country,
      start: event.start,
    }));

  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { text: trimmed, limit } }),
      cache: 'no-store',
    } as RequestInit);

    // The events found locally still stand when the team lookup fails.
    if (!response.ok) return { teams: [], events, query: trimmed };

    const json = (await response.json()) as {
      data?: {
        teamsSearch?: { number: number; name: string; location?: { city: string | null; state: string | null; country: string | null } | null }[];
      };
    };

    const teams: TeamHit[] = (json.data?.teamsSearch ?? []).map((team) => ({
      kind: 'team',
      number: team.number,
      name: team.name,
      city: team.location?.city ?? null,
      state: team.location?.state ?? null,
      country: team.location?.country ?? null,
    }));

    /**
     * Порядок у провайдера слишком снисходительный.
     *
     * `teamsSearch` отвечает нечётким совпадением: на «iqanat» он возвращает
     * четыре с лишним сотни команд, и первыми идут «Apprentice Aquanauts» и
     * «LYBOTICS Quanta Team» -- ни в одной из них этого слова нет. В выпадашке
     * видно восемь строк, и все восемь оказывались мусором.
     *
     * Поэтому его выдача пересортировывается по тому, насколько совпадение
     * настоящее: точный номер, начало названия, вхождение в название, затем
     * город или страна. Команды, где искомого нет нигде, уходят вниз -- но не
     * выбрасываются: нечёткое совпадение иногда и есть то, что человек искал,
     * когда он ошибся в букве.
     */
    const exact = /^\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : null;

    /**
     * Оценка -- по тем же правилам, что и у турниров: по словам и с допуском
     * на опечатку. Имя весит больше места: «Celestial» из Шучинска ищут по
     * имени, а Шучинск в запросе бывает редко.
     */
    const score = (team: TeamHit): number => {
      if (exact !== null && team.number === exact) return -10;
      if (String(team.number).startsWith(needle)) return -5;

      const byName = matchScore(trimmed, team.name);
      if (byName !== null) return byName;

      const where = [team.city, team.state, team.country].filter(Boolean).join(' ');
      const byPlace = matchScore(trimmed, where);
      if (byPlace !== null) return byPlace + 6;

      // Провайдер отдал её по своему нечёткому совпадению -- вниз, но не прочь.
      return 50;
    };

    teams.sort((a, b) => score(a) - score(b) || a.number - b.number);

    /**
     * Cut to the asked-for length here, because the provider does not.
     *
     * `limit` is accepted and ignored: "32" came back with 925 teams for a
     * dropdown that shows eight, and all 925 were serialised, sent and parsed
     * on every keystroke. The sort above runs first, so the exact match is
     * still found before the rest are dropped.
     */
    return { teams: teams.slice(0, limit), events, query: trimmed };
  } catch {
    return { teams: [], events, query: trimmed };
  }
}
