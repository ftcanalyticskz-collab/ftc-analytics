#!/usr/bin/env node
/**
 * Find Instagram handles for FTC teams that have no known handle yet, using
 * YouTube as an independent web source (not the FIRST registry):
 *
 *   1. search YouTube for the team ("FTC team <number> <name>")
 *   2. keep channels whose title/handle contains that team number
 *   3. open the channel "about" page and take the instagram.com link the team
 *      published there
 *
 * Resumable: progress is stored in _tmp_ig_from_youtube.json, already-processed
 * teams are skipped. Found handles are merged into team-instagrams-logos.csv.
 *
 *   node scripts/find-instagrams-from-youtube.mjs [--limit 200] [--from 0]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CSV = path.join(ROOT, 'team-instagrams-logos.csv');
const OUT = path.join(ROOT, '_tmp_ig_from_youtube.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const NOT_A_HANDLE = new Set([
  'p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts', 'about', 'developer',
  'directory', 'legal', 'privacy', 'terms', 's', 'a', 'invites', 'share',
]);
const GENERIC = /^(first_official_?|ftc_official|firstinspires|ftcprograms|firstrobotics|firstroboticscompetition|first_tech_challenge|firsttechchallenge|robotics)$/i;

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
      if (c === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i += 1; } else q = !q;
      } else if (c === ',' && !q) { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur);
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
  });
}
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
function writeCsv(rows) {
  const header = ['teamNumber', 'instagram_handle', 'instagram_url', 'source', 'verified', 'website'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const out = [header.join(',')];
  for (const r of rows) out.push(header.map((h) => esc(r[h])).join(','));
  fs.writeFileSync(CSV, '\uFEFF' + out.join('\r\n') + '\r\n');
}

const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? Number(argv[i + 1]) : def; };
const LIMIT = arg('--limit', Infinity);
const FROM = arg('--from', 0);
const DELAY = arg('--delay', 450);
const CONCURRENCY = Math.max(1, arg('--concurrency', 1));

// ---- input: teams without a handle, plus their names
const rows = readCsv(CSV);
const missing = new Set(rows.filter((r) => !r.instagram_handle).map((r) => Number(r.teamNumber)));

const nameMap = new Map();
function addName(n, name, country) {
  n = Number(n);
  if (!Number.isInteger(n) || !name) return;
  const s = String(name).trim();
  if (!s || nameMap.has(n)) return;
  nameMap.set(n, { name: s, country: country || '' });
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
const queue = [...missing].sort((a, b) => a - b).slice(FROM);
console.log(`missing=${missing.size} queueFrom${FROM}=${queue.length} limit=${LIMIT} names=${nameMap.size}`);

// ---- helpers
async function get(url, referer) {
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'text/html,application/xhtml+xml,*/*',
          Cookie: 'SOCS=CAI;',
          ...(referer ? { Referer: referer } : {}),
        },
        signal: AbortSignal.timeout(25000),
      });
      return { status: res.status, text: await res.text(), finalUrl: res.url };
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1200 * 2 ** attempt));
    }
  }
  throw lastErr;
}

function channelsFromSearch(html) {
  const found = new Map();
  // canonical channel handles, plus a window of preceding json to guess its title
  const re = /"canonicalBaseUrl":"\/(@[A-Za-z0-9_.\-]{2,60})"/g;
  let m;
  while ((m = re.exec(html))) {
    const handle = m[1];
    if (found.has(handle)) continue;
    const before = html.slice(Math.max(0, m.index - 900), m.index);
    const titleMatches = [...before.matchAll(/"(?:text|simpleText|title)":"([^"]{2,120})"/g)];
    const titles = titleMatches.map((x) => x[1]).filter((s) => s && !/^@/.test(s) && !/^\d+ [A-Za-z]{3} \d{4}$/.test(s));
    const title = titles.length ? titles[titles.length - 1] : '';
    found.set(handle, { handle, title });
  }
  return [...found.values()];
}

function handleFromUrl(raw) {
  let u = raw.replace(/\\\//g, '/');
  if (!/^https?:/i.test(u)) u = 'https://' + u;
  try {
    const parsed = new URL(u);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) return null;
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    if (!seg) return null;
    const h = decodeURIComponent(seg).replace(/^@/, '').trim();
    if (!h || NOT_A_HANDLE.has(h.toLowerCase()) || GENERIC.test(h)) return null;
    return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : null;
  } catch { return null; }
}

