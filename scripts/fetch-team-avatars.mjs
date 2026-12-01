#!/usr/bin/env node
/**
 * Собрать официальные аватарки команд с портала FIRST.
 *
 *   node scripts/fetch-team-avatars.mjs [portalSeason]
 *
 * У FTC Events API аватарок нет вовсе: на `/{season}/avatars` и на любой
 * другой путь с аватаркой он отвечает 501 -- проверено с рабочими ключами,
 * см. шапку `src/app/api/avatar/[team]/route.ts`. Зато официальный сайт
 * результатов (`ftc-events.firstinspires.org/2026/team/7`) подключает к
 * каждой своей странице один файл:
 *
 *   https://ftc-scoring.firstinspires.org/avatars/composed/{portalSeason}.css
 *
 * Это CSS-спрайт самого FIRST: правило `.team-<номер>` на каждую команду,
 * у которой аватарка загружена, и в нём путь к картинке на event-portal.
 * То есть список всех аватарок сезона публикует сам FIRST, одним запросом,
 * и ничьей чужой выгрузки для этого не нужно.
 *
 * Портал нумерует сезон по году, которым тот кончается: сезон 2026-27 -- это
 * `2027.css`, тогда как API и весь наш код зовут его 2026. Отсюда +1.
 *
 * Прогон дополняет снимок и не трогает чужие записи -- как
 * `fetch-team-social.mjs`. `handles` не трогает вовсе.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const PORTAL = 'https://event-portal.firstinspires.org';
const OUT = path.join(process.cwd(), 'src', 'data', 'team-social.json');
const SOURCE = 'official FIRST';

function seasonNow(now = new Date()) {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

/** Год, которым сезон кончается: так его зовёт портал. */
const PORTAL_SEASON = Number.parseInt(process.argv[2] ?? '', 10) || seasonNow() + 1;
const CSS = `https://ftc-scoring.firstinspires.org/avatars/composed/${PORTAL_SEASON}.css`;

/**
 * Номера и пути к картинкам из спрайта.
 *
 * Правило выглядит так:
 *   .team-7 { background-image: url("/ftc/2027/avatars/composed/7_<guid>"); }
 *
 * Первым правилом идёт `.team-avatar` с заглушкой, вшитой в сам файл как
 * `data:`-строка на несколько килобайт -- она не чья-то аватарка, и сюда
 * попасть не должна: берутся только пути, начинающиеся со слэша.
 */
export function parseAvatarCss(css) {
  const found = {};
  const rule = /\.team-(\d+)\s*\{\s*background-image:\s*url\(\s*["']?(\/[^"')\s]+)["']?\s*\)/g;
  for (const [, number, href] of css.matchAll(rule)) found[number] = `${PORTAL}${href}`;
  return found;
}

/** Самопроверка парсера, чтобы правка регулярки не прошла молча. */
if (process.argv.includes('--self-check')) {
  const sample = `
    .team-avatar { background-image: url("data:image/png;base64,AAAA"); }
    .team-7 { background-image: url("/ftc/2027/avatars/composed/7_abc-123"); }
    .team-1234 { background-image: url('/ftc/2027/avatars/composed/1234_def'); }
  `;
  const got = parseAvatarCss(sample);
  const want = {
    7: `${PORTAL}/ftc/2027/avatars/composed/7_abc-123`,
    1234: `${PORTAL}/ftc/2027/avatars/composed/1234_def`,
  };
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(ok ? 'парсер в порядке' : `парсер сломан: ${JSON.stringify(got)}`);
  process.exit(ok ? 0 : 1);
}

const response = await fetch(CSS, { headers: { Accept: 'text/css' }, redirect: 'follow' });
if (!response.ok) {
  console.error(`${response.status} ${CSS}`);
  process.exit(1);
}

const found = parseAvatarCss(await response.text());
console.log(`сезон портала ${PORTAL_SEASON}: аватарок в спрайте ${Object.keys(found).length}`);

if (Object.keys(found).length === 0) {
  console.error('ни одной аватарки не разобрано -- снимок не трогаем');
  process.exit(1);
}

let snapshot = { takenAt: '', note: '', handles: {}, photos: {} };
try {
  snapshot = { ...snapshot, ...JSON.parse(readFileSync(OUT, 'utf8')) };
} catch {
  console.log('снимка нет, начинаем с пустого');
}

const photos = { ...(snapshot.photos ?? {}) };
const takenAt = new Date().toISOString().slice(0, 10);

let added = 0;
let updated = 0;
let kept = 0;

for (const [key, url] of Object.entries(found)) {
  const existing = photos[key];
  if (existing && existing.source !== SOURCE) {
    kept += 1;
    continue;
  }
  if (existing && existing.value === url) continue;

  photos[key] = { value: url, source: SOURCE, url: CSS, takenAt, verified: false };
  if (existing) updated += 1;
  else added += 1;
}

writeFileSync(
  OUT,
  `${JSON.stringify({ ...snapshot, takenAt, handles: snapshot.handles ?? {}, photos }, null, 2)}\n`,
  'utf8',
);

console.log(`новых ${added}, обновлено ${updated}, чужих не тронуто ${kept}`);
console.log(`всего фотографий в снимке: ${Object.keys(photos).length}`);
console.log(`записано: ${OUT}`);
