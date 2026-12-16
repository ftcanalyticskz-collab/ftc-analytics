#!/usr/bin/env node
/**
 * Web search for Instagram handles of FTC teams that have a logo in
 * public/team-logos but no known handle in team-instagrams-logos.csv.
 *
 * Output is CANDIDATES only (resumeable JSON). Nothing is written into the CSV
 * automatically because a name/number match in search results can be wrong;
 * review before merging.
 *
 *   node scripts/find-team-instagrams-from-web.mjs [--limit 500] [--from 0]
 *
 * Resume: re-run the same command; already-searched team numbers are skipped.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CSV = path.join(ROOT, 'team-instagrams-logos.csv');
const OUT = path.join(ROOT, '_tmp_ig_web_candidates.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

function readCsv(p) {
  const text = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift().split(',');
  return lines.map((line) => {
    const cells = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i];
      if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i += 1; } else q = !q; }
      else if (c === ',' && !q) { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
  });
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}

const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 ? Number(argv[i + 1]) : def;
};
const LIMIT = arg('--limit', Infinity);
const FROM = arg('--from', 0);

const rows = readCsv(CSV);
const missing = new Set(rows.filter((r) => !r.instagram_handle).map((r) => Number(r.teamNumber)));

// names
const nameMap = new Map();
function addName(n, name, country) {
  n = Number(n);
  if (!Number.isInteger(n) || !name) return;
  if (!nameMap.has(n)) nameMap.set(n, { name: String(name).trim(), country: country || '' });
}
for (const f of ['avatar/active_2026_api.json', 'avatar/active-2026.json', 'avatar/_active_2026_teams.json']) {
  try {
    const d = readJson(f);
    const arr = Array.isArray(d) ? d : Object.values(d);
    for (const t of arr) {
      if (!t || typeof t !== 'object') continue;
      addName(t.teamNumber ?? t.number, t.nameShort || t.nameFull || t.teamName, t.country);
    }
  } catch {}
}
for (const f of ['avatar/missing_real_avatar_2026.json', 'avatar/absent-in-by-county-2026.json']) {
  try { for (const t of readJson(f)) addName(t.teamNumber, t.name || t.teamName, t.country || ''); } catch {}
}
try {
  for (const f of fs.readdirSync(path.join(ROOT, 'avatar/by_country/_manifests')).filter((x) => x.endsWith('.csv'))) {
    for (const r of readCsv(path.join(ROOT, 'avatar/by_country/_manifests', f))) addName(r.teamNumber, r.name, r.country);
  }
} catch {}

const done = fs.existsSync(OUT) ? readJson(OUT) : {};
const GENERIC = /^(federaltradecommission|first_official_?|ftc_official|firstinspires|ftcprograms|firstrobotics|firstroboticscompetition)$/i;
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function rowsFromHtml(html) {
  return [...html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)<\/a>/gs)].map((m) => {
    let u = m[1];
    const d = /uddg=([^&]+)/.exec(u);
    if (d) u = decodeURIComponent(d[1]);
    return { title: m[2].replace(/<[^>]+>/g, '').trim(), url: u };
  });
}

async function search(q) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), {
        headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
        signal: AbortSignal.timeout(25000),
      });
      const t = await res.text();
      if (res.status === 202 || t.includes('anomaly-modal') || t.toLowerCase().includes('blocked')) {
        throw new Error('blocked ' + res.status);
      }
      if (!res.ok) throw new Error('status ' + res.status);
      return rowsFromHtml(t);
    } catch {
      await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
    }
  }
  return null;
}

const queue = [...missing].sort((a, b) => a - b).slice(FROM);
console.log(`missing in CSV: ${missing.size}, queue from ${FROM}: ${queue.length}, limit: ${LIMIT}`);

let processed = 0;
for (const n of queue) {
  if (processed >= LIMIT) break;
  if (done[n]) continue;
  const info = nameMap.get(n) || {};
  const name = info.name || '';
  const q = name ? `"FTC ${n}" "${name}" instagram` : `"FTC team ${n}" instagram`;
  const r = await search(q);
  const entry = { q, name, country: info.country || '', hits: [], searchedAt: new Date().toISOString() };
  if (r) {
    for (const row of r) {
      const m = /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.]+)/.exec(row.url);
      if (!m) continue;
      const handle = m[1];
      if (GENERIC.test(handle) || /^(p|reel|explore|accounts|stories|tv|directory|about|legal)$/.test(handle)) continue;
      const text = norm(row.title + ' ' + row.url);
      const hasNumber = text.includes(String(n));
      const hasName = name && norm(name).length > 3 && (text.includes(norm(name)) || norm(name).split(' ').filter((w) => w.length > 3).some((w) => text.includes(w)));
      entry.hits.push({
        handle,
        url: `https://www.instagram.com/${handle}/`,
        title: row.title,
        relevant: Boolean(hasNumber || hasName),
        hasNumber,
        hasName,
      });
    }
  } else {
    entry.failed = true;
  }
  done[n] = entry;
  fs.writeFileSync(OUT, JSON.stringify(done));
  processed += 1;
  if (processed % 25 === 0) console.log(`processed ${processed}, saved ${Object.keys(done).length}`);
  await new Promise((r) => setTimeout(r, 1800 + Math.random() * 1200));
}

const total = Object.keys(done).length;
const withHits = Object.values(done).filter((v) => v.hits?.some((h) => h.relevant)).length;
console.log(`done. saved=${total} relevant-candidates=${withHits} -> ${OUT}`);
