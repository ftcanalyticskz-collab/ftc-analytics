#!/usr/bin/env node
/**
 * Самопроверка шкалы звёзд: доли, края и вырожденный случай.
 *
 *   node scripts/check-event-strength.mjs
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Код проекта импортирует без расширений; для запуска на Node дописываем.
register('./ts-resolve.mjs', import.meta.url);
const { starsFor } = await import('../src/lib/eventStrength.ts');

// Сто турниров: первые десять -- пять звёзд, последняя четверть -- одна.
assert.equal(starsFor(1, 100), 5, 'первый турнир сезона -- пять звёзд');
assert.equal(starsFor(10, 100), 5, 'граница десятой части ещё пятая звезда');
assert.equal(starsFor(11, 100), 4);
assert.equal(starsFor(25, 100), 4, 'граница четверти');
assert.equal(starsFor(26, 100), 3);
assert.equal(starsFor(50, 100), 3, 'середина');
assert.equal(starsFor(51, 100), 2);
assert.equal(starsFor(75, 100), 2);
assert.equal(starsFor(76, 100), 1, 'нижняя четверть -- одна звезда');
assert.equal(starsFor(100, 100), 1);

// Двадцать турниров: доли те же, просто грубее.
assert.equal(starsFor(2, 20), 5, 'десятая часть от двадцати -- два турнира');
assert.equal(starsFor(3, 20), 4);
assert.equal(starsFor(20, 20), 1, 'последний');
// Пустая шкала не должна делить на ноль.
assert.equal(starsFor(1, 0), 1);

console.log('event strength scale: ok');
