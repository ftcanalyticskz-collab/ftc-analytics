#!/usr/bin/env node
/**
 * Дособрать инстаграмы команд с их собственных сайтов.
 *
 *   node scripts/fetch-team-social-sites.mjs [season] [--limit N] [--country Kazakhstan]
 *
 * Второй разрешённый источник после реестра FIRST: `src/lib/social.ts` прямо
 * называет «сайт самой команды». У трёх тысяч команд в реестре указан сайт, и
 * почти каждая вешает на него ссылку на свой инстаграм -- её и читаем.
 *
 * Чужих выгрузок этот скрипт не трогает. Снимок, собранный с чужого
 * сайта-агрегатора, был удалён 26 ноября 2026 по требованию его автора;
 * запрет на такие источники с тех пор снят, но этот скрипт специально читает
 * только сайты самих команд, а не чужие агрегаторы.
 *
 * Обход вежливый: несколько запросов разом, короткий таймаут, один заход на
 * сайт. Это сайты школьных команд на бесплатном хостинге, а не CDN.
 *
 * Точность важнее охвата. Ссылок на инстаграм на странице бывает несколько --
 * команды, школы, спонсора, самого конструктора сайта. Берётся только та, в
 * которой можно убедиться: либо на странице ровно один аккаунт, либо один из
 * них перекликается с номером или названием команды. Иначе команда
 * пропускается: пустая ссылка честнее чужой.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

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
    // Нет .env -- значит переменные уже экспортированы.
  }
}
loadEnv();

const USERNAME = process.env.FTC_EVENTS_USERNAME ?? '';
const TOKEN = process.env.FTC_EVENTS_TOKEN ?? '';
const BASE = process.env.FTC_EVENTS_BASE_URL ?? 'https://ftc-api.firstinspires.org/v2.0';
const OUT = path.join(process.cwd(), 'src', 'data', 'team-social.json');

/** Представляться вежливо, но безлично: чей это проект -- не дело чужого сервера. */
const CLIENT = 'Mozilla/5.0 (compatible; FTCStatsBot/1.0)';
const CONCURRENCY = 6;
const TIMEOUT_MS = 8000;
const SOURCE = 'team website';

function seasonNow(now = new Date()) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
};
const SEASON = Number.parseInt(args.find((a) => /^\d{4}$/.test(a)) ?? '', 10) || seasonNow();
const LIMIT = Number.parseInt(flag('--limit') ?? '', 10) || Infinity;
const COUNTRY = flag('--country');

if (!USERNAME || !TOKEN) {
  console.error('Нет учётных данных FTC Events. Положите FTC_EVENTS_USERNAME и FTC_EVENTS_TOKEN в .env.');
  process.exit(2);
}

const auth = `Basic ${Buffer.from(`${USERNAME}:${TOKEN}`).toString('base64')}`;

async function teamPage(number) {
  const url = `${BASE}/${SEASON}/teams?page=${number}`;
  const response = await fetch(url, { headers: { Accept: 'application/json', Authorization: auth } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

const NOT_A_HANDLE = new Set([
  'p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts', 'about', 'developer',
  'legal', 'directory', 'instagram', 'privacy', 'terms', 'help', 'web', 'share', 'linktree',
]);

function normalise(raw) {
  const handle = String(raw ?? '').replace(/^@/, '').trim();
  if (!handle || NOT_A_HANDLE.has(handle.toLowerCase())) return null;
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null;
}

function siteUrl(raw) {
  if (!raw) return null;
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    // Соцсети мы уже разобрали из реестра: сюда идут только настоящие сайты.
    if (/(^|\.)(instagram\.com|facebook\.com|fb\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|youtu\.be)$/.test(host)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Все инстаграм-аккаунты, упомянутые на странице, по убыванию частоты. */
function handlesOnPage(html) {
  const counts = new Map();
  const pattern = /(?:https?:)?\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})/gi;
  for (const match of html.matchAll(pattern)) {
    const handle = normalise(match[1]);
    if (handle) counts.set(handle, (counts.get(handle) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([handle]) => handle);
}

/**
 * Какой из найденных аккаунтов принадлежит команде.
 *
 * На сайте школьной команды рядом висят инстаграм школы, спонсора и самого
 * конструктора сайта. Угадывать нельзя, поэтому берём только то, в чём можно
 * убедиться:
 *
 *   1. аккаунт перекликается с номером команды или словом из её названия --
 *      это она и есть, как бы ни было много ссылок рядом;
 *   2. аккаунт на странице ровно один -- он и команды, больше там некому;
 *
 * во всех прочих случаях -- ничего. Ошибиться здесь дороже, чем промолчать:
 * чужой аккаунт на карточке команды это не недостача данных, а враньё.
 */
function pickHandle(found, team) {
  if (found.length === 0) return null;

  const number = String(team.teamNumber);
  const words = String(team.nameShort ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4);

  const matched = found.find((handle) => {
    const low = handle.toLowerCase();
    return low.includes(number) || words.some((word) => low.includes(word));
  });
  if (matched) return matched;

  return found.length === 1 ? found[0] : null;
}

/**
 * Ни один сайт не имеет права уронить прогон.
 *
 * Оборванное TLS-соединение undici швыряет мимо промиса, который мы ждём:
 * `try/catch` вокруг `fetch` его не ловит, и процесс падает целиком. На
 * трёх тысячах чужих сайтов это не редкий случай, а гарантированный -- первый
 * прогон так и умер на `ECONNRESET`, потеряв всё, что успел собрать.
 */
process.on('unhandledRejection', () => {});
process.on('uncaughtException', (error) => {
  if (error?.name === 'TypeError' || error?.code === 'ECONNRESET') return;
  throw error;
});

async function readSite(url) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'text/html,*/*', 'User-Agent': CLIENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes('html')) return null;
    return await response.text();
  } catch {
    return null;
  }
}

async function pooled(items, size, work) {
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      for (;;) {
        const current = index;
        index += 1;
        if (current >= items.length) return;
        await work(items[current], current);
      }
    }),
  );
}

