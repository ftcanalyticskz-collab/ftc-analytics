/**
 * Проверка формул на придуманном турнире, где ответ известен заранее.
 *
 * Остальные скрипты в `scripts/` стучатся в живой API и проверяют, что он
 * отвечает. Здесь наоборот: сети нет вовсе, матчи собраны так, что у системы
 * есть единственное решение, и его можно выписать на бумаге. Если расчёт
 * разойдётся с ним, виноват расчёт, а не чужой сервер.
 *
 * Запуск: `npm run check:formulas`
 */
import { computeOpr, type OprMatch } from '../src/lib/opr.ts';

const TEAMS = [101, 102, 103, 104, 105, 106];
/** Сколько очков «на самом деле» приносит каждая команда. */
const VALUE = new Map(TEAMS.map((team, i) => [team, (i + 1) * 10]));
const WHOLE = [...VALUE.values()].reduce((a, b) => a + b, 0); // 210

const sum = (lineup: number[]): number => lineup.reduce((a, t) => a + VALUE.get(t)!, 0);

/**
 * Все десять способов разбить шесть команд на два альянса по трое.
 *
 * Десяти матчей хватает, чтобы вклады стали различимы: каждая пара команд
 * играет вместе четыре раза и против друг друга шесть, и система выходит
 * невырожденной. На меньшем наборе решение не единственно, и сверять было бы
 * не с чем.
 */
const matches: OprMatch[] = [];
for (let mask = 0; mask < 64; mask += 1) {
  const red = TEAMS.filter((_, i) => (mask >> i) & 1);
  if (red.length !== 3 || !red.includes(TEAMS[0])) continue;
  const blue = TEAMS.filter((team) => !red.includes(team));
  const redFinal = sum(red);
  const blueFinal = sum(blue);
  matches.push({
    red,
    blue,
    redFinal,
    blueFinal,
    // Штрафных нет: npOpr обязан совпасть с opr.
    redFoul: 0,
    blueFoul: 0,
    // Фазы -- ровные доли счёта, чтобы их тоже можно было проверить точно.
    redAuto: redFinal / 4,
    blueAuto: blueFinal / 4,
    redEndgame: redFinal / 5,
    blueEndgame: blueFinal / 5,
  });
}

const rows = computeOpr(matches);
let failures = 0;

function near(what: string, got: number | undefined, want: number): void {
  const ok = got !== undefined && Math.abs(got - want) < 1e-3;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${got?.toFixed(3) ?? 'нет'} (ждали ${want.toFixed(3)})`);
}

console.log(`Матчей: ${matches.length}, команд: ${rows.size}`);

for (const team of TEAMS) {
  const row = rows.get(team);
  const value = VALUE.get(team)!;

  // OPR -- это и есть вклад, который мы заложили.
  near(`${team} OPR`, row?.opr, value);
  // Штрафных нет, значит npOpr тот же.
  near(`${team} npOPR`, row?.npOpr, value);
  /**
   * DPR. Счёт соперника всегда `210 - счёт своего альянса`, поэтому для любой
   * тройки сумма DPR равна `210 - сумма вкладов`. Отсюда единственное
   * решение: `dpr = 70 - вклад`.
   */
  near(`${team} DPR`, row?.dpr, WHOLE / 3 - value);
  // CCWM = OPR - DPR, по определению.
  near(`${team} CCWM`, row?.ccwm, value - (WHOLE / 3 - value));
  near(`${team} auOPR`, row?.autoOpr, value / 4);
  near(`${team} endOPR`, row?.endgameOpr, value / 5);
  // Ручное управление -- остаток: 1 - 1/4 - 1/5.
  near(`${team} teOPR`, row?.teleOpr, value * (1 - 1 / 4 - 1 / 5));
  near(`${team} матчей`, row?.matches, 10);
}

// Пустой вход не должен падать.
if (computeOpr([]).size !== 0) {
  failures += 1;
  console.log('FAIL пустой список матчей дал непустой результат');
}

console.log(failures === 0 ? '\nВсе формулы сошлись.' : `\nРасхождений: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
