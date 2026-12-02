/**
 * OPR и его составляющие, посчитанные нами из официальных результатов.
 *
 * Раньше эти числа брались у стороннего сайта. Теперь считаются здесь, по
 * счёту матчей из FTC Events -- то есть из данных самого FIRST. OPR это не
 * чья-то собственность, а решение системы уравнений: у каждого матча известен
 * счёт альянса и известно, кто в нём играл, а вклад команды -- неизвестное.
 * Матчей в разы больше, чем команд, поэтому система переопределена и решается
 * методом наименьших квадратов: ищем такие вклады, при которых сумма по
 * альянсу ближе всего к настоящему счёту.
 *
 * Считается четыре величины, по четырём числам, которые отдаёт FTC Events:
 *
 *   opr      -- из итогового счёта;
 *   npOpr    -- из итогового минус штрафные, то есть без очков, подаренных
 *               соперником: это то, что команда наиграла сама;
 *   autoOpr  -- из автонома;
 *   teleOpr  -- остаток `npOpr - autoOpr - endgameOpr`: ручное управление;
 *   endgameOpr -- из очков финала матча, когда игра их выделяет.
 *
 * Разбивку по фазам отдаёт официальный `/scores`: там у каждого альянса есть
 * и автоном, и ручное управление, и парковка. Поэтому фазы здесь настоящие, а
 * не поделённый на глаз итог.
 */

/** Один матч: кто играл и сколько получилось. */
export interface OprMatch {
  red: number[];
  blue: number[];
  redFinal: number;
  blueFinal: number;
  /** Штрафные, начисленные альянсу за нарушения соперника. */
  redFoul: number;
  blueFoul: number;
  redAuto: number;
  blueAuto: number;
  /** Очки финала матча, когда игра их выделяет. */
  redEndgame: number;
  blueEndgame: number;
}

export interface OprRow {
  teamNumber: number;
  opr: number;
  npOpr: number;
  /**
   * Defensive Power Rating: сколько в среднем набирает соперник, когда эта
   * команда на поле. Та же система, что у OPR, только в правой части стоит
   * счёт чужого альянса. Здесь меньше -- лучше.
   *
   * Это не «очки, отнятые защитой»: в FTC поля разделены, и напрямую мешать
   * сопернику почти нечем. Величина честнее читается как сила соперников,
   * которые команде доставались, вместе с тем немногим, на что она повлияла.
   */
  dpr: number;
  /**
   * Calculated Contribution to Winning Margin: `opr - dpr`, то есть вклад
   * команды в разрыв по счёту, а не в сам счёт.
   *
   * Обе величины решены на одной матрице `AᵀA`, и система линейна, поэтому
   * разность решений -- это в точности решение для разности правых частей,
   * то есть для маржи. Отдельного расчёта не нужно.
   */
  ccwm: number;
  autoOpr: number;
  teleOpr: number;
  endgameOpr: number;
  /** Сколько матчей команды попало в расчёт. */
  matches: number;
}

/**
 * Добавка к диагонали нормальных уравнений.
 *
 * Без неё система вырождается там, где команды всегда играли вместе и их
 * вклады неразделимы: на турнире из четырёх команд или в первый день, когда
 * сыграно два матча. Решение тогда уходит в бесконечность или падает делением
 * на ноль. С добавкой оно просто стягивается к нулю ровно в той части, которую
 * данные не различают, а там, где матчей хватает, сдвиг неразличимо мал.
 */
const RIDGE = 1e-6;

/**
 * Решить `A x = b` методом Гаусса с выбором ведущего элемента по столбцу.
 *
 * Матрица портится на месте -- она здесь одноразовая, а копия на каждый из
 * трёх расчётов стоила бы памяти на пустом месте.
 */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;

  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) {
      if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) pivot = row;
    }
    if (Math.abs(a[pivot][column]) < 1e-12) return null;

    if (pivot !== column) {
      [a[column], a[pivot]] = [a[pivot], a[column]];
      [b[column], b[pivot]] = [b[pivot], b[column]];
    }

    const lead = a[column][column];
    for (let row = column + 1; row < n; row += 1) {
      const factor = a[row][column] / lead;
      if (factor === 0) continue;
      for (let k = column; k < n; k += 1) a[row][k] -= factor * a[column][k];
      b[row] -= factor * b[column];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = b[row];
    for (let k = row + 1; k < n; k += 1) sum -= a[row][k] * x[k];
    x[row] = sum / a[row][row];
  }
  return x;
}

