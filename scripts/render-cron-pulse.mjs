/**
 * Render Cron Job, running `node scripts/render-cron-pulse.mjs` every 15 minutes.
 *
 * Replaces `netlify/functions/pulse.mjs` on Render -- same job, same reasoning:
 * all the work lives in `/api/pulse`, this script only calls it, so a manual
 * call and a scheduled one run identical code. Render exposes the service's
 * own URL to its cron jobs as RENDER_EXTERNAL_URL when they share the same
 * repo/service group; APP_URL is a manual override for any other setup.
 */
const origin = process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:3000';
const secret = process.env.CRON_SECRET ?? '';

try {
  const response = await fetch(`${origin}/api/pulse`, {
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });

  const body = await response.text();
  console.log(`[pulse] ${response.status} ${body.slice(0, 600)}`);

  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error('[pulse] call failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
