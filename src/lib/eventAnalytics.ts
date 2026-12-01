import { computeOpr, type OprMatch, type OprRow } from './opr';
import type { MatchRecord } from './types';

/**
 * Аналитика турнира из его же матчей.
 *
 * Матчи уже загружены для таблицы результатов и приходят из FTC Events, то
 * есть от самого FIRST. Из них же считается всё остальное, что раньше брали у
 * сторонних сайтов: OPR и его части, лучший матч команды, устойчивость.
 * Ничего не запрашивается заново и ничего не берётся со стороны.
 */

/**
 * В OPR идёт только квалификация.
 *
 * В плей-офф альянсы выбраны, а не разыграны: сильные команды оказываются
 * вместе, и разделить их вклад нельзя -- система решит, что каждая из них
 * вдвое слабее, чем есть. Это общее правило расчёта, а не наше решение.
 */
export function oprFromMatches(matches: MatchRecord[]): Map<number, OprRow> {
  const rows: OprMatch[] = [];

  for (const match of matches) {
    if (!match.played || match.level !== 'qualification') continue;
    if (match.red.total == null || match.blue.total == null) continue;

    const side = (alliance: 'red' | 'blue') =>
      match.participants.filter((team) => team.alliance === alliance && !team.noShow).map((team) => team.teamNumber);

    const red = side('red');
    const blue = side('blue');
    if (red.length === 0 || blue.length === 0) continue;

    rows.push({
      red,
      blue,
      redFinal: match.red.total,
      blueFinal: match.blue.total,
      // Штрафные считаем через `totalNoPenalty`, когда он есть: это ровно те
      // очки, которые альянс получил за нарушения соперника.
      redFoul: match.red.totalNoPenalty != null ? match.red.total - match.red.totalNoPenalty : 0,
      blueFoul: match.blue.totalNoPenalty != null ? match.blue.total - match.blue.totalNoPenalty : 0,
      redAuto: match.red.auto ?? 0,
      blueAuto: match.blue.auto ?? 0,
      redEndgame: match.red.endgame ?? 0,
      blueEndgame: match.blue.endgame ?? 0,
    });
  }

  return computeOpr(rows);
}

/** Как команда отыграла свои матчи: лучший счёт и разброс. */
export interface TeamMatchSpread {
  /** Лучший счёт альянса, в котором играла команда. */
  maxScore: number | null;
  /** Средний счёт её альянсов. */
  avgScore: number | null;
  /**
   * Устойчивость: доля среднего, на которую счёт обычно не уходит в сторону.
   * `1` -- одинаковые матчи, `0` -- разброс размером со средний счёт.
   */
  reliability: number | null;
}

export function spreadFromMatches(matches: MatchRecord[]): Map<number, TeamMatchSpread> {
  const scores = new Map<number, number[]>();

  for (const match of matches) {
    if (!match.played || match.level !== 'qualification') continue;

    for (const team of match.participants) {
      if (team.noShow) continue;
      const score = team.alliance === 'red' ? match.red.total : match.blue.total;
      if (score == null) continue;
      const list = scores.get(team.teamNumber);
      if (list) list.push(score);
      else scores.set(team.teamNumber, [score]);
    }
  }

  const result = new Map<number, TeamMatchSpread>();

  for (const [teamNumber, list] of scores) {
    if (list.length === 0) continue;
    const avg = list.reduce((sum, value) => sum + value, 0) / list.length;
    // Разброс по одному матчу не определён: отклонение считается только там,
    // где есть от чего отклоняться.
    const deviation =
      list.length > 1
        ? Math.sqrt(list.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (list.length - 1))
        : null;

    result.set(teamNumber, {
      maxScore: Math.max(...list),
      avgScore: avg,
      reliability: deviation != null && avg > 0 ? Math.max(0, Math.min(1, 1 - deviation / avg)) : null,
    });
  }

  return result;
}
