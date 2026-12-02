#!/usr/bin/env node
/**
 * Разведка: что за картинку вообще можно взять с сайта команды.
 *
 *   node scripts/probe-team-logos.mjs [--limit N]
 *
 * Ничего не записывает. Считает, у скольких сайтов есть `apple-touch-icon`,
 * `og:image` или хотя бы favicon, и какого они размера. Нужна, чтобы решить,
 * стоит ли обход вообще: favicon в 32 пикселя -- не логотип команды, а значок
 * конструктора сайта, и ставить его в профиль хуже, чем оставить пусто.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const SNAPSHOT = path.join(process.cwd(), 'src/data/team-social.json');
const UA = 'ftcanalytics-bot (+https://ftcanalytics.kz)';
const TIMEOUT = 12_000;
const PARALLEL = 12;

function arg(name, fallback) {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : process.argv[at + 1];
}

async function get(url, as = 'text') {
  const stop = AbortSignal.timeout(TIMEOUT);
  const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow', signal: stop });
  if (!response.ok) throw new Error(String(response.status));
  if (as === 'head') return response;
  return response.text();
}

/** Кандидаты в логотип, от лучшего к худшему. */
export function pickLogos(html, base) {
  const absolute = (href) => {
    try {
      return new URL(href, base).toString();
    } catch {
      return null;
    }
  };

  const found = { appleTouch: null, ogImage: null, favicon: null };

  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /rel\s*=\s*["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? '';
    const href = /href\s*=\s*["']([^"']+)/i.exec(tag)?.[1];
    if (!href) continue;
    if (rel.includes('apple-touch-icon')) found.appleTouch ??= absolute(href);
    else if (rel.split(/\s+/).includes('icon')) found.favicon ??= absolute(href);
  }

  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const prop = /(?:property|name)\s*=\s*["']([^"']+)/i.exec(tag)?.[1]?.toLowerCase() ?? '';
    const content = /content\s*=\s*["']([^"']+)/i.exec(tag)?.[1];
    if (content && (prop === 'og:image' || prop === 'twitter:image')) found.ogImage ??= absolute(content);
  }

  return found;
}

async function probe(team, site) {
  try {
    const html = await get(site);
    const logos = pickLogos(html, site);
    const best = logos.appleTouch ?? logos.ogImage ?? logos.favicon ?? null;
    let bytes = null;
    if (best) {
      try {
        const head = await get(best, 'head');
        bytes = Number(head.headers.get('content-length')) || null;
      } catch {
        bytes = null;
      }
    }
    return { team, site, ...logos, best, bytes };
  } catch (error) {
    return { team, site, error: String(error.message ?? error) };
  }
}

async function main() {
  const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
  const targets = Object.entries(snapshot.handles)
    .filter(([team, row]) => row.url && !snapshot.photos[team])
    .map(([team, row]) => [team, row.url]);

  const limit = Number.parseInt(arg('--limit', '40'), 10);
  const slice = targets.slice(0, Number.isFinite(limit) ? limit : 40);

  const results = [];
  for (let at = 0; at < slice.length; at += PARALLEL) {
    const batch = slice.slice(at, at + PARALLEL);
    results.push(...(await Promise.all(batch.map(([team, site]) => probe(team, site)))));
  }

  const ok = results.filter((row) => !row.error);
  const tally = {
    probed: results.length,
    unreachable: results.length - ok.length,
    appleTouch: ok.filter((row) => row.appleTouch).length,
    ogImage: ok.filter((row) => !row.appleTouch && row.ogImage).length,
    faviconOnly: ok.filter((row) => !row.appleTouch && !row.ogImage && row.favicon).length,
    nothing: ok.filter((row) => !row.best).length,
  };

  console.log(JSON.stringify(tally, null, 2));

  // Кандидаты -- в отдельный файл, не в снимок: что из них логотип команды, а
  // что печать школы или значок конструктора сайта, решается глазами.
  const out = arg('--out', null);
  if (out) {
    writeFileSync(out, JSON.stringify({ takenAt: new Date().toISOString().slice(0, 10), tally, rows: results }, null, 2));
    console.log(`written: ${out}`);
  }

  for (const row of ok.filter((entry) => entry.best).slice(0, 12)) {
    console.log(`${row.team}\t${row.bytes ?? '?'}b\t${row.best}`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