// --- читаем реестр ---------------------------------------------------------

const firstPage = await teamPage(1);
const pages = Math.max(1, firstPage.pageTotal ?? 1);
const teams = [...(firstPage.teams ?? [])];
for (let number = 2; number <= pages; number += 1) {
  teams.push(...((await teamPage(number)).teams ?? []));
}

let snapshot = { takenAt: '', note: '', handles: {}, photos: {} };
try {
  snapshot = { ...snapshot, ...JSON.parse(readFileSync(OUT, 'utf8')) };
} catch {
  console.log('снимка нет, начинаем с пустого');
}
const handles = { ...(snapshot.handles ?? {}) };

const targets = teams
  .filter((team) => !COUNTRY || team.country === COUNTRY)
  // Те, у кого хэндл уже есть, не трогаем: реестр точнее сайта.
  .filter((team) => !handles[String(team.teamNumber)])
  .map((team) => ({ team, url: siteUrl(team.website) }))
  .filter((entry) => entry.url)
  .slice(0, LIMIT);

console.log(`команд в реестре: ${teams.length}`);
console.log(`из них с сайтом и без хэндла: ${targets.length}`);

const takenAt = new Date().toISOString().slice(0, 10);
let found = 0;
let ambiguous = 0;
let silent = 0;
let dead = 0;
let done = 0;

/** Снимок на диск. Вызывается и по ходу, чтобы обрыв не стоил всего прогона. */
function save() {
  writeFileSync(
    OUT,
    `${JSON.stringify({ ...snapshot, takenAt, handles, photos: snapshot.photos ?? {} }, null, 2)}\n`,
    'utf8',
  );
}

await pooled(targets, CONCURRENCY, async ({ team, url }) => {
  done += 1;
  if (done % 100 === 0) {
    console.log(`  ${done}/${targets.length}  найдено ${found}`);
    // Собранное пишется по ходу: три тысячи чужих сайтов -- это час работы,
    // и терять его из-за последнего запроса незачем.
    save();
  }

  const html = await readSite(url);
  if (html === null) {
    dead += 1;
    return;
  }

  const onPage = handlesOnPage(html);
  if (onPage.length === 0) {
    silent += 1;
    return;
  }

  const handle = pickHandle(onPage, team);
  if (!handle) {
    ambiguous += 1;
    return;
  }

  handles[String(team.teamNumber)] = { value: handle, source: SOURCE, url, takenAt, verified: false };
  found += 1;
});

save();

console.log('');
console.log(`найдено ${found}`);
console.log(`на сайте несколько аккаунтов и ни один не похож на команду: ${ambiguous}`);
console.log(`сайт открылся, инстаграма на нём нет: ${silent}`);
console.log(`сайт не ответил: ${dead}`);
console.log(`всего хэндлов в снимке: ${Object.keys(handles).length}`);
