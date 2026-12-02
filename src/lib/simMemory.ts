/**
 * What this browser remembers about the alliance simulator.
 *
 * Two things, both kept here and nowhere else: the teams that have been put
 * into a seat, so picking the same one twice does not mean typing it twice, and
 * the pairings that have already been run, so a prediction can be looked at
 * again without rebuilding it from memory.
 *
 * It never leaves the device. Which four teams somebody was comparing is a
 * record of what they were planning against, and that is theirs.
 */

export interface SimTeam {
  number: number;
  name: string | null;
  country: string | null;
}

/** One pairing that was run, with enough of its answer to recognise it. */
export interface SimPast {
  /** Seconds, so the list can be dated without a second field. */
  at: number;
  season: number;
  red: SimTeam[];
  blue: SimTeam[];
  redWin: number;
  blueWin: number;
  expectedRed: number;
  expectedBlue: number;
}

const TEAMS_KEY = 'ftc_sim_recent_teams';
const PAST_KEY = 'ftc_sim_past';

/** Five of each: enough to be useful, short enough to read at a glance. */
export const SIM_RECENT_LIMIT = 5;
export const SIM_PAST_LIMIT = 5;

function read<T>(key: string, ok: (entry: unknown) => boolean, limit: number): T[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(ok).slice(0, limit) as T[];
  } catch {
    // Private browsing, cleared storage, or something else wrote here.
    return [];
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not being able to remember is not worth interrupting anyone for.
  }
}

function isTeam(entry: unknown): boolean {
  return Boolean(entry) && Number.isInteger((entry as SimTeam).number);
}

export function readRecentTeams(): SimTeam[] {
  return read<SimTeam>(TEAMS_KEY, isTeam, SIM_RECENT_LIMIT);
}

/** Put one team at the front, newest first, and return the new list. */
export function rememberTeam(team: SimTeam): SimTeam[] {
  const next = [team, ...readRecentTeams().filter((entry) => entry.number !== team.number)].slice(
    0,
    SIM_RECENT_LIMIT,
  );
  write(TEAMS_KEY, next);
  return next;
}

export function readPast(): SimPast[] {
  return read<SimPast>(
    PAST_KEY,
    (entry) =>
      Boolean(entry) &&
      Array.isArray((entry as SimPast).red) &&
      Array.isArray((entry as SimPast).blue) &&
      typeof (entry as SimPast).redWin === 'number',
    SIM_PAST_LIMIT,
  );
}

/**
 * Record one prediction.
 *
 * The same four teams replace their earlier entry rather than adding a second:
 * the simulator re-runs on every change of a seat, so a history that kept every
 * run would be five versions of the pairing somebody is building right now.
 */
export function rememberPast(entry: SimPast): SimPast[] {
  const key = (past: SimPast) =>
    `${past.season}|${past.red.map((team) => team.number).sort().join(',')}|${past.blue
      .map((team) => team.number)
      .sort()
      .join(',')}`;

  const next = [entry, ...readPast().filter((past) => key(past) !== key(entry))].slice(0, SIM_PAST_LIMIT);
  write(PAST_KEY, next);
  return next;
}

/**
 * Team numbers out of a shared link's `?red=1,2` style query value.
 *
 * Pure so it can be tested without a browser: the one way this parsing goes
 * wrong is a malformed or tampered-with link, not anything the app itself
 * writes, so it is worth a fixed-input check same as a scoring formula.
 */
export function parseTeamList(value: string | null | undefined): number[] {
  if (!value) return [];
  return value
    .split(',')
    .map((entry) => Number.parseInt(entry, 10))
    .filter((entry) => Number.isInteger(entry) && entry > 0);
}

export function clearPast(): SimPast[] {
  try {
    window.localStorage.removeItem(PAST_KEY);
  } catch {
    // As above.
  }
  return [];
}
