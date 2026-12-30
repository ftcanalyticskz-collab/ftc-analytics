#!/usr/bin/env node
/**
 * Проверка, что вход на сайт стоит один редирект, а не три.
 *
 *   node scripts/check-routes.mjs
 *
 * `normalizePath` приводит адрес к виду `/{язык}/{сезон}/{раздел}` за один
 * проход. Раньше это были три проверки подряд в middleware, и `/` уводил на
 * `/en`, тот на `/en/2026`, тот на `/en/2026/teams` -- три round trip до
 * первого байта по самому частому адресу сайта. Сломать это обратно легко и
 * незаметно: каждое правило по отдельности продолжит работать, просто
 * вернутся лишние хопы, а заметно это только по секундомеру.
 *
 * Проверяется чистая функция, а не живой сервер: ответ по адресу зависит ещё
 * и от сборки, а здесь нужен ровно один вопрос -- куда ведёт адрес.
 *
 * Старые адреса здесь же: ссылки с сезоном в запросе и турниры в прежнем
 * написании разосланы и должны продолжать работать.
 */

import assert from 'node:assert/strict';
import { register } from 'node:module';

// Код проекта импортирует без расширений; Node так не умеет.
register('./ts-resolve.mjs', import.meta.url);

const { normalizePath } = await import('../src/lib/route.ts');

/** [адрес, куда ведёт, сезон из запроса] */
const cases = [
  ['/', '/en/2026/rating', null],
  ['/en', '/en/2026/rating', null],
  ['/en/2026', '/en/2026/rating', null],
  ['/teams', '/en/2026/teams', null],
  ['/en/2026/teams', '/en/2026/teams', null],
  ['/en/2026/events', '/en/2026/events', null],
  ['/en/2026/teams/32728', '/en/2026/teams/32728', null],
  ['/about', '/en/about', null],
  ['/en/about', '/en/about', null],
  ['/en/admin', '/en/admin', null],
  // Старые ссылки.
  ['/en/teams', '/en/2025/teams', '2025'],
  ['/en/events/2025/USTEMKZ', '/en/2025/events/USTEMKZ', null],
  ['/en/2026/events/USTEMKZ', '/en/2026/events/USTEMKZ', null],
];

let failed = 0;

for (const [from, expected, season] of cases) {
  const got = normalizePath(from.split('/').filter(Boolean), season);
  const ok = got === expected;
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${from}${season ? `?season=${season}` : ''} -> ${got}${ok ? '' : `  ожидалось ${expected}`}`);
}

// Ни один адрес не должен требовать второго прохода: иначе редирект уводит
// туда, откуда снова уводит, и цепочка возвращается.
for (const [, expected] of cases) {
  const again = normalizePath(expected.split('/').filter(Boolean), null);
  assert.equal(again, expected, `${expected} уводит дальше на ${again}: цепочка редиректов вернулась`);
}

if (failed > 0) {
  console.error(`\n${failed} из ${cases.length} не прошли`);
  process.exit(1);
}

console.log(`\nok: ${cases.length} адресов, каждый окончателен за один проход`);
