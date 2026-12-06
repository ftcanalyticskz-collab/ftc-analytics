import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Prisma } from '@prisma/client';
import { liveDb } from './db';
import type { MatchCard } from './cards';

/**
 * То, что сайт знает про турнир, но чего не публикует ни один провайдер.
 *
 * Трансляция у FTC Events есть не всегда: в Казахстане её чаще объявляют в
 * чате организаторов, чем заводят в систему. Жёлтые и красные карточки не
 * публикуются вовсе -- ни FTC Events, ни FTC Scout не отдают их полем, только
 * дисквалификацию по итогу. И то и другое знает человек в зале, поэтому и
 * вводится человеком, на закрытой паролем странице, а не выдумывается
 * сайтом.
 *
 * Хранилище -- та же база Postgres, что и у всего остального: она уже
 * подключена к проекту, и записи переживают деплой. До переезда на Vercel
 * здесь были Netlify Blobs; на Vercel их нет, вызов падал, запись уходила в
 * запасной файл -- а файловая система функции доступна только на чтение, и
 * «Сохранить» молча не сохраняло ничего.
 *
 * Файл остался запасным путём для разработки без базы: страницу надо уметь
 * проверить, не поднимая Postgres.
 */

export type { CardKind, MatchCard } from './cards';

export interface EventOverride {
  /** Ссылка на трансляцию, если организаторы дали её мимо FTC Events. */
  stream?: string | null;
  /** Карточки по ключу матча: `qualification-0-12`. */
  cards?: Record<string, MatchCard[]>;
  /** Сколько мест на следующий этап у этого турнира. */
  slots?: number | null;
}

export interface AdminData {
  events: Record<string, EventOverride>;
  updatedAt: string | null;
}

const EMPTY: AdminData = { events: {}, updatedAt: null };

/** Локальный файл для разработки без базы. */
const LOCAL = join(process.cwd(), '.data', 'admin.json');

function cardsOf(value: unknown): Record<string, MatchCard[]> {
  return value && typeof value === 'object' ? (value as Record<string, MatchCard[]>) : {};
}

