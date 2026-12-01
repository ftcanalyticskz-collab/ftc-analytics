#!/usr/bin/env node
/**
 * Самопроверка расчёта OPR: `node scripts/check-opr.mjs`
 *
 * Два вида проверки.
 *
 * 1. Синтетика: придумываем командам вклады, складываем из них счёт матчей и
 *    смотрим, восстановит ли расчёт исходные числа. Если да -- система и
 *    решатель верны.
 * 2. Живой турнир: берём настоящие матчи из FTC Events и проверяем, что сумма
 *    вкладов альянса сходится со настоящим счётом. Для этого нужны ключи
 *    FTC_EVENTS_USERNAME и FTC_EVENTS_TOKEN; без них этот шаг пропускается.
 *
 * Запускается руками: это проверка математики, а не часть сборки.
 */

import assert from 'node:assert/strict';
import process from 'node:process';


// Node 24 снимает типы сам, поэтому .ts импортируется напрямую -- без сборки,
// без лишней зависимости и, главное, ровно тот файл, который идёт в прод.
const { computeOpr } = await import('../src/lib/opr.ts');

/** Матч из вкладов: счёт альянса -- сумма вкладов его команд. */
function synthetic(truth, red, blue) {
  const sum = (lineup, part) => lineup.reduce((total, team) => total + truth[team][part], 0);
  return {
    red,
    blue,
    redFinal: sum(red, 'total'),
    blueFinal: sum(blue, 'total'),
    redFoul: 0,
    blueFoul: 0,
    redAuto: sum(red, 'auto'),
    blueAuto: sum(blue, 'auto'),
    redEndgame: sum(red, 'endgame'),
    blueEndgame: sum(blue, 'endgame'),
  };
}

function checkSynthetic() {
  const truth = {
    1: { total: 60, auto: 20, endgame: 10 },
    2: { total: 45, auto: 10, endgame: 5 },
    3: { total: 30, auto: 5, endgame: 10 },
    4: { total: 15, auto: 0, endgame: 0 },
    5: { total: 80, auto: 25, endgame: 15 },
    6: { total: 10, auto: 2, endgame: 5 },
  };

  // Каждая команда играет с разными напарниками: иначе вклады неразделимы.
  const pairs = [
    [[1, 2], [3, 4]],
    [[1, 3], [2, 5]],
    [[1, 4], [5, 6]],
    [[1, 5], [2, 3]],
    [[1, 6], [4, 5]],
    [[2, 4], [3, 6]],
    [[2, 6], [4, 5]],
    [[3, 5], [1, 2]],
    [[4, 6], [1, 3]],
    [[5, 6], [2, 4]],
  ];

  const rows = computeOpr(pairs.map(([red, blue]) => synthetic(truth, red, blue)));

  for (const [team, expected] of Object.entries(truth)) {
    const row = rows.get(Number(team));
    assert.ok(row, `нет строки для команды ${team}`);
    assert.ok(
      Math.abs(row.opr - expected.total) < 0.01,
      `OPR команды ${team}: ждали ${expected.total}, вышло ${row.opr.toFixed(3)}`,
    );
    assert.ok(
      Math.abs(row.autoOpr - expected.auto) < 0.01,
      `autoOPR команды ${team}: ждали ${expected.auto}, вышло ${row.autoOpr.toFixed(3)}`,
    );
    assert.ok(
      Math.abs(row.endgameOpr - expected.endgame) < 0.01,
      `endgameOPR команды ${team}: ждали ${expected.endgame}, вышло ${row.endgameOpr.toFixed(3)}`,
    );
    // Без штрафных npOPR равен OPR, а teleOPR -- остаток без автонома и финала.
    assert.ok(Math.abs(row.npOpr - expected.total) < 0.01, `npOPR команды ${team} разошёлся`);
    assert.ok(
      Math.abs(row.teleOpr - (expected.total - expected.auto - expected.endgame)) < 0.01,
      `teleOPR команды ${team} разошёлся`,
    );
  }
  console.log('синтетика: вклады восстановлены точно (6 команд, 10 матчей)');
}

/** Турнир из четырёх команд, всегда вместе: вклады неразделимы. */
function checkDegenerate() {
  const rows = computeOpr([
    {
      red: [1, 2],
      blue: [3, 4],
      redFinal: 100,
      blueFinal: 80,
      redFoul: 0,
      blueFoul: 0,
      redAuto: 30,
      blueAuto: 20,
      redEndgame: 10,
      blueEndgame: 10,
    },
  ]);
  assert.equal(rows.size, 4, 'вырожденный турнир должен дать строки на все команды');
  for (const row of rows.values()) {
    assert.ok(Number.isFinite(row.opr), 'OPR должен быть числом, а не NaN или бесконечностью');
  }
  console.log('вырожденный случай: один матч -- числа конечные, расчёт не падает');
}

