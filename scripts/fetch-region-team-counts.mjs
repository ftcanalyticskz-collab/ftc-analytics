#!/usr/bin/env node
/**
 * Build `src/data/region-team-counts.json`: how many teams each region has.
 *
 *   node scripts/fetch-region-team-counts.mjs [season]
 *
 * Why a snapshot and not a live query: the provider's team registry is slow to
 * search -- a single region takes between four seconds and nearly two minutes,
 * and the United States alone is ten thousand rows. A page cannot wait on that,
 * and asking for it on every visit would be unkind to the provider. Walking it
 * once, slowly, and shipping the result is both faster for the reader and
 * lighter on the source.
 *
 * A team counts as current if it has competed in this season or the one before.
 * A team that has not appeared for more than two seasons has not simply had a
 * quiet year -- it has stopped -- and counting it would overstate every region.
 *
 * Re-run it to refresh. It resumes: regions already in the file are skipped,
 * so a stopped run picks up where it left off.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ENDPOINT = 'https://api.ftcscout.org/graphql';
const OUT = path.join(process.cwd(), 'src', 'data', 'region-team-counts.json');
const SEASON = Number.parseInt(process.argv[2] ?? '', 10) || 2026;
/** This season and the one before it: anything older is a team that stopped. */
const SINCE = SEASON - 1;
const GAP_MS = 1500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function graphql(query) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

const regionsQuery = '{ __type(name: "RegionOption") { enumValues { name } } }';
const regionList = await graphql(regionsQuery);
const regions = (regionList.data?.__type?.enumValues ?? [])
  .map((entry) => entry.name)
  .filter((name) => name !== 'All' && name !== 'International');

const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { season: SEASON, counts: {} };
if (existing.season !== SEASON) existing.season = SEASON;
existing.counts ??= {};

const missing = regions.filter((region) => existing.counts[region] === undefined);
console.log(`${regions.length} regions, ${missing.length} still to fetch`);

let done = 0;

for (const region of missing) {
  try {
    const json = await graphql(
      `{ teamsSearch(region: ${region}, limit: 20000) { number activeSeasons } }`,
    );
    const teams = json.data?.teamsSearch ?? [];
    const current = teams.filter((team) => (team.activeSeasons ?? []).some((season) => season >= SINCE));

    existing.counts[region] = current.length;
    done += 1;
    console.log(`${region}: ${current.length} of ${teams.length}`);
  } catch (error) {
    console.log(`${region}: failed (${error.message})`);
  }

  // Saved as it goes, so a stopped run keeps what it collected.
  mkdirSync(path.dirname(OUT), { recursive: true });
  existing.takenAt = new Date().toISOString().slice(0, 10);
  writeFileSync(OUT, `${JSON.stringify(existing, null, 0)}\n`);

  await sleep(GAP_MS);
}

console.log(`wrote ${Object.keys(existing.counts).length} regions to ${OUT}`);
