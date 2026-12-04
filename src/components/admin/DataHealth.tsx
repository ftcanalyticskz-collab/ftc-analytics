import { getDataHealth } from '@/lib/dataHealth';
import type { Dict } from '@/lib/i18n';
import { Badge, Panel, Stat } from '@/components/ui';

/** "5m ago", "2h ago", "3d ago" -- coarse on purpose, this is a health check, not a clock. */
function ago(iso: string, never: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return never;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export async function DataHealth({ season, t }: { season: number; t: Dict }) {
  const health = await getDataHealth(season);

  return (
    <Panel title={t.admin.healthTitle} bodyClassName="space-y-3">
      <p className="text-[12px] text-dim">{t.admin.healthHint}</p>

      {!health.dbUp ? (
        <p className="text-[13.5px] text-magma">{t.admin.healthDbDown}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label={t.admin.healthLastSync}
              value={health.lastSuccessfulSync ? ago(health.lastSuccessfulSync, t.admin.healthNever) : t.admin.healthNever}
              tone={health.lastSuccessfulSync ? 'good' : 'bad'}
              size="sm"
            />
            <Stat
              label={t.admin.healthLastAttempt}
              value={health.lastAttemptedSync ? ago(health.lastAttemptedSync, t.admin.healthNever) : t.admin.healthNever}
              size="sm"
            />
            <Stat label={t.admin.healthOk24h} value={health.okLast24h} tone="good" size="sm" />
            <Stat
              label={t.admin.healthFailed24h}
              value={health.failedLast24h}
              tone={health.failedLast24h > 0 ? 'bad' : 'default'}
              size="sm"
            />
            <Stat label={t.admin.healthSettled} value={health.eventsSettled} size="sm" />
            <Stat label={t.admin.healthPending} value={health.eventsPending} size="sm" />
            <Stat
              label={t.admin.healthCache}
              value={`${health.cache.entries} / ${health.cache.maxEntries}`}
              size="sm"
            />
          </div>

          <div>
            <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-dim">
              {t.admin.healthRecent}
            </h3>
            {health.recent.length === 0 ? (
              <p className="text-[13px] text-dim">{t.admin.healthNoLogs}</p>
            ) : (
              <ul className="scroll-thin max-h-72 space-y-1 overflow-auto">
                {health.recent.map((row, index) => (
                  <li
                    key={`${row.createdAt}:${index}`}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[12.5px]"
                  >
                    <Badge tone={row.status === 'ok' ? 'flare' : 'magma'}>{row.status}</Badge>
                    <span className="font-mono text-dim">{row.source}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">
                      {row.scope} · {row.key}
                    </span>
                    {row.records !== null && <span className="text-dim">{row.records} rows</span>}
                    {row.durationMs !== null && <span className="text-dim">{row.durationMs}ms</span>}
                    <span className="text-dim">{ago(row.createdAt, t.admin.healthNever)}</span>
                    {row.message && <span className="w-full truncate text-magma">{row.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
