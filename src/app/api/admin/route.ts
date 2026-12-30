import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  ADMIN_COOKIE,
  ADMIN_COOKIE_MAX_AGE,
  adminPassword,
  adminToken,
  isAdminPassword,
  isAdminToken,
} from '@/lib/adminAuth';
import { cacheInvalidate } from '@/lib/cache';
import { isEventCode } from '@/lib/eventWatch';
import { saveEventOverride, reviewLogo, approveLogo, type CardKind, type MatchCard } from '@/lib/adminStore';

export const dynamic = 'force-dynamic';

/** Ссылка на трансляцию -- только http(s) и только разумной длины. */
function cleanStream(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0) return null;
  if (text.length > 500) return null;

  try {
    const url = new URL(text);
    // `javascript:` и `data:` в ссылке на трансляции -- это уже не трансляция.
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function cleanCards(value: unknown): Record<string, MatchCard[]> | null {
  if (!value || typeof value !== 'object') return null;

  const out: Record<string, MatchCard[]> = {};
  for (const [key, list] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[a-z]+-\d+-\d+$/.test(key)) continue;
    if (!Array.isArray(list)) continue;

    const cards = list
      .map((entry) => entry as { team?: unknown; card?: unknown })
      .filter(
        (entry): entry is { team: number; card: CardKind } =>
          Number.isInteger(entry.team) &&
          (entry.team as number) > 0 &&
          (entry.team as number) < 100000 &&
          (entry.card === 'yellow' || entry.card === 'red'),
      )
      .map((entry) => ({ team: entry.team, card: entry.card }))
      .slice(0, 8);

    // Пустой список -- это «карточек нет», и запись о матче просто уходит.
    if (cards.length > 0) out[key] = cards;
  }

  return out;
}

export async function GET(): Promise<NextResponse> {
  const admin = isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
  return NextResponse.json({ admin, configured: adminPassword() !== null });
}

/**
 * Сколько мест турниру выделено.
 *
 * Пусто -- значит «как обычно», и страница берёт значение по умолчанию. Ноль
 * здесь настоящий: бывает турнир, с которого дальше не выходит никто.
 */
function cleanSlots(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 64) return null;
  return n;
}

/**
 * Пять неверных паролей с одного адреса -- и четверть часа перерыва.
 * shortcut: счёт в памяти одного экземпляра; если админов станет больше одного, вынести в базу.
 */
const TRIES = 5, PAUSE_MS = 15 * 60_000;
const wrong = new Map<string, { n: number; until: number }>();

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'logout') {
    const response = NextResponse.json({ admin: false });
    response.cookies.set({ name: ADMIN_COOKIE, value: '', path: '/', maxAge: 0 });
    return response;
  }

  if (action === 'login') {
    if (adminPassword() === null) {
      return NextResponse.json({ error: 'notConfigured' }, { status: 503 });
    }
    // На Render адрес посетителя ставит прокси, подделать его нельзя; x-forwarded-for -- запасной.
    const who = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local', now = Date.now();
    const seen = wrong.get(who), tries = seen && seen.until > now ? seen.n : 0;
    if (tries >= TRIES) return NextResponse.json({ error: 'tooManyTries' }, { status: 429 });
    if (!isAdminPassword(body.password)) {
      if (wrong.size > 5000) wrong.clear();
      wrong.set(who, { n: tries + 1, until: now + PAUSE_MS });
      await new Promise((r) => setTimeout(r, 700));
      return NextResponse.json({ error: 'wrongPassword' }, { status: 401 });
    }

    wrong.delete(who);
    const response = NextResponse.json({ admin: true });
    response.cookies.set({
      name: ADMIN_COOKIE,
      value: adminToken(adminPassword()!),
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: ADMIN_COOKIE_MAX_AGE,
    });
    return response;
  }

  // Всё остальное -- запись, и она только для вошедшего.
  if (!isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (action === 'save') {
    if (!isEventCode(body.code)) {
      return NextResponse.json({ error: 'badCode' }, { status: 400 });
    }

    const cards = cleanCards(body.cards);
    const saved = await saveEventOverride(String(body.code), {
      stream: cleanStream(body.stream),
      slots: cleanSlots(body.slots),
      ...(cards ? { cards } : {}),
    });

    // A new stream link or shift moves the matches in the video.
    if (saved) for (const k of ['concept-clip:', 'concept-cbest:']) cacheInvalidate(k);

    return saved
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'saveFailed' }, { status: 500 });
  }

  if (action === 'reviewLogo') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) return NextResponse.json({ error: 'badId' }, { status: 400 });

    const ok = await reviewLogo(id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'saveFailed' }, { status: 500 });
  }

  if (action === 'approveLogo') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) return NextResponse.json({ error: 'badId' }, { status: 400 });

    const ok = await approveLogo(id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'saveFailed' }, { status: 500 });
  }

  return NextResponse.json({ error: 'badAction' }, { status: 400 });
}
