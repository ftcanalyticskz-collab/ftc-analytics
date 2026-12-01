#!/usr/bin/env node
/**
 * Проверка шлагбаума на запросах к провайдеру.
 *
 *   node scripts/check-provider-limit.mjs
 *
 * `limited` пропускает наружу не больше `PROVIDER_CONCURRENCY` запросов
 * разом -- на этом держится скорость страниц, которые расходятся по ростеру
 * или по турнирам команды. Проверять это руками нечем: в браузере видно
 * только итоговое время, а оно зависит ещё и от того, в настроении ли FIRST.
 *
 * Поэтому `fetch` здесь подменяется счётчиком: сорок запросов разом, и пик
 * одновременных не должен превысить предел. Заодно проверяется, что очередь
 * не теряет запросы и не застревает -- все сорок должны вернуться.
 *
 * Запускается на Node 24, который читает `.ts` сам, так что проверяется тот
 * же код, что идёт в сборку, а не его пересказ.
 */

import assert from 'node:assert/strict';
import { register } from 'node:module';

// Код проекта импортирует без расширений; Node так не умеет.
register('./ts-resolve.mjs', import.meta.url);

const LIMIT = 4;
process.env.PROVIDER_CONCURRENCY = String(LIMIT);

let inflight = 0;
let peak = 0;
let served = 0;

globalThis.fetch = async () => {
  inflight += 1;
  peak = Math.max(peak, inflight);
  served += 1;
  // Ответ не мгновенный, иначе запросы не успеют встретиться в очереди.
  await new Promise((resolve) => setTimeout(resolve, 20));
  inflight -= 1;
  return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const { limited } = await import('../src/lib/limit.ts');

const results = await Promise.all(
  Array.from({ length: 40 }, (_, index) => limited(() => fetch(`https://example.test/${index}`))),
);

assert.equal(results.length, 40, 'все запросы должны вернуться');
assert.ok(
  results.every((value) => value.status === 200),
  'каждый запрос должен вернуть ответ',
);
assert.equal(served, 40, `наружу должно уйти 40 запросов, ушло ${served}`);
assert.ok(peak <= LIMIT, `одновременных запросов не больше ${LIMIT}, было ${peak}`);
assert.ok(peak > 1, 'запросы должны идти параллельно, а не по одному');
assert.equal(inflight, 0, 'очередь не должна остаться занятой');

console.log(`ok: 40 запросов, пик одновременных ${peak} при пределе ${LIMIT}`);
