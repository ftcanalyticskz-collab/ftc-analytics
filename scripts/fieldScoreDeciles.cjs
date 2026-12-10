// One-off: compute fixed fieldScore decile thresholds across every scanned
// season, for the Faceit-style 10-level event-strength badge. Run once,
// paste the printed thresholds into src/lib/eventStrength.ts, then delete
// or ignore this file -- it's not part of the app build.
const fs = require('fs');
const path = require('path');

const envLocal = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
for (const line of envLocal.split('\n')) {
  const match = line.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (match) process.env[match[1]] = match[2];
}

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const SEASONS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const TOP_N = 3;
const TOP_WEIGHT = 0.5;
const LEVEL_CUTOFFS = [23.2, 29.8, 35.7, 41.3, 46.7, 52.3, 58.8, 68.1, 83.5];

function levelFor(score) {
  for (let i = 0; i < LEVEL_CUTOFFS.length; i++) if (score <= LEVEL_CUTOFFS[i]) return i + 1;
  return 10;
}

function median(sortedAsc) {
  const mid = Math.floor(sortedAsc.length / 2);
  return sortedAsc.length % 2 === 0 ? (sortedAsc[mid - 1] + sortedAsc[mid]) / 2 : sortedAsc[mid];
}

function fieldScore(oprs) {
  if (oprs.length === 0) return 0;
  const sorted = [...oprs].sort((a, b) => a - b);
  const top = sorted.slice(-Math.min(TOP_N, sorted.length));
  const topAverage = top.reduce((sum, v) => sum + v, 0) / top.length;
  return TOP_WEIGHT * topAverage + (1 - TOP_WEIGHT) * median(sorted);
}

/** Rough type from the event's own name -- we don't store the provider's raw type per row. */
function typeFromName(name) {
  const n = name.toLowerCase();
  if (/scrimmage/.test(n)) return 'Scrimmage';
  if (/first championship|worlds?\b/.test(n)) return 'FIRST Championship';
  if (/championship/.test(n)) return 'Championship';
  if (/super ?qualifier/.test(n)) return 'Super Qualifier';
  if (/league meet/.test(n)) return 'League Meet';
  if (/league tournament/.test(n)) return 'League Tournament';
  if (/qualif/.test(n)) return 'Qualifier';
  return 'Other';
}

async function main() {
  const allScores = [];
  const levelCounts = new Array(11).fill(0);
  const byType = new Map();
  const byCountry = new Map();

  for (const season of SEASONS) {
    const rows = await prisma.seasonTeamStat.findMany({
      where: { season },
      select: { eventCode: true, eventName: true, npOpr: true, country: true },
    });
    const byEvent = new Map();
    for (const row of rows) {
      const found = byEvent.get(row.eventCode) ?? { oprs: [], name: row.eventName, country: row.country };
      if (row.npOpr != null) found.oprs.push(row.npOpr);
      byEvent.set(row.eventCode, found);
    }
    for (const { oprs, name, country } of byEvent.values()) {
      if (oprs.length < 4) continue;
      const score = fieldScore(oprs);
      const level = levelFor(score);
      allScores.push(score);
      levelCounts[level] += 1;

      const type = typeFromName(name ?? '');
      const t = byType.get(type) ?? { count: 0, levelSum: 0 };
      t.count += 1;
      t.levelSum += level;
      byType.set(type, t);

      if (country) {
        const c = byCountry.get(country) ?? 0;
        byCountry.set(country, c + 1);
      }
    }
  }

  console.log(`Total qualifying events: ${allScores.length}\n`);
  console.log('Level counts:');
  for (let lvl = 1; lvl <= 10; lvl++) {
    const pct = ((levelCounts[lvl] / allScores.length) * 100).toFixed(1);
    console.log(`  #${lvl}: ${levelCounts[lvl]} (${pct}%)`);
  }

  console.log('\nBy inferred event type (name-based, not provider type):');
  const typeRows = [...byType.entries()].sort((a, b) => b[1].count - a[1].count);
  for (const [type, { count, levelSum }] of typeRows) {
    console.log(`  ${type}: ${count} events, avg level ${(levelSum / count).toFixed(1)}`);
  }

  console.log('\nTop countries by qualifying event count:');
  const countryRows = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [country, count] of countryRows) console.log(`  ${country}: ${count}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
