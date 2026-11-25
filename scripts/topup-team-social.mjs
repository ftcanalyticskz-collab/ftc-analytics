#!/usr/bin/env node
/**
 * Fill the gaps in `src/data/team-social.json`, politely.
 *
 *   node scripts/topup-team-social.mjs [maxRequests]
 *
 * The first pass asks for every handle at once and gets rate-limited partway
 * through (429). This one asks for the ones still missing, one at a time with a
 * pause between, and backs off when told to. It can be stopped and re-run: it
 * only asks for what the file does not already have, and saves as it goes, so
 * nothing already fetched is asked for twice.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const BASE = 'https://ftsee.app';
const CLIENT = 'FTCCommandCenter/1.0 (+https://ftcanalytics.vercel.app)';
const FILE = path.join(process.cwd(), 'src', 'data', 'team-social.json');
const GAP_MS = 1200;
const BACKOFF_MS = 60_000;
const LIMIT = Number.parseInt(process.argv[2] ?? '', 10) || Number.POSITIVE_INFINITY;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const data = JSON.parse(readFileSync(FILE, 'utf8'));
const have = new Set(Object.keys(data.handles));

const listing = await fetch(`${BASE}/api/instagram-handles`, {
  headers: { Accept: 'application/json', 'User-Agent': CLIENT },
}).then((response) => response.json());

const missing = (listing.teamNumbers ?? []).filter((team) => !have.has(String(team)));
console.log(`missing ${missing.length} of ${listing.teamNumbers?.length ?? 0}`);

let done = 0;
let added = 0;

for (const team of missing) {
  if (done >= LIMIT) break;
  done += 1;

  try {
    const response = await fetch(`${BASE}/api/instagram-handle?teamNumber=${team}`, {
      headers: { Accept: 'application/json', 'User-Agent': CLIENT },
    });

    if (response.status === 429) {
      // Told to slow down: wait properly rather than retrying into the wall.
      console.log(`429 at ${team}; waiting ${BACKOFF_MS / 1000}s`);
      await sleep(BACKOFF_MS);
      continue;
    }

    if (response.ok) {
      const json = await response.json();
      const handle = String(json.handle ?? '').trim().replace(/^@/, '');
      if (handle && !/[\s/]/.test(handle)) {
        data.handles[team] = handle;
        added += 1;
      }
    }
  } catch {
    // A single failure is not worth stopping for; the next run picks it up.
  }

  // Save every so often, so a stopped run keeps what it collected.
  if (added > 0 && added % 25 === 0) {
    writeFileSync(FILE, `${JSON.stringify(data, null, 0)}\n`);
    console.log(`  +${added} (asked ${done})`);
  }

  await sleep(GAP_MS);
}

writeFileSync(FILE, `${JSON.stringify(data, null, 0)}\n`);
console.log(`added ${added} handles; file now has ${Object.keys(data.handles).length}`);
