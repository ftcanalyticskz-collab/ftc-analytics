/**
 * The last few things opened from the search box.
 *
 * Kept in this browser and nowhere else: a search history is personal, it is
 * worth nothing to anyone else, and sending it to a server would make it a
 * record of what someone was looking at. It survives a reload, it never leaves
 * the device, and the Clear button really does clear it.
 */

export interface RecentSearch {
  href: string;
  primary: string;
  tag: string;
  tone: 'crimson' | 'cyan';
}

const KEY = 'ftc_recent_searches';
const LIMIT = 5;

export function readRecent(): RecentSearch[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(
        (entry): entry is RecentSearch =>
          Boolean(entry) &&
          typeof (entry as RecentSearch).href === 'string' &&
          typeof (entry as RecentSearch).primary === 'string',
      )
      .slice(0, LIMIT);
  } catch {
    // Private browsing, cleared storage, or something else wrote here.
    return [];
  }
}

/** Put one entry at the front, newest first, and return the new list. */
export function rememberSearch(entry: RecentSearch): RecentSearch[] {
  const next = [entry, ...readRecent().filter((item) => item.href !== entry.href)].slice(0, LIMIT);

  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Not being able to remember is not worth interrupting anyone for.
  }

  return next;
}

export function clearRecent(): RecentSearch[] {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
  return [];
}
