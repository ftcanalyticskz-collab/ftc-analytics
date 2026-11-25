import { WATCHLIST_LIMIT } from './persistence';

/**
 * The watchlist, kept in the browser.
 *
 * The database is optional in this build, and on a deployment without one every
 * follow was accepted and dropped: the Hub came back showing the same seeded
 * team. A list of team numbers is a few dozen bytes, so it does not need a
 * database to survive -- a cookie carries it, and the Hub reads it server-side
 * on the next request like any other preference.
 *
 * Postgres stays the better home once it is configured (it outlives the cookie
 * and is shared between the user's browsers), so it keeps precedence; this is
 * the fallback.
 */

export const WATCHLIST_COOKIE = 'ftc_watchlist';

/** A year: long enough that a followed team is still there next season. */
export const WATCHLIST_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Team numbers from the cookie, dropping anything that is not one.
 *
 * The value is decoded first: a cookie is written URL-encoded, so a list of
 * several teams comes back as `32728%2C19066`. Splitting that on a comma found
 * nothing, so every read saw a single team and every follow silently replaced
 * the list instead of adding to it.
 */
export function parseWatchlist(value: string | undefined): number[] {
  if (!value) return [];

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // A value that is not valid encoding is used as it stands.
  }

  const teams = decoded
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((team) => Number.isInteger(team) && team > 0 && team <= 99999);

  return [...new Set(teams)].slice(0, WATCHLIST_LIMIT);
}

export function serializeWatchlist(teams: number[]): string {
  return parseWatchlist(teams.join(',')).join(',');
}

/** The list after following one team, deduplicated and capped. */
export function withTeam(teams: number[], team: number): number[] {
  if (teams.includes(team)) return teams;
  return parseWatchlist([...teams, team].join(','));
}

export function withoutTeam(teams: number[], team: number): number[] {
  return teams.filter((entry) => entry !== team);
}
