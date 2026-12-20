/**
 * Render Cron Job that calls `/api/scan`, the job that actually recomputes
 * Team Rating (standings, records) and writes it to Postgres.
 *
 * Missing until now: `vercel.json` has had a cron for this since the site
 * ran on Vercel, but `render.yaml` only ever replaced the Vercel cron for
 * `/api/pulse` (season snapshot deltas) -- `/api/pulse` never touches the
 * rating. On Render alone, nothing was calling `/api/scan` at all, so the
 * rating stayed exactly as it was the day of the last manual call.
 */
const origin = process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:3000';
const secret = process.env.CRON_SECRET ?? '';
const query = process.env.SCAN_LIVE === '1' ? '?live=1' : '';

try {
  const response = await fetch(`${origin}/api/scan${query}`, {
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });

  const body = await response.text();
  console.log(`[scan] ${response.status} ${body.slice(0, 600)}`);

  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error('[scan] call failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
