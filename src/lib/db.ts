import { config } from './config';
import type { PrismaClient } from '@prisma/client';

/**
 * Prisma is optional. With no DATABASE_URL the Command Center runs straight off
 * the providers and an in-process cache; with one, every synced payload and
 * every derived dossier is persisted. Call sites must handle `null`.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient | null };

let warned = false;

export function getDb(): PrismaClient | null {
  if (!config.database.enabled) return null;
  if (globalForPrisma.prisma !== undefined) return globalForPrisma.prisma;

  try {
    // Required lazily so a project without `prisma generate` run still boots.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { PrismaClient: Client } = require('@prisma/client') as { PrismaClient: new () => PrismaClient };
    globalForPrisma.prisma = new Client();
  } catch (error) {
    if (!warned) {
      warned = true;
      console.warn('[db] Prisma client unavailable -- run `npm run db:generate`. Continuing without persistence.');
    }
    globalForPrisma.prisma = null;
  }

  return globalForPrisma.prisma ?? null;
}

/**
 * Whether anything can actually be stored.
 *
 * Features that only make sense with storage -- the watchlist -- ask first, so
 * they can say so instead of accepting input and silently dropping it.
 */
export function hasPersistence(): boolean {
  return getDb() !== null;
}

/**
 * Жив ли сервер базы -- вопрос отдельный от того, настроен ли он.
 *
 * `getDb()` отвечает «есть ли клиент», и на лежащем Postgres он по-прежнему
 * отдаёт клиент. Каждый запрос после этого ждёт мёртвый сокет столько,
 * сколько отпущено драйверу, а запросов на странице десятки: профиль команды
 * собирался две минуты и не говорил ни слова -- ни ошибки, ни пустого
 * состояния, просто долго.
 *
 * Поэтому живость проверяется дешёвым `SELECT 1` с коротким сроком и
 * запоминается на десять секунд. На здоровой базе это один лишний запрос в
 * десять секунд; на лежащей -- одна попытка вместо сотни, и страница
 * собирается из провайдера сразу, как будто хранилища нет вовсе.
 */
// Холодное соединение с удалённой базой открывается ~3,2 с: при 3 с проверка
// объявляла живую базу мёртвой, и главная выходила пустой.
const PROBE_TIMEOUT_MS = 8_000;

/**
 * Первой проверке времени даётся больше.
 *
 * В первый запрос к базе входит не только сам `SELECT 1`, но и запуск движка
 * Prisma и установка соединения: на холодном процессе это секунды, а не
 * миллисекунды. С общим полуторасекундным потолком первая проверка почти
 * всегда не успевала, база объявлялась мёртвой, и страница собиралась из
 * провайдера -- то есть пустой, если провайдер недоступен. Отсюда и бралось
 * «рейтинг ещё не опубликован» на живой базе с шестью тысячами команд.
 */
const FIRST_PROBE_TIMEOUT_MS = 10_000;
const PROBE_TTL_MS = 10_000;

/**
 * Состояние проверки живёт на `globalThis`, рядом с самим клиентом.
 *
 * В модуле его держать нельзя: в разработке Next собирает маршруты по
 * отдельности, у каждого выходит своя копия модуля со своим счётчиком, и
 * «пожаловаться один раз» превращается в жалобу на каждый маршрут. Проверено:
 * до переноса на лежащей базе в лог уходило три одинаковых строки подряд.
 */
const probeState = ((globalThis as unknown as { ftcDbProbe?: Probe }).ftcDbProbe ??= {
  at: 0,
  live: false,
  running: null,
});

interface Probe {
  at: number;
  live: boolean;
  running: Promise<boolean> | null;
}

export async function databaseLive(): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  if (probeState.at > 0 && Date.now() - probeState.at < PROBE_TTL_MS) return probeState.live;
  // Проверка идёт -- ждём её, а не заводим вторую: иначе первый же холодный
  // заход выпускает в мёртвый сокет столько проверок, сколько на странице
  // обращений к хранилищу.
  if (probeState.running) return probeState.running;

  probeState.running = (async () => {
    const was = probeState.live;
    const first = probeState.at === 0;
    try {
      const limit = first ? FIRST_PROBE_TIMEOUT_MS : PROBE_TIMEOUT_MS;
      await Promise.race([
        db.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error('probe timeout')), limit)),
      ]);
      if (!was && !first) console.info('[db] сервер базы снова отвечает');
      probeState.live = true;
    } catch (error) {
      // Жалуемся на переходе, а не каждые десять секунд: иначе лог за ночь
      // состоит из одной строки, и в нём не видно ничего другого.
      if (was || first) {
        console.warn(
          `[db] сервер базы не отвечает (${error instanceof Error ? error.message : error}); ` +
            'страницы собираются без хранилища',
        );
      }
      probeState.live = false;
    } finally {
      probeState.at = Date.now();
      probeState.running = null;
    }
    return probeState.live;
  })();

  return probeState.running;
}

/** Клиент -- только если сервер действительно отвечает. */
export async function liveDb(): Promise<PrismaClient | null> {
  return (await databaseLive()) ? getDb() : null;
}

/*
 * Отдельный клиент для страниц нового дизайна. Старый код пишет журнал
 * синхронизации на каждый запрос к FIRST и занимает весь общий пул (5
 * соединений): тогда проверка базы не успевала, и главная выходила пустой.
 * Свой пул в 3 соединения старый код занять не может. Проверки «жива ли
 * база» здесь нет: запрос либо выполнится, либо упадёт, и это видно сразу.
 */
const globalForConcept = globalThis as unknown as { conceptPrisma?: PrismaClient | null };
export function conceptDb(): PrismaClient | null {
  if (!config.database.enabled) return null;
  if (globalForConcept.conceptPrisma !== undefined) return globalForConcept.conceptPrisma;
  const url = process.env.DATABASE_URL;
  try {
    const { PrismaClient: Client } = require('@prisma/client') as {
      PrismaClient: new (o?: { datasources?: { db?: { url?: string } } }) => PrismaClient };
    const own = url ? url.replace(/([?&])connection_limit=\d+/, '$1connection_limit=3') : undefined;
    globalForConcept.conceptPrisma = new Client(own ? { datasources: { db: { url: own } } } : undefined);
  } catch {
    globalForConcept.conceptPrisma = null;
  }
  return globalForConcept.conceptPrisma;
}

/** Run a persistence side effect that must never break a request. */
export async function persist<T>(label: string, work: (db: PrismaClient) => Promise<T>): Promise<T | null> {
  const db = await liveDb();
  if (!db) return null;
  try {
    return await work(db);
  } catch (error) {
    console.warn(`[db] ${label} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}
