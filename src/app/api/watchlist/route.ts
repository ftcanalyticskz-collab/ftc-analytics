import { NextResponse } from 'next/server';
import { findWatchlist, setWatchlist } from '@/lib/persistence';
import { hasPersistence } from '@/lib/db';
import {
  WATCHLIST_COOKIE,
  WATCHLIST_COOKIE_MAX_AGE,
  parseWatchlist,
  serializeWatchlist,
  withTeam,
  withoutTeam,
} from '@/lib/watchlist';

export const dynamic = 'force-dynamic';

const SESSION_COOKIE = 'ftc_session';

function cookieFrom(request: Request, name: string): string | undefined {
  return request.headers.get('cookie')?.match(new RegExp(`${name}=([^;]+)`))?.[1];
}

function sessionFrom(request: Request): string | undefined {
  return cookieFrom(request, SESSION_COOKIE);
}

/** The teams this session follows. */
export async function GET(request: Request): Promise<NextResponse> {
  const stored = (hasPersistence() ? await findWatchlist(sessionFrom(request)) : []) ?? [];
  const teams = stored.length > 0 ? stored : parseWatchlist(cookieFrom(request, WATCHLIST_COOKIE));
  return NextResponse.json({ teams });
}

/**
 * Add or remove one team.
 *
 * Add and remove rather than "replace the whole list", so two tabs editing the
 * watchlist cannot silently discard each other's change.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => ({}))) as { team?: number | string; action?: string };

  const team = Number.parseInt(String(body.team ?? ''), 10);
  if (!Number.isInteger(team) || team < 1 || team > 99999) {
    return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
  }

  const remove = body.action === 'remove';
  const session = sessionFrom(request);

  /**
   * The list is computed here and written to both places.
   *
   * It used to be written to the database when one was configured, and to the
   * cookie only otherwise. A configured database whose schema has not been
   * created swallows every write -- `persist` is deliberately non-fatal -- so
   * the request answered with the new list, nothing was stored anywhere, and
   * the Hub came back empty. The cookie is now always written, which makes
   * following a team work whatever state the database is in; the database stays
   * the better home for it when it does work.
   */
  const found = hasPersistence() && session ? await findWatchlist(session) : [];
  const stored = found ?? [];
  const current = stored.length > 0 ? stored : parseWatchlist(cookieFrom(request, WATCHLIST_COOKIE));
  const teams = remove ? withoutTeam(current, team) : withTeam(current, team);

  // База не ответила -- что в ней лежит, неизвестно, и писать поверх нельзя: останется кука.
  if (found && hasPersistence() && session) {
    // Best effort: a database that cannot take it must not fail the request.
    await setWatchlist(session, teams).catch(() => null);
  }

  const response = NextResponse.json({ teams });
  response.cookies.set({
    name: WATCHLIST_COOKIE,
    value: serializeWatchlist(teams),
    path: '/',
    maxAge: WATCHLIST_COOKIE_MAX_AGE,
    sameSite: 'lax',
  });
  return response;
}
