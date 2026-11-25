#!/usr/bin/env node
/**
 * Build the team social snapshot: `src/data/team-social.json`.
 *
 *   node scripts/fetch-team-social.mjs
 *
 * Why a snapshot and not a live lookup: the handle list lives behind FTSee's
 * `/api/` routes, which answer 403 to datacenter addresses, so the deployed app
 * cannot read them however it asks. The images are served fine; only the API is
 * closed. Fetching once from a developer machine and shipping the result keeps
 * the deployment honest -- it shows what the snapshot says, with no runtime
 * dependency on a site that will not answer it.
 *
 * Re-run it to refresh. The file records when it was taken so the age is
 * visible rather than implied.
 *
 * It is deliberately slow: a few requests at a time against a small community
 * site, not a stampede.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const BASE = 'https://ftsee.app';
const CLIENT = 'FTCCommandCenter/1.0 (+https://ftcanalytics.vercel.app)';
const CONCURRENCY = 3;
/** Пауза между запросами одного потока: сайт отвечает отказом на темп, а не на объём. */
const PAUSE_MS = 120;
const OUT = path.join(process.cwd(), 'src', 'data', 'team-social.json');

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': CLIENT } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

/** Run `work` over `items`, a few at a time. */
async function pooled(items, size, work) {
  let index = 0;
  const runners = Array.from({ length: size }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await work(current);
      if (index % 200 === 0) process.stdout.write(`  ${index}/${items.length}\n`);
    }
  });
  await Promise.all(runners);
}

const listing = await getJson(`${BASE}/api/instagram-handles`);
const teams = listing.teamNumbers ?? [];
const photos = listing.photos ?? {};

console.log(`teams with a handle: ${teams.length}`);
console.log(`teams with a photo:  ${Object.keys(photos).length}`);

/**
 * То, что уже собрано. Прогон дополняет этот набор, а не заменяет его:
 * иначе один неудачный запуск стирает месяцы данных -- что сегодня и
 * произошло.
 */
let handles = {};
try {
  const existing = JSON.parse(readFileSync(OUT, 'utf8'));
  handles = { ...(existing.handles ?? {}) };
  console.log(`handles already known: ${Object.keys(handles).length}`);
} catch {
  console.log('no previous snapshot; starting empty');
}

const before = Object.keys(handles).length;
let failed = 0;

await pooled(teams, CONCURRENCY, async (team) => {
  try {
    const data = await getJson(`${BASE}/api/instagram-handle?teamNumber=${team}`);
    const handle = String(data.handle ?? '').trim().replace(/^@/, '');
    // A handle is one word: anything else came back as something other than a
    // handle and is not turned into a profile link.
    if (handle && !/[\s/]/.test(handle)) handles[team] = handle;
  } catch {
    failed += 1;
  }

  if (PAUSE_MS) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
});

/**
 * The photo map is kept as given. Some entries are the official FIRST avatar,
 * which is the only published place those URLs appear -- the FTC API itself has
 * no avatar endpoint at all.
 */
let absolute = {};
try {
  absolute = { ...(JSON.parse(readFileSync(OUT, 'utf8')).photos ?? {}) };
} catch {
  // Первый запуск.
}
for (const [team, url] of Object.entries(photos)) {
  if (typeof url !== 'string' || !url) continue;
  absolute[team] = url.startsWith('http') ? url : `${BASE}${url}`;
}

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  `${JSON.stringify(
    { takenAt: new Date().toISOString().slice(0, 10), source: BASE, handles, photos: absolute },
    null,
    0,
  )}\n`,
);

console.log(`handles written: ${Object.keys(handles).length} (+${Object.keys(handles).length - before} new, failed ${failed})`);
console.log(`photos written:  ${Object.keys(absolute).length}`);
console.log(OUT);