function instagramFromChannelAbout(html) {
  const out = [];
  for (const m of html.matchAll(/https:(?:\\\/|\/)+\/(?:www\.)?instagram\.com(?:\\\/|\/)+([A-Za-z0-9_.]{2,30})/g)) {
    const h = handleFromUrl('https://instagram.com/' + m[1].replace(/\\/g, ''));
    if (h) out.push(h);
  }
  for (const m of html.matchAll(/href="([^"]*instagram\.com[^"]*)"/g)) {
    const h = handleFromUrl(m[1]);
    if (h) out.push(h);
  }
  return [...new Set(out)];
}

function mentionsNumber(text, n) {
  const s = String(n);
  if (!text) return false;
  // the number must stand on its own: "516" must not match "5166", "7" must not match "2025"
  return new RegExp(`(^|[^0-9])${s}([^0-9]|$)`).test(text);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let processed = 0;
let withChannelMatch = 0;
let foundCount = 0;

// ---- CSV state kept in memory, rewritten incrementally so a kill keeps progress
const byTeam = new Map(rows.map((r) => [Number(r.teamNumber), r]));
const mergeRow = (n, v) => {
  const r = byTeam.get(Number(n));
  if (!r || r.instagram_handle || !v.handle) return false;
  r.instagram_handle = v.handle;
  r.instagram_url = `https://www.instagram.com/${v.handle}/`;
  r.source = 'team youtube channel';
  r.verified = 'False';
  r.website = v.channel || r.website || '';
  return true;
};
for (const [k, v] of Object.entries(done)) mergeRow(k, v);
let merged = 0;

function flush() {
  fs.writeFileSync(OUT, JSON.stringify(done));
  writeCsv([...byTeam.values()].sort((a, b) => Number(a.teamNumber) - Number(b.teamNumber)));
}

async function processTeam(n) {
  const info = nameMap.get(n) || {};
  const name = info.name || '';
  const query = name ? `FTC team ${n} ${name}` : `FTC team ${n}`;
  const entry = { team: n, name, query, channels: [], handle: null, at: new Date().toISOString() };
  try {
    const search = await get('https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&hl=en&gl=US');
    if (search.status === 429) {
      entry.rateLimited = true;
      return entry;
    }
    const chans = channelsFromSearch(search.text)
      .filter((c) => mentionsNumber(c.title, n) || mentionsNumber(c.handle, n))
      .slice(0, 2);
    entry.channels = chans;
    if (chans.length) withChannelMatch += 1;
    for (const c of chans) {
      const about = await get('https://www.youtube.com/' + c.handle + '/about?hl=en', 'https://www.youtube.com/results');
      const igs = instagramFromChannelAbout(about.text);
      c.instagram = igs;
      if (igs.length && !entry.handle) {
        entry.handle = igs[0];
        entry.channel = 'https://www.youtube.com/' + c.handle;
        foundCount += 1;
        break;
      }
      await sleep(DELAY);
    }
  } catch (e) {
    entry.error = String(e.message || e).slice(0, 120);
  }
  return entry;
}

const pending = queue.filter((n) => !done[n]);
const work = pending.slice(0, Number.isFinite(LIMIT) ? LIMIT : pending.length);
let cursor = 0;
let consecutiveRateLimit = 0;
let failures = 0;

async function worker() {
  for (;;) {
    const i = cursor;
    cursor += 1;
    if (i >= work.length) return;
    const n = work[i];
    const entry = await processTeam(n);
    if (entry.rateLimited) {
      consecutiveRateLimit += 1;
      // do not mark as done; retry on a later run
      delete done[n];
      if (consecutiveRateLimit >= 8) {
        console.log('rate limited by youtube, stopping early');
        cursor = work.length;
      }
      await sleep(8000 + Math.random() * 4000);
      continue;
    }
    consecutiveRateLimit = 0;
    if (entry.error) {
      // network hiccup: leave the team unprocessed so the next run retries it
      failures += 1;
      if (failures % 20 === 0) console.log(`failures=${failures} (retrying later) processed=${processed}`);
      await sleep(2000);
      continue;
    }
    done[n] = entry;
    processed += 1;
    if (mergeRow(n, entry)) merged += 1;
    if (processed % 20 === 0) {
      flush();
      console.log(`processed=${processed} channelMatch=${withChannelMatch} found=${foundCount} merged=${merged} saved=${Object.keys(done).length}`);
    }
    await sleep(DELAY);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
flush();
console.log(`finished. processed=${processed} channelMatch=${withChannelMatch} found=${foundCount} merged=${merged} total=${Object.keys(done).length}`);
