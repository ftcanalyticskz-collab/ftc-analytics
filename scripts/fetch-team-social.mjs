#!/usr/bin/env node
/**
 * Собрать снимок соцсетей команд из того, что публикует сам FIRST.
 *
 *   node scripts/fetch-team-social.mjs [season]
 *
 * Единственный источник -- поле `website` в официальном реестре команд
 * (`/{season}/teams`). Команда заполняет его сама при регистрации, и примерно
 * каждая десятая кладёт туда не сайт, а инстаграм. Это её собственная
 * публикация в официальном реестре -- ровно то, что `src/lib/social.ts`
 * разрешает в качестве источника.
 *
 * Прошлая версия этого скрипта ходила на чужой сайт-агрегатор и выкачивала
 * их хэндлы. Снимок, который она собрала, удалён 26 ноября 2026 по требованию
 * автора того сайта; с тех пор запрет на такие источники снят, но этот
 * конкретный скрипт по-прежнему читает только официальный реестр FIRST --
 * сторонний скрейпинг, если понадобится, живёт в отдельном скрипте.
 *
 * Прогон дополняет снимок, а не заменяет его, и не трогает чужие записи:
 * запись с источником, отличным от официального FIRST, остаётся как есть.
 * Один неудачный запуск не должен стирать то, что собрано руками.
 *
 * `photos` скрипт не трогает вовсе: фотографий FIRST не публикует.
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

function seasonNow(now = new Date()) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

const SEASON = Number.parseInt(process.argv[2] ?? '', 10) || seasonNow();

if (!USERNAME || !TOKEN) {
  console.error('Нет учётных данных FTC Events. Положите FTC_EVENTS_USERNAME и FTC_EVENTS_TOKEN в .env.');
  process.exit(2);
}

const auth = `Basic ${Buffer.from(`${USERNAME}:${TOKEN}`).toString('base64')}`;

async function page(number) {
  const url = `${BASE}/${SEASON}/teams?page=${number}`;
  const response = await fetch(url, { headers: { Accept: 'application/json', Authorization: auth } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

/**
 * Инстаграм-хэндл из того, что команда вписала в `website`.
 *
 * Туда кладут что угодно: сайт школы, ютуб, визитку, иногда мусор. Хэндл
 * берётся только из ссылки, которая и правда ведёт на instagram.com, и только
 * первый сегмент пути. `p`, `reel`, `explore` -- это не аккаунты, а разделы
 * самого инстаграма: ссылка на конкретный пост не говорит, чей он.
 */
const NOT_A_HANDLE = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts']);

function handleFrom(raw) {
  if (!raw) return null;

  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) return null;

  const segment = parsed.pathname.split('/').filter(Boolean)[0];
  if (!segment) return null;

  const handle = decodeURIComponent(segment).replace(/^@/, '').trim();
  if (!handle || NOT_A_HANDLE.has(handle.toLowerCase())) return null;
  // Хэндл инстаграма -- буквы, цифры, точка и подчёркивание, до 30 знаков.
  // Всё остальное пришло не оттуда и ссылкой не станет.
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null;
}

const first = await page(1);
const pages = Math.max(1, first.pageTotal ?? 1);
const teams = [...(first.teams ?? [])];

console.log(`сезон ${SEASON}: страниц ${pages}, команд ${first.teamCountTotal ?? '?'}`);

for (let number = 2; number <= pages; number += 1) {
  const data = await page(number);
  teams.push(...(data.teams ?? []));
  if (number % 10 === 0) console.log(`  ${number}/${pages}`);
}

console.log(`команд прочитано: ${teams.length}`);

let snapshot = { takenAt: '', note: '', handles: {}, photos: {} };
try {
  snapshot = { ...snapshot, ...JSON.parse(readFileSync(OUT, 'utf8')) };
} catch {
  console.log('снимка нет, начинаем с пустого');
}

const handles = { ...(snapshot.handles ?? {}) };
const takenAt = new Date().toISOString().slice(0, 10);
const SOURCE = 'official FIRST';

let added = 0;
let updated = 0;
let kept = 0;

for (const team of teams) {
  const handle = handleFrom(team.website);
  if (!handle) continue;

  const key = String(team.teamNumber);
  const existing = handles[key];

  // Чужую запись не трогаем: её положили руками и с другим источником.
  if (existing && existing.source !== SOURCE) {
    kept += 1;
    continue;
  }
  if (existing && existing.value === handle) continue;

  handles[key] = {
    value: handle,
    source: SOURCE,
    url: `${BASE}/${SEASON}/teams`,
    takenAt,
    verified: false,
  };
  if (existing) updated += 1;
  else added += 1;
}

writeFileSync(
  OUT,
  `${JSON.stringify({ ...snapshot, takenAt, handles, photos: snapshot.photos ?? {} }, null, 2)}\n`,
  'utf8',
);

console.log(`новых ${added}, обновлено ${updated}, чужих не тронуто ${kept}`);
console.log(`всего хэндлов в снимке: ${Object.keys(handles).length}`);
console.log(`записано: ${OUT}`);
