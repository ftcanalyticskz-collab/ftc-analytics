#!/usr/bin/env node
/**
 * For teams in team-instagrams-logos.csv that are missing an Instagram handle,
 * fetch the team's own registered website (from FIRST/team data files) and
 * extract instagram.com profile links. This is a verifiable source (the team
 * published the link on their own site / registered it with FIRST).
 *
 *   node scripts/find-instagrams-from-team-websites.mjs [--limit 2000]
 *
 * Writes: _tmp_ig_from_websites.json (resumeable) and updates
 * team-instagrams-logos.csv rows where a handle was found.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CSV = path.join(ROOT, 'team-instagrams-logos.csv');
const OUT = path.join(ROOT, '_tmp_ig_from_websites.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const NOT_A_HANDLE = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts', 'about', 'developer', 'directory', 'legal', 'privacy', 'terms', 's', 'a', 'invites']);
const GENERIC = /^(federaltradecommission|first_official_?|ftc_official|firstinspires|ftcprograms|firstrobotics|firstroboticscompetition|first_tech_challenge|firsttechchallenge)$/i;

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
function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); }
function writeCsv(rows) {
  const header = ['teamNumber', 'instagram_handle', 'instagram_url', 'source', 'verified', 'website'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const out = [header.join(',')];
  for (const r of rows) out.push(header.map((h) => esc(r[h])).join(','));
  fs.writeFileSync(CSV, '\uFEFF' + out.join('\r\n') + '\r\n');
}
function handleFrom(raw) {
  if (!raw) return null;
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed;
  try { parsed = new URL(candidate); } catch { return null; }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) return null;
  const segment = parsed.pathname.split('/').filter(Boolean)[0];
  if (!segment) return null;
  const handle = decodeURIComponent(segment).replace(/^@/, '').trim();
  if (!handle || NOT_A_HANDLE.has(handle.toLowerCase())) return null;
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null;
}
function findInstagramInHtml(html, base) {
  const found = [];
  for (const m of html.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9_./?=%&-]+/gi)) {
    const h = handleFrom(m[0]);
    if (h && !GENERIC.test(h)) found.push(h);
  }
  // also hrefs
  for (const m of html.matchAll(/href=["']([^"']*instagram\.com[^"']*)["']/gi)) {
    try {
      const u = new URL(m[1], base).href;
      const h = handleFrom(u);
      if (h && !GENERIC.test(h)) found.push(h);
    } catch {}
  }
  // pick most frequent / first
  const counts = new Map();
  for (const h of found) counts.set(h, (counts.get(h) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? Number(argv[i + 1]) : def; };
const LIMIT = arg('--limit', Infinity);

const rows = readCsv(CSV);
const missing = new Set(rows.filter((r) => !r.instagram_handle).map((r) => Number(r.teamNumber)));

const websites = new Map(); // team -> website
function addWeb(n, w) {
  n = Number(n);
  if (!missing.has(n) || !w) return;
  const s = String(w).trim();
  if (!s || /^(n\/?a|none|no|-)$/i.test(s)) return;
  if (!websites.has(n)) websites.set(n, s);
}
for (const f of ['avatar/active_2026_api.json', 'avatar/active-2026.json', 'avatar/_active_2026_teams.json']) {
  try {
    const d = readJson(f);
    const arr = Array.isArray(d) ? d : Object.values(d);
    for (const t of arr) { if (!t || typeof t !== 'object') continue; addWeb(t.teamNumber ?? t.number, t.website); }
  } catch {}
}
try { for (const r of readCsv('team-instagrams-found.csv')) addWeb(r.team_number, r.website); } catch {}

const done = fs.existsSync(OUT) ? readJson(OUT) : {};
const queue = [...websites.entries()].sort((a, b) => a[0] - b[0]);
console.log(`missing=${missing.size} websites=${websites.size} queue=${queue.length} limit=${LIMIT}`);

let processed = 0;
let foundCount = 0;
for (const [n, website] of queue) {
  if (processed >= LIMIT) break;
  if (done[n]) continue;
  processed += 1;

  // direct instagram website
  const direct = handleFrom(website);
  if (direct && !GENERIC.test(direct)) {
    done[n] = { team: n, website, handle: direct, source: 'team website field (instagram URL)', foundAt: new Date().toISOString() };
    foundCount += 1;
  } else if (/(firstinspires\.org|my\.firstinspires\.org)$/i.test(website)) {
    done[n] = { team: n, website, handle: null, reason: 'firstinspires' };
  } else {
    let url = website;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*', 'Accept-Language': 'en-US,en;q=0.9' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });
      const html = await res.text();
      const handles = findInstagramInHtml(html, res.url || url);
      const handle = handles[0] || null;
      done[n] = { team: n, website, finalUrl: res.url, status: res.status, handle, candidates: handles.slice(0, 5), foundAt: new Date().toISOString() };
      if (handle) foundCount += 1;
    } catch (e) {
      done[n] = { team: n, website, handle: null, error: String(e.message || e).slice(0, 120) };
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  if (processed % 50 === 0) {
    fs.writeFileSync(OUT, JSON.stringify(done));
    console.log(`processed ${processed} found ${foundCount} saved ${Object.keys(done).length}`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(done));

// merge into CSV
const byTeam = new Map(rows.map((r) => [Number(r.teamNumber), r]));
let merged = 0;
for (const [k, v] of Object.entries(done)) {
  const n = Number(k);
  const r = byTeam.get(n);
  if (!r || r.instagram_handle || !v.handle) continue;
  r.instagram_handle = v.handle;
  r.instagram_url = `https://www.instagram.com/${v.handle}/`;
  r.source = v.source || 'team website (scraped)';
  r.verified = 'False';
  r.website = v.website || r.website || '';
  merged += 1;
}
if (merged > 0) writeCsv([...byTeam.values()].sort((a, b) => Number(a.teamNumber) - Number(b.teamNumber)));
console.log(`finished. processed=${processed} found=${foundCount} mergedIntoCsv=${merged} totalSaved=${Object.keys(done).length}`);
