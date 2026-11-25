#!/usr/bin/env node
/**
 * Validate FTC Events credentials and report, endpoint by endpoint, exactly
 * what the official API gives this team.
 *
 *   node scripts/check-ftc-events.mjs [teamNumber] [season]
 *
 * Run this the moment credentials arrive. Nothing in the dashboard tells you
 * whether a 401 is a bad token or an unregistered one, and several of these
 * endpoints answer "200 with an empty list" when a parameter is subtly wrong --
 * which is indistinguishable from an event that simply has no data yet. This
 * script separates those cases.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// --- .env (no dependency on the Next runtime) -------------------------------
function loadEnv() {
  try {
    const text = readFileSync(path.join(process.cwd(), '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (!(match[1] in process.env) || !process.env[match[1]]) process.env[match[1]] = value;
    }
  } catch {
    // No .env is fine if the variables are already exported.
  }
}
loadEnv();

const USERNAME = process.env.FTC_EVENTS_USERNAME ?? '';
const TOKEN = process.env.FTC_EVENTS_TOKEN ?? '';
const BASE = process.env.FTC_EVENTS_BASE_URL ?? 'https://ftc-api.firstinspires.org/v2.0';
const TEAM = Number.parseInt(process.argv[2] ?? process.env.NEXT_PUBLIC_DEFAULT_TEAM ?? '32728', 10);
const SEASON = Number.parseInt(process.argv[3] ?? '', 10) || seasonNow();

function seasonNow(now = new Date()) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

if (!USERNAME || !TOKEN) {
  console.error(
    [
      'No FTC Events credentials found.',
      '',
      '  1. Request access:  https://ftc-events.firstinspires.org/services/API',
      '     FIRST emails you a username and an authorization token.',
      '  2. Put them in .env:',
      '       FTC_EVENTS_USERNAME=your-username',
      '       FTC_EVENTS_TOKEN=the-token-from-the-email',
      '  3. Re-run this script.',
      '',
      'The app works without them -- official data falls back to the FTC Scout',
      'mirror -- but awards and alliance selection need the official API.',
    ].join('\n'),
  );
  process.exit(2);
}

const auth = `Basic ${Buffer.from(`${USERNAME}:${TOKEN}`).toString('base64')}`;

async function call(label, pathname, { expect = 'array', key } = {}) {
  const url = `${BASE}${pathname}`;
  const started = Date.now();
  let response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json', Authorization: auth } });
  } catch (error) {
    return { label, pathname, status: 'TRANSPORT', detail: error instanceof Error ? error.message : 'failed' };
  }

  const ms = Date.now() - started;
  const text = await response.text();

  if (!response.ok) {
    return {
      label,
      pathname,
      status: String(response.status),
      ms,
      detail:
        response.status === 401
          ? 'Unauthorized -- username or token rejected.'
          : response.status === 404
            ? 'Not found -- wrong path, or no data for this season/event.'
            : text.slice(0, 160),
    };
  }

  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return { label, pathname, status: 'NON-JSON', ms, detail: text.slice(0, 160) };
  }

  if (expect === 'array') {
    const rows = key ? body?.[key] : body;
    const count = Array.isArray(rows) ? rows.length : null;
    return {
      label,
      pathname,
      status: 'ok',
      ms,
      count,
      detail:
        count === null
          ? `200 but no "${key}" array -- keys: ${Object.keys(body ?? {}).join(', ') || 'none'}`
          : count === 0
            ? '200 but empty -- no data published, or a parameter the API silently ignores'
            : `${count} row(s)`,
      sample: Array.isArray(rows) && rows.length ? rows[0] : null,
    };
  }

  return { label, pathname, status: 'ok', ms, detail: 'responded', sample: body };
}

console.log(`FTC Events API check -- team ${TEAM}, season ${SEASON}`);
console.log(`  base     ${BASE}`);
console.log(`  username ${USERNAME.slice(0, 3)}${'*'.repeat(Math.max(0, USERNAME.length - 3))}`);
console.log('');

// Which event to probe: the team's most recent one this season.
const eventsResult = await call('events (team)', `/${SEASON}/events?teamNumber=${TEAM}`, { key: 'events' });
let eventCode = process.env.FTC_CHECK_EVENT ?? null;
if (!eventCode && eventsResult.status === 'ok' && eventsResult.sample) {
  eventCode = eventsResult.sample.code ?? null;
}

const checks = [eventsResult];

if (eventCode) {
  checks.push(
    await call('rankings', `/${SEASON}/rankings/${eventCode}`, { key: 'rankings' }),
    await call('schedule (Qualification)', `/${SEASON}/schedule/${eventCode}?tournamentLevel=Qualification`, { key: 'schedule' }),
    await call('schedule (qual, legacy)', `/${SEASON}/schedule/${eventCode}?tournamentLevel=qual`, { key: 'schedule' }),
    await call('matches (Qualification)', `/${SEASON}/matches/${eventCode}?tournamentLevel=Qualification`, { key: 'matches' }),
    await call('matches (Playoff)', `/${SEASON}/matches/${eventCode}?tournamentLevel=Playoff`, { key: 'matches' }),
    await call('awards (event)', `/${SEASON}/awards/${eventCode}`, { key: 'awards' }),
    await call('alliances', `/${SEASON}/alliances/${eventCode}`, { key: 'alliances' }),
  );
}

checks.push(await call('awards (team)', `/${SEASON}/awards/${TEAM}`, { key: 'awards' }));

const pad = Math.max(...checks.map((check) => check.label.length));
let failures = 0;
let empties = 0;

for (const check of checks) {
  const mark = check.status === 'ok' ? (check.count === 0 ? '~' : '+') : 'x';
  if (check.status !== 'ok') failures += 1;
  else if (check.count === 0) empties += 1;
  console.log(`  ${mark} ${check.label.padEnd(pad)}  ${String(check.status).padEnd(9)} ${check.detail}`);
}

console.log('');
if (eventCode) console.log(`  probed event: ${eventCode}`);

// The two tournamentLevel spellings, compared head to head.
const full = checks.find((c) => c.label === 'schedule (Qualification)');
const legacy = checks.find((c) => c.label === 'schedule (qual, legacy)');
if (full && legacy && full.status === 'ok' && legacy.status === 'ok') {
  if (full.count && !legacy.count) console.log('  tournamentLevel: "Qualification" works, "qual" returns nothing (as expected).');
  else if (!full.count && legacy.count) console.log('  tournamentLevel: "qual" works and "Qualification" does NOT -- tell the maintainer, the client prefers the long form.');
  else if (full.count && legacy.count) console.log('  tournamentLevel: both spellings work.');
  else console.log('  tournamentLevel: neither spelling returned rows -- this event may have no published schedule.');
}

if (failures > 0) {
  console.log(`\n  ${failures} endpoint(s) failed. A 401 everywhere means the credentials are wrong or not yet active.`);
  // Deliberately not process.exit(): forcing exit while undici still holds its
  // sockets trips a libuv assertion on Windows (UV_HANDLE_CLOSING). Setting the
  // code lets Node unwind its handles and exit on its own.
  process.exitCode = 1;
} else {
  console.log(`\n  All endpoints reachable${empties ? `, ${empties} returned no rows (see above)` : ''}.`);
}
