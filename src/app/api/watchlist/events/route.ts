import { NextResponse } from 'next/server';
import {
  EVENTS_COOKIE,
  EVENTS_COOKIE_MAX_AGE,
  isEventCode,
  parseEvents,
  serializeEvents,
  withEvent,
  withoutEvent,
} from '@/lib/eventWatch';

export const dynamic = 'force-dynamic';

function cookieFrom(request: Request, name: string): string | undefined {
  return request.headers.get('cookie')?.match(new RegExp(`${name}=([^;]+)`))?.[1];
}

/** Турниры, отмеченные в этом браузере. */
export async function GET(request: Request): Promise<NextResponse> {
  return NextResponse.json({ events: parseEvents(cookieFrom(request, EVENTS_COOKIE)) });
}

/**
 * Добавить или убрать один турнир.
 *
 * По одному, а не «заменить весь список»: две открытые вкладки иначе молча
 * затирали бы правки друг друга.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => ({}))) as { code?: unknown; action?: string };

  if (!isEventCode(body.code)) {
    return NextResponse.json({ error: 'Invalid event code.' }, { status: 400 });
  }

  const code = String(body.code).trim().toUpperCase();
  const current = parseEvents(cookieFrom(request, EVENTS_COOKIE));
  const events = body.action === 'remove' ? withoutEvent(current, code) : withEvent(current, code);

  const response = NextResponse.json({ events });
  response.cookies.set({
    name: EVENTS_COOKIE,
    value: serializeEvents(events),
    path: '/',
    maxAge: EVENTS_COOKIE_MAX_AGE,
    sameSite: 'lax',
  });
  return response;
}