/**
 * Посчитать OPR по матчам.
 *
 * Матчи отбирает вызывающий: в OPR по общему правилу идёт только
 * квалификация, потому что в плей-офф альянсы выбраны, а не разыграны, и
 * вклады в них неразделимы.
 */
export function computeOpr(matches: OprMatch[]): Map<number, OprRow> {
  const result = new Map<number, OprRow>();

  const played = matches.filter(
    (match) => match.red.length > 0 && match.blue.length > 0 && Number.isFinite(match.redFinal) && Number.isFinite(match.blueFinal),
  );
  if (played.length === 0) return result;

  // Номера команд -> индексы в системе.
  const teams: number[] = [];
  const index = new Map<number, number>();
  const appearances = new Map<number, number>();
  for (const match of played) {
    for (const team of [...match.red, ...match.blue]) {
      if (!index.has(team)) {
        index.set(team, teams.length);
        teams.push(team);
      }
      appearances.set(team, (appearances.get(team) ?? 0) + 1);
    }
  }

  const n = teams.length;

  /**
   * Нормальные уравнения собираются сразу, без матрицы A целиком: в строке
   * альянса всего две единицы, поэтому `AᵀA` -- это просто счётчик того,
   * сколько раз каждая пара команд играла в одном альянсе.
   */
  const ata: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const targets = ['opr', 'npOpr', 'autoOpr', 'endgameOpr', 'dpr'] as const;
  const atb: Record<(typeof targets)[number], number[]> = {
    opr: new Array<number>(n).fill(0),
    npOpr: new Array<number>(n).fill(0),
    autoOpr: new Array<number>(n).fill(0),
    endgameOpr: new Array<number>(n).fill(0),
    dpr: new Array<number>(n).fill(0),
  };

  const num = (value: number): number => (Number.isFinite(value) ? value : 0);

  for (const match of played) {
    /**
     * Последним числом идёт счёт противоположного альянса: в DPR правая
     * часть -- это то, что набрали против команды, а не то, что набрала она.
     */
    const sides: [number[], number, number, number, number, number][] = [
      [match.red, num(match.redFinal), num(match.redFinal) - num(match.redFoul), num(match.redAuto), num(match.redEndgame), num(match.blueFinal)],
      [match.blue, num(match.blueFinal), num(match.blueFinal) - num(match.blueFoul), num(match.blueAuto), num(match.blueEndgame), num(match.redFinal)],
    ];

    for (const [lineup, total, noPenalty, auto, endgame, against] of sides) {
      for (const team of lineup) {
        const i = index.get(team)!;
        atb.opr[i] += total;
        atb.npOpr[i] += noPenalty;
        atb.autoOpr[i] += auto;
        atb.endgameOpr[i] += endgame;
        atb.dpr[i] += against;
        for (const other of lineup) ata[i][index.get(other)!] += 1;
      }
    }
  }

  for (let i = 0; i < n; i += 1) ata[i][i] += RIDGE;

  const solved: Partial<Record<(typeof targets)[number], number[]>> = {};
  for (const target of targets) {
    // solve() портит матрицу, поэтому на каждый расчёт своя копия.
    const copy = ata.map((row) => row.slice());
    solved[target] = solve(copy, atb[target].slice()) ?? new Array<number>(n).fill(0);
  }

  for (let i = 0; i < n; i += 1) {
    const opr = solved.opr![i];
    const npOpr = solved.npOpr![i];
    const autoOpr = solved.autoOpr![i];
    const endgameOpr = solved.endgameOpr![i];
    const dpr = solved.dpr![i];
    result.set(teams[i], {
      teamNumber: teams[i],
      opr,
      npOpr,
      dpr,
      ccwm: opr - dpr,
      autoOpr,
      endgameOpr,
      // Ручное управление -- остаток без автонома и без финала.
      teleOpr: npOpr - autoOpr - endgameOpr,
      matches: appearances.get(teams[i]) ?? 0,
    });
  }

  return result;
}

/**
 * OPR команды, привезённый с её прошлого турнира этого сезона.
 *
 * Нужен там, где турнир ещё не начался: до первых матчей своего OPR у команды
 * здесь нет, и единственное честное, что можно показать, -- как она играла в
 * прошлый раз, с прямым указанием, где именно.
 */
export interface PriorOpr {
  /** Турнир, откуда взята цифра, чтобы таблица могла назвать источник. */
  eventCode: string;
  npOpr: number;
  autoOpr: number;
  teleOpr: number;
  matches: number;
}
