import { NextResponse } from 'next/server';
import { LANG_COOKIE, isLang } from '@/lib/i18n';
import { isTheme, SEASON_COOKIE, THEME_COOKIE } from '@/lib/prefs';
import { isKnownSeason, CURRENT_SEASON } from '@/lib/seasons';
import { rememberTeam } from '@/lib/persistence';

export const dynamic = 'force-dynamic';

/**
 * Stores interface preferences. A cookie can only be written from a route
 * handler or middleware in the App Router, and the pages that read them are
 * server components -- including the root layout, which has no access to the
 * query string and so could not learn the season any other way.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => ({}))) as {
    lang?: string;
    season?: number | string;
    team?: number | string;
    theme?: string;
  };

  const response = NextResponse.json({ ok: true });
  let touched = false;

  if (body.lang !== undefined) {
    if (!isLang(body.lang)) return NextResponse.json({ error: 'Unsupported language.' }, { status: 400 });
    response.cookies.set(LANG_COOKIE, body.lang, cookieOptions());
    touched = true;
  }

  if (body.season !== undefined) {
    const season = Number.parseInt(String(body.season), 10);
    if (!isKnownSeason(season)) return NextResponse.json({ error: 'Unknown season.' }, { status: 400 });
    // Session-long, unlike language and theme.
    //
    // Those are preferences; a season is where you happen to be looking. Stored
    // for a year here, it outlived the visit and quietly reopened the site on
    // last year's game -- which the middleware was already careful not to do,
    // and this endpoint then undid.
    response.cookies.set(SEASON_COOKIE, String(season), cookieOptions({ session: true }));
    touched = true;
  }

  if (body.theme !== undefined) {
    if (!isTheme(body.theme)) return NextResponse.json({ error: 'Unknown theme.' }, { status: 400 });
    response.cookies.set(THEME_COOKIE, body.theme, cookieOptions());
    touched = true;
  }

  if (body.team !== undefined) {
    const team = Number.parseInt(String(body.team), 10);
    if (!Number.isFinite(team) || team < 1 || team > 99999) {
      return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
    }
    // The followed team is stored per anonymous session, not in a cookie, so it
    // survives across devices once a real sign-in exists.
    const session = request.headers.get('cookie')?.match(/ftc_session=([^;]+)/)?.[1];
    await rememberTeam(session, team, CURRENT_SEASON, false);
    touched = true;
  }

  if (!touched) return NextResponse.json({ error: 'Nothing to set.' }, { status: 400 });
  return response;
}

function cookieOptions({ session = false }: { session?: boolean } = {}) {
  return {
    httpOnly: false,
    sameSite: 'lax' as const,
    path: '/',
    // No max-age makes it last the browser session and no longer.
    ...(session ? {} : { maxAge: 60 * 60 * 24 * 365 }),
    secure: process.env.NODE_ENV === 'production',
  };
}
