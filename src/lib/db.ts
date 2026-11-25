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

/** Run a persistence side effect that must never break a request. */
export async function persist<T>(label: string, work: (db: PrismaClient) => Promise<T>): Promise<T | null> {
  const db = getDb();
  if (!db) return null;
  try {
    return await work(db);
  } catch (error) {
    console.warn(`[db] ${label} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}
