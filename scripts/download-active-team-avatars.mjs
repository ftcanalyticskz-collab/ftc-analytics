#!/usr/bin/env node
/**
 * Скачать официальные аватарки всех команд сезона, разложив по странам.
 *
 *   node scripts/download-active-team-avatars.mjs [season] [--tag official_2026_active_official]
 *
 * Список аватарок публикует сам FIRST одним CSS-спрайтом:
 *
 *   https://ftc-scoring.firstinspires.org/avatars/composed/{портал+1}.css
 *
 * Реестр команд сезона (/ {season}/teams) говорит, какие команды активны и из
 * какой они страны. Скачиваются только аватарки команд из реестра: чужих
 * файлов здесь не бывает.
 *
 * Файлы ложатся в `avatar/by_country/<страна>/<тег>/<номер>.<расширение>` --
 * ту же раскладку, что у остальных локальных дампов аватарок (`teamLogo.ts`
 * сканирует её целиком). Команда без страны в реестре попадает в `Unknown`.
 * Манифест и список ошибок пишутся не в каждую country-папку, а один раз в
 * `avatar/by_country/_manifests/<тег>__manifest.csv` -- там же, где лежат
 * манифесты прежних дампов.
 *
 * Прогон можно повторять: уже скачанные файлы не трогаются, манифест
 * перезаписывается. Упавшая картинка попадает в `_failed.csv`, а не роняет всё.
 */

