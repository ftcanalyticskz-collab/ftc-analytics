#!/usr/bin/env node
/**
 * Самопроверка шкалы уровня турнира: пороги, края и пустое поле.
 *
 *   node scripts/check-event-strength.mjs
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Код проекта импортирует без расширений; для запуска на Node дописываем.
register('./ts-resolve.mjs', import.meta.url);
const { levelFor, fieldScore } = await import('../src/lib/eventStrength.ts');

// Уровень 1-10 по порогам: края, граница и порядок.
assert.equal(levelFor(0), 1);
assert.equal(levelFor(23.2), 1, 'порог входит в свой уровень');
assert.equal(levelFor(23.3), 2);
assert.equal(levelFor(83.5), 9);
assert.equal(levelFor(83.6), 10, 'выше последнего порога');

// fieldScore: половина -- топ-3, половина -- медиана всего поля.
assert.equal(fieldScore([]), 0, 'пустое поле -- ноль, не NaN');
assert.equal(fieldScore([10, 20, 30, 100]), 37.5, 'топ-3 [20,30,100]=50, медиана [20,30]=25 -> 37.5');
// Один суперматч/новичок не должен решать исход так, как решил бы он среднее.
{
  const oprs = [1, 1, 1, 100];
  const mean = oprs.reduce((sum, value) => sum + value, 0) / oprs.length;
  assert.ok(fieldScore(oprs) < mean, 'медианная половина гасит выброс сильнее, чем среднее по всему полю');
  assert.equal(fieldScore(oprs), 17.5, 'топ-3 [1,1,100]=34, медиана [1,1]=1 -> 17.5');
}

console.log('event strength scale: ok');
