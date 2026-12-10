// One-off: pull real top-level events and two comparison examples for the
// explainer posters. Not part of the app build.
const fs = require('fs');
const path = require('path');

const envLocal = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
for (const line of envLocal.split('\n')) {
  const match = line.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (match) process.env[match[1]] = match[2];
}

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const SEASONS = [2022, 2023, 2024, 2025, 2026];
const TOP_N = 3;
const TOP_WEIGHT = 0.5;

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

async function main() {
  const events = [];
  for (const season of SEASONS) {
    const rows = await prisma.seasonTeamStat.findMany({
      where: { season },
      select: { eventCode: true, eventName: true, npOpr: true, country: true, state: true, eventEnd: true },
    });
    const byEvent = new Map();
    for (const row of rows) {
      const found = byEvent.get(row.eventCode) ?? {
        oprs: [], name: row.eventName, country: row.country, state: row.state, end: row.eventEnd, season,
      };
      if (row.npOpr != null) found.oprs.push(row.npOpr);
      byEvent.set(row.eventCode, found);
    }
    for (const [code, e] of byEvent.entries()) {
      if (e.oprs.length < 4) continue;
      events.push({ code, name: e.name, country: e.country, state: e.state, end: e.end, season, teams: e.oprs.length, score: fieldScore(e.oprs) });
    }
  }

  events.sort((a, b) => b.score - a.score);
  console.log('Top 10 strongest events overall:');
  for (const e of events.slice(0, 10)) {
    console.log(`  ${e.name} | ${e.country ?? '?'} ${e.state ?? ''} | ${e.season} | score ${e.score.toFixed(1)} | ${e.teams} teams | ${e.end ?? ''} | ${e.code}`);
  }

  // Pick two contrasting real examples for a comparison card: one modest, one elite.
  const sorted = [...events].sort((a, b) => a.score - b.score);
  const lowMid = sorted[Math.floor(sorted.length * 0.3)];
  const high = sorted[sorted.length - 5];
  console.log('\nComparison pair:');
  console.log('  A:', JSON.stringify(lowMid));
  console.log('  B:', JSON.stringify(high));
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