function checkEmpty() {
  assert.equal(computeOpr([]).size, 0);
  assert.equal(
    computeOpr([
      { red: [], blue: [], redFinal: 0, blueFinal: 0, redFoul: 0, blueFoul: 0, redAuto: 0, blueAuto: 0, redEndgame: 0, blueEndgame: 0 },
    ]).size,
    0,
  );
  console.log('пустой список: пусто, без исключений');
}

async function checkLive() {
  const user = process.env.FTC_EVENTS_USERNAME;
  const token = process.env.FTC_EVENTS_TOKEN;
  if (!user || !token) {
    console.log('живой турнир: пропущен, нет FTC_EVENTS_USERNAME / FTC_EVENTS_TOKEN');
    return;
  }

  const season = Number(process.argv[2] ?? 2026);
  const code = process.argv[3] ?? 'KZASQ1';
  const auth = `Basic ${Buffer.from(`${user}:${token}`).toString('base64')}`;
  const response = await fetch(
    `https://ftc-api.firstinspires.org/v2.0/${season}/matches/${code}?tournamentLevel=qual`,
    { headers: { Authorization: auth } },
  );
  if (!response.ok) {
    console.log(`живой турнир: ${season}/${code} ответил ${response.status}, пропускаем`);
    return;
  }

  const body = await response.json();
  const matches = (body.matches ?? [])
    .filter((match) => match.scoreRedFinal != null)
    .map((match) => ({
      red: match.teams.filter((t) => t.station?.startsWith('Red')).map((t) => t.teamNumber),
      blue: match.teams.filter((t) => t.station?.startsWith('Blue')).map((t) => t.teamNumber),
      redFinal: match.scoreRedFinal,
      blueFinal: match.scoreBlueFinal,
      redFoul: match.scoreRedFoul ?? 0,
      blueFoul: match.scoreBlueFoul ?? 0,
      redAuto: match.scoreRedAuto ?? 0,
      blueAuto: match.scoreBlueAuto ?? 0,
      // В этой проверке берём только /matches, без разбивки: здесь важно, что
      // система сходится со счётом, а не точность фаз.
      redEndgame: 0,
      blueEndgame: 0,
    }));

  assert.ok(matches.length > 0, `у ${season}/${code} нет отыгранных квалификационных матчей`);
  const rows = computeOpr(matches);
  assert.ok(rows.size > 0, 'расчёт не вернул ни одной команды');

  /**
   * Метод наименьших квадратов не обязан попадать в счёт каждого матча
   * точно -- он минимизирует общую ошибку. Проверяем, что средняя ошибка
   * мала по сравнению со средним счётом: это и значит, что числа осмысленные.
   */
  let error = 0;
  let total = 0;
  for (const match of matches) {
    for (const [lineup, score] of [
      [match.red, match.redFinal],
      [match.blue, match.blueFinal],
    ]) {
      const predicted = lineup.reduce((sum, team) => sum + (rows.get(team)?.opr ?? 0), 0);
      error += Math.abs(predicted - score);
      total += score;
    }
  }
  const sides = matches.length * 2;
  const share = error / total;
  console.log(
    `живой турнир ${season}/${code}: ${matches.length} матчей, ${rows.size} команд, ` +
      `средняя ошибка ${(error / sides).toFixed(1)} очка при среднем счёте ${(total / sides).toFixed(1)} (${(share * 100).toFixed(1)}%)`,
  );
  assert.ok(share < 0.25, `ошибка ${(share * 100).toFixed(1)}% слишком велика -- расчёт не сходится с реальным счётом`);

  const best = [...rows.values()].sort((a, b) => b.opr - a.opr).slice(0, 5);
  console.log('верхушка по OPR:');
  for (const row of best) {
    console.log(
      `  ${String(row.teamNumber).padStart(5)}  OPR ${row.opr.toFixed(1)}  npOPR ${row.npOpr.toFixed(1)}  auto ${row.autoOpr.toFixed(1)}  tele+endgame ${row.teleOpr.toFixed(1)}`,
    );
  }
}

checkSynthetic();
checkDegenerate();
checkEmpty();
await checkLive();
console.log('OPR: все проверки прошли');