import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function loadEnv() {
  try {
    const text = readFileSync(path.join(process.cwd(), '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (!process.env[match[1]]) process.env[match[1]] = value;
    }
  } catch {
    // Нет .env -- переменные уже экспортированы.
  }
}
loadEnv();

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
const TAG = flag('--tag') ?? `official_${SEASON}_active_official`;
const BY_COUNTRY = path.resolve(process.cwd(), 'avatar', 'by_country');
const MANIFESTS_DIR = path.join(BY_COUNTRY, '_manifests');

/** `avatar/by_country/<страна>/<тег>` -- пустая и незнакомая страна падают в `Unknown`. */
function countryDir(country) {
  const name = (country ?? '').trim() || 'Unknown';
  return path.join(BY_COUNTRY, name, TAG);
}

const USERNAME = process.env.FTC_EVENTS_USERNAME ?? '';
const TOKEN = process.env.FTC_EVENTS_TOKEN ?? '';
const BASE = process.env.FTC_EVENTS_BASE_URL ?? 'https://ftc-api.firstinspires.org/v2.0';
if (!USERNAME || !TOKEN) {
  console.error('Нет учётных данных FTC Events. Положите FTC_EVENTS_USERNAME и FTC_EVENTS_TOKEN в .env.');
  process.exit(2);
}
const auth = `Basic ${Buffer.from(`${USERNAME}:${TOKEN}`).toString('base64')}`;

const PORTAL = 'https://event-portal.firstinspires.org';
const CSS = `https://ftc-scoring.firstinspires.org/avatars/composed/${SEASON + 1}.css`;
const CONCURRENCY = 6;
const TIMEOUT_MS = 20000;
const CLIENT = 'Mozilla/5.0 (compatible; FTCStatsBot/1.0)';

/** Пути аватарок из спрайта: правило `.team-<номер>` на каждую команду. */
function parseAvatarCss(css) {
  const found = {};
  const rule = /\.team-(\d+)\s*\{\s*background-image:\s*url\(\s*["']?(\/[^"')\s]+)["']?\s*\)/g;
  for (const [, number, href] of css.matchAll(rule)) found[number] = `${PORTAL}${href}`;
  return found;
}

async function readPage(page) {
  const url = `${BASE}/${SEASON}/teams?page=${page}`;
  const response = await fetch(url, { headers: { Accept: 'application/json', Authorization: auth } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function readTeamPages() {
  const first = await readPage(1);
  const pages = Math.max(1, first.pageTotal ?? 1);
  const teams = [...(first.teams ?? [])];
  for (let from = 2; from <= pages; from += 10) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(10, pages - from + 1) }, (_, index) => readPage(from + index)),
    );
    for (const page of batch) teams.push(...(page.teams ?? []));
  }
  return teams;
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

function extensionOf(contentType, url) {
  const type = (contentType ?? '').toLowerCase();
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('gif')) return 'gif';
  if (type.includes('avif')) return 'avif';
  if (type.includes('svg')) return 'svg';
  const fromUrl = /\.(png|jpe?g|webp|gif|avif|svg)(?:\?|$)/i.exec(url);
  if (fromUrl) return fromUrl[1].toLowerCase().replace('jpeg', 'jpg');
  return 'jpg';
}

async function download(team, url) {
  const number = String(team.teamNumber);
  const response = await fetch(url, {
    headers: { Accept: 'image/*', 'User-Agent': CLIENT },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const type = response.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`не картинка: ${type || 'нет типа'}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('пустой файл');
  const file = `${number}.${extensionOf(type, url)}`;
  const dir = countryDir(team.country);
  mkdirSync(dir, { recursive: true });
  await new Promise((resolve, reject) => {
    createWriteStream(path.join(dir, file)).on('finish', resolve).on('error', reject).end(buffer);
  });
  return file;
}

process.on('unhandledRejection', () => {});
process.on('uncaughtException', (error) => {
  if (error?.name === 'TypeError' || error?.code === 'ECONNRESET') return;
  throw error;
});

// --- реестр и спрайт -------------------------------------------------------

console.log(`сезон ${SEASON}, тег ${TAG}, корень ${BY_COUNTRY}`);
const teams = await readTeamPages();
const byNumber = new Map(teams.map((team) => [String(team.teamNumber), team]));
console.log(`команд в реестре: ${teams.length}`);

const cssResponse = await fetch(CSS, { headers: { Accept: 'text/css' }, redirect: 'follow' });
if (!cssResponse.ok) {
  console.error(`${cssResponse.status} ${CSS}`);
  process.exit(1);
}
const avatars = parseAvatarCss(await cssResponse.text());
const targets = Object.entries(avatars).filter(([number]) => byNumber.has(number));
console.log(`официальных аватарок в спрайте: ${Object.keys(avatars).length}`);
console.log(`из них у команд реестра: ${targets.length}`);

mkdirSync(MANIFESTS_DIR, { recursive: true });

/** Уже скачанный файл любого расширения, в стране этой команды. */
function existing(team) {
  const dir = countryDir(team.country);
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg']) {
    const file = `${team.teamNumber}.${ext}`;
    if (existsSync(path.join(dir, file))) return file;
  }
  return null;
}

const manifest = [];
const failed = [];
let downloaded = 0;
let skipped = 0;
let done = 0;

await pooled(targets, CONCURRENCY, async ([number, url]) => {
  done += 1;
  if (done % 250 === 0) {
    console.log(`  ${done}/${targets.length}: скачано ${downloaded}, уже было ${skipped}`);
  }

  const team = byNumber.get(number);
  const base = {
    teamNumber: number,
    name: team?.nameShort ?? team?.nameFull ?? '',
    country: team?.country ?? '',
    url,
  };

  const already = existing(team);
  if (already) {
    skipped += 1;
    manifest.push({ ...base, file: already, status: 'kept' });
    return;
  }

  try {
    const file = await download(team, url);
    downloaded += 1;
    manifest.push({ ...base, file, status: 'downloaded' });
  } catch (error) {
    failed.push({ ...base, status: String(error?.message ?? error) });
  }
});

manifest.sort((a, b) => Number(a.teamNumber) - Number(b.teamNumber));
failed.sort((a, b) => Number(a.teamNumber) - Number(b.teamNumber));

const csv = (rows, columns) =>
  [
    columns.join(','),
    ...rows.map((row) =>
      columns
        .map((column) => `"${String(row[column] ?? '').replace(/"/g, '""')}"`)
        .join(','),
    ),
  ].join('\n');

writeFileSync(
  path.join(MANIFESTS_DIR, `${TAG}__manifest.csv`),
  `${csv(manifest, ['teamNumber', 'name', 'country', 'file', 'url', 'status'])}\n`,
  'utf8',
);
writeFileSync(
  path.join(MANIFESTS_DIR, `${TAG}__failed.csv`),
  `${csv(failed, ['teamNumber', 'name', 'country', 'url', 'status'])}\n`,
  'utf8',
);
writeFileSync(path.join(MANIFESTS_DIR, `${TAG}__team_count.txt`), `${manifest.length}\n`, 'utf8');

console.log('');
console.log(`скачано ${downloaded}, уже было ${skipped}, не удалось ${failed.length}`);
console.log(`всего файлов разложено по странам: ${manifest.length}`);
console.log(`манифест: ${path.join(MANIFESTS_DIR, `${TAG}__manifest.csv`)}`);
console.log(`ошибки: ${path.join(MANIFESTS_DIR, `${TAG}__failed.csv`)}`);