function normalize(value: unknown): AdminData {
  if (!value || typeof value !== 'object') return EMPTY;
  const raw = value as Partial<AdminData>;
  return {
    events: raw.events && typeof raw.events === 'object' ? raw.events : {},
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

async function readFileData(): Promise<AdminData> {
  try {
    return normalize(JSON.parse(await readFile(LOCAL, 'utf8')));
  } catch {
    return EMPTY;
  }
}

/**
 * Колонка появилась позже клиента Prisma: пока `prisma generate` не прошёл
 * (на деплое он в сборке), типы о ней не знают, а строка её уже несёт.
 */
function slotsOf(row: unknown): number | null {
  const value = (row as { slots?: unknown }).slots;
  return typeof value === 'number' ? value : null;
}

/**
 * Колонки `slots` может ещё не быть в базе: схему применяет сборка
 * (`prisma db push`), а код приезжает с тем же деплоем. В это окно Prisma
 * валит весь запрос, и без этого отбора вместе с квотой пропадали бы и
 * трансляции, и карточки -- то есть всё, что админ уже ввёл.
 */
const WITHOUT_SLOTS = { code: true, stream: true, cards: true, updatedAt: true } as const;

function missingSlots(error: unknown): boolean {
  return error instanceof Error && /admin_overrides\.slots/.test(error.message);
}

export async function readAdminData(): Promise<AdminData> {
  const db = await liveDb();
  if (!db) return readFileData();

  try {
    const rows = await db.adminOverride.findMany();
    const events: Record<string, EventOverride> = {};
    let latest: Date | null = null;

    for (const row of rows) {
      events[row.code] = { stream: row.stream, slots: slotsOf(row), cards: cardsOf(row.cards) };
      if (!latest || row.updatedAt > latest) latest = row.updatedAt;
    }

    return { events, updatedAt: latest ? latest.toISOString() : null };
  } catch (error) {
    if (missingSlots(error)) {
      const rows = await db.adminOverride.findMany({ select: WITHOUT_SLOTS });
      const events: Record<string, EventOverride> = {};
      let latest: Date | null = null;

      for (const row of rows) {
        events[row.code] = { stream: row.stream, slots: null, cards: cardsOf(row.cards) };
        if (!latest || row.updatedAt > latest) latest = row.updatedAt;
      }

      return { events, updatedAt: latest ? latest.toISOString() : null };
    }

    // Без базы страница должна открываться, пусть и пустой.
    console.warn('[adminStore] read failed:', error instanceof Error ? error.message : error);
    return EMPTY;
  }
}

export interface PendingLogo {
  id: string;
  teamNumber: number;
  fileName: string;
  mimeType: string;
  byteSize: number;
  dataUrl: string;
  createdAt: string;
}

/** Логотипы, присланные с профилей команд и ещё не разобранные. */
export async function pendingLogos(): Promise<PendingLogo[]> {
  const db = await liveDb();
  if (!db) return [];

  try {
    const rows = await db.logoSubmission.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    return rows.map((row) => ({
      id: row.id,
      teamNumber: row.teamNumber,
      fileName: row.fileName,
      mimeType: row.mimeType,
      byteSize: row.byteSize,
      dataUrl: `data:${row.mimeType};base64,${Buffer.from(row.imageData).toString('base64')}`,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (error) {
    console.warn('[adminStore] pendingLogos failed:', error instanceof Error ? error.message : error);
    return [];
  }
}

/** Отметить логотип разобранным без публикации: админ посмотрел и отклонил. */
export async function reviewLogo(id: string): Promise<boolean> {
  const db = await liveDb();
  if (!db) return false;

  try {
    await db.logoSubmission.update({ where: { id }, data: { status: 'reviewed' } });
    return true;
  } catch (error) {
    console.warn('[adminStore] reviewLogo failed:', error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * Опубликовать логотип: `/api/avatar` начинает отдавать его этой команде сразу,
 * без похода руками в `public/team-logos` и без деплоя.
 *
 * У команды бывает только один опубликованный логотип -- старый, если был,
 * снимается тем же запросом, чтобы в базе не копились прошлые решения по одной
 * команде.
 */
export async function approveLogo(id: string): Promise<boolean> {
  const db = await liveDb();
  if (!db) return false;

  try {
    const submission = await db.logoSubmission.findUnique({ where: { id }, select: { teamNumber: true } });
    if (!submission) return false;

    await db.$transaction([
      db.logoSubmission.updateMany({
        where: { teamNumber: submission.teamNumber, status: 'approved' },
        data: { status: 'reviewed' },
      }),
      db.logoSubmission.update({ where: { id }, data: { status: 'approved' } }),
    ]);
    return true;
  } catch (error) {
    console.warn('[adminStore] approveLogo failed:', error instanceof Error ? error.message : error);
    return false;
  }
}

/** Опубликованный логотип команды, если админ его одобрил. */
export async function approvedLogo(teamNumber: number): Promise<{ body: Buffer; type: string } | null> {
  const db = await liveDb();
  if (!db) return null;

  try {
    const row = await db.logoSubmission.findFirst({
      where: { teamNumber, status: 'approved' },
      select: { imageData: true, mimeType: true },
    });
    return row ? { body: Buffer.from(row.imageData), type: row.mimeType } : null;
  } catch (error) {
    console.warn('[adminStore] approvedLogo failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Что админ задал для одного турнира. Пустой объект, когда ничего. */
export async function getEventOverride(code: string): Promise<EventOverride> {
  const key = code.toUpperCase();
  const db = await liveDb();
  if (!db) return (await readFileData()).events[key] ?? {};

  try {
    const row = await db.adminOverride.findUnique({ where: { code: key } });
    return row ? { stream: row.stream, slots: slotsOf(row), cards: cardsOf(row.cards) } : {};
  } catch (error) {
    if (missingSlots(error)) {
      const row = await db.adminOverride.findUnique({ where: { code: key }, select: WITHOUT_SLOTS });
      return row ? { stream: row.stream, slots: null, cards: cardsOf(row.cards) } : {};
    }

    console.warn('[adminStore] read failed:', error instanceof Error ? error.message : error);
    return {};
  }
}

/**
 * Заменить запись одного турнира.
 *
 * Целиком, а не по полю: правит её один человек с одной страницы, и слияние
 * частей добавило бы случаев, которых здесь не бывает.
 *
 * Возвращает `false`, когда сохранить не вышло: админка показывает это
 * словами, а не делает вид, что всё записано.
 */
export async function saveEventOverride(code: string, patch: EventOverride): Promise<boolean> {
  const key = code.toUpperCase();
  const db = await liveDb();

  if (db) {
    try {
      const current = await db.adminOverride.findUnique({ where: { code: key } });
      // Prisma описывает колонку Json как InputJsonValue, а наш словарь
      // карточек под него не подходит по форме, хотя им и является.
      const next = {
        stream: patch.stream ?? null,
        slots: patch.slots ?? null,
        cards: (patch.cards ?? cardsOf(current?.cards)) as unknown as Prisma.InputJsonValue,
      };
      await db.adminOverride.upsert({
        where: { code: key },
        create: { code: key, ...next },
        update: next,
      });
      return true;
    } catch (error) {
      console.warn('[adminStore] write failed:', error instanceof Error ? error.message : error);
      return false;
    }
  }

  const data = await readFileData();
  const body: AdminData = {
    events: { ...data.events, [key]: { ...data.events[key], ...patch } },
    updatedAt: new Date().toISOString(),
  };

  try {
    await mkdir(dirname(LOCAL), { recursive: true });
    await writeFile(LOCAL, JSON.stringify(body, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}
