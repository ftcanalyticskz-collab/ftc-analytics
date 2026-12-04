import { cacheStats } from './cache';
import { liveDb } from './db';

/**
 * Admin-only snapshot of how fresh the data actually is.
 *
 * Grew out of a real complaint: numbers disagreeing between pages, old
 * figures sticking around after FIRST published new ones, with no way to
 * tell -- from the outside -- whether the background scan was even running.
 * Nothing here is computed; it's a read of the same `sync_logs` and
 * `season_scan_state` tables `seasonStore.ts` already writes to, plus this
 * one process's own in-memory cache. The cache figure is explicitly scoped
 * to this process: each warm serverless instance keeps its own copy, so two
 * requests landing on different instances can legitimately disagree for as
 * long as a TTL window -- that asymmetry is the most likely source of the
 * "different pages, different numbers" reports, and this panel exists to
 * make it visible instead of mysterious, not to paper over it.
 */

export interface SyncLogRow {
  scope: string;
  key: string;
  source: string;
  status: string;
  durationMs: number | null;
  records: number | null;
  message: string | null;
  createdAt: string;
}

export interface DataHealthReport {
  dbUp: boolean;
  lastSuccessfulSync: string | null;
  lastAttemptedSync: string | null;
  okLast24h: number;
  failedLast24h: number;
  eventsSettled: number;
  eventsPending: number;
  recent: SyncLogRow[];
  cache: { entries: number; maxEntries: number };
}

export async function getDataHealth(season: number): Promise<DataHealthReport> {
  const cache = cacheStats();
  const db = await liveDb();

  if (!db) {
    return {
      dbUp: false,
      lastSuccessfulSync: null,
      lastAttemptedSync: null,
      okLast24h: 0,
      failedLast24h: 0,
      eventsSettled: 0,
      eventsPending: 0,
      recent: [],
      cache,
    };
  }

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [lastOk, lastAny, okLast24h, failedLast24h, eventsSettled, eventsPending, recent] = await Promise.all([
    db.syncLog.findFirst({ where: { status: 'ok' }, orderBy: { createdAt: 'desc' } }),
    db.syncLog.findFirst({ orderBy: { createdAt: 'desc' } }),
    db.syncLog.count({ where: { status: 'ok', createdAt: { gte: dayAgo } } }),
    db.syncLog.count({ where: { status: { not: 'ok' }, createdAt: { gte: dayAgo } } }),
    db.seasonScanState.count({ where: { season, settled: true } }),
    db.seasonScanState.count({ where: { season, settled: false } }),
    db.syncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);

  return {
    dbUp: true,
    lastSuccessfulSync: lastOk?.createdAt.toISOString() ?? null,
    lastAttemptedSync: lastAny?.createdAt.toISOString() ?? null,
    okLast24h,
    failedLast24h,
    eventsSettled,
    eventsPending,
    recent: recent.map((row) => ({
      scope: row.scope,
      key: row.key,
      source: row.source,
      status: row.status,
      durationMs: row.durationMs,
      records: row.records,
      message: row.message,
      createdAt: row.createdAt.toISOString(),
    })),
    cache,
  };
}
