/**
 * EPA -- оценка команды, которая помнит порядок матчей.
 *
 * OPR решает всю систему разом: он отвечает на вопрос «сколько команда
 * приносила в среднем за сезон». Вопрос, на который он ответить не может, --
 * «какая команда сейчас». А это и есть обычное положение дел: робота
 * доделывают по ходу сезона, и сентябрьский турнир тянет оценку вниз до
 * декабря.
 *
 * EPA идёт по матчам в порядке времени. Перед каждым матчем складывается
 * ожидаемый счёт альянса, после матча оценка каждого участника двигается на
 * долю ошибки. Поздние матчи поэтому весят больше ранних -- не потому что им
 * назначен вес, а потому что они последними сдвинули число.
 *
 * Идея не наша: так считают EPA в FRC (Statbotics). Готовой формулы под FTC
 * там нет -- у FRC альянс из трёх роботов и свои фазы, -- поэтому здесь
 * выписана своя, под альянс из двух, и все её постоянные стоят ниже явно, а
 * не спрятаны в коде.
 *
 *   epa      -- из счёта без штрафных, как npOPR;
 *   autoEpa  -- из автонома;
 *   endgameEpa -- из финала матча;
 *   teleEpa  -- остаток `epa - autoEpa - endgameEpa`.
 *
 * Считается только по квалификации, как и OPR: в плей-офф альянсы выбраны, а
 * не разыграны.
 */

/** Один альянс одного матча. Вызывающий обязан подать их по времени. */
export interface EpaMatch {
  lineup: number[];
  np: number;
  auto: number;
  endgame: number;
}

export interface EpaRow {
  teamNumber: number;
  epa: number;
  autoEpa: number;
  endgameEpa: number;
  teleEpa: number;
  matches: number;
}

/**
 * Насколько сильно один матч двигает оценку.
 *
 * Первые матчи команды двигают её сильно: до них о команде не известно
 * ничего, и держаться за стартовое значение незачем. Дальше шаг падает,
 * иначе один неудачный матч сбрасывал бы всё, что набрано за сезон.
 *
 * Порог в шесть матчей -- это ровно одна квалификация FTC: после первого
 * турнира команда перестаёт быть неизвестной. Восемнадцать -- примерно три
 * турнира, то есть весь сезон у большинства.
 */
function step(played: number): number {
  if (played < 6) return 0.5;
  if (played < 18) return 0.3;
  return 0.2;
}

/**
 * Стартовая оценка новой команды -- половина среднего счёта альянса из уже
 * сыгранных матчей.
 *
 * Берётся именно «из уже сыгранных», а не среднее по сезону целиком. Среднее
 * по сезону знает будущее: в сентябре оно подсказало бы, сколько будут
 * набирать в декабре, и проверка предсказаний после такого ничего не стоит.
 */
interface Running {
  sum: number;
  count: number;
}

function baseline(running: Running): number {
  return running.count === 0 ? 0 : running.sum / running.count / 2;
}

/**
 * Пошаговый расчёт.
 *
 * Нужен не только внутри: проверка «лучше ли EPA, чем OPR» обязана идти по
 * матчам в порядке времени и спрашивать оценку до того, как матч учтён.
 * Пересчитывать весь сезон перед каждым матчем нельзя -- это квадрат от числа
 * матчей. Поэтому состояние живёт здесь, а `computeEpa` -- просто прогон по
 * списку. Один и тот же код: проверка не может померить не то, что показано.
 */
export interface EpaRun {
  /** Учесть один альянс одного матча. */
  observe(match: EpaMatch): void;
  /** Текущая оценка команды; `undefined`, пока она не сыграла ни разу. */
  get(team: number): number | undefined;
  /** Все оценки на сейчас. */
  rows(): Map<number, EpaRow>;
}

/** `prior`: how strong a team was last season, 1 being the average team. It only sets where the team starts. */
export function createEpa(prior?: Map<number, number>): EpaRun {
  const epa = new Map<number, number>();
  const autoEpa = new Map<number, number>();
  const endgameEpa = new Map<number, number>();
  const played = new Map<number, number>();

  const running: Running = { sum: 0, count: 0 };
  const runningAuto: Running = { sum: 0, count: 0 };
  const runningEnd: Running = { sum: 0, count: 0 };

  const num = (value: number): number => (Number.isFinite(value) ? value : 0);
  // Half of last season's lead over the average carries over: the best share on the matches of September to November 2026.
  const start = (team: number): number => baseline(running) * (1 + 0.5 * ((prior?.get(team) ?? 1) - 1));

  return {
    observe(match: EpaMatch): void {
      if (match.lineup.length === 0) return;

      const np = num(match.np);
      const auto = num(match.auto);
      const endgame = num(match.endgame);

      // Новичков сажаем на текущий уровень поля до того, как считать ошибку.
      for (const team of match.lineup) {
        if (!epa.has(team)) {
          epa.set(team, start(team));
          autoEpa.set(team, baseline(runningAuto));
          endgameEpa.set(team, baseline(runningEnd));
          played.set(team, 0);
        }
      }

      const predict = (table: Map<number, number>): number =>
        match.lineup.reduce((sum, team) => sum + (table.get(team) ?? 0), 0);

      const errors: [Map<number, number>, number][] = [
        [epa, np - predict(epa)],
        [autoEpa, auto - predict(autoEpa)],
        [endgameEpa, endgame - predict(endgameEpa)],
      ];

      for (const team of match.lineup) {
        const k = step(played.get(team) ?? 0);
        for (const [table, error] of errors) {
          table.set(team, (table.get(team) ?? 0) + (k * error) / match.lineup.length);
        }
        played.set(team, (played.get(team) ?? 0) + 1);
      }

      running.sum += np;
      running.count += 1;
      runningAuto.sum += auto;
      runningAuto.count += 1;
      runningEnd.sum += endgame;
      runningEnd.count += 1;
    },

    get(team: number): number | undefined {
      return epa.get(team) ?? (running.count && prior?.has(team) ? start(team) : undefined);
    },

    rows(): Map<number, EpaRow> {
      const result = new Map<number, EpaRow>();
      for (const [team, value] of epa) {
        const a = autoEpa.get(team) ?? 0;
        const e = endgameEpa.get(team) ?? 0;
        result.set(team, {
          teamNumber: team,
          epa: value,
          autoEpa: a,
          endgameEpa: e,
          teleEpa: value - a - e,
          matches: played.get(team) ?? 0,
        });
      }
      return result;
    },
  };
}

/** Весь сезон разом. Матчи обязаны идти по времени. */
export function computeEpa(matches: EpaMatch[]): Map<number, EpaRow> {
  const run = createEpa();
  for (const match of matches) run.observe(match);
  return run.rows();
}
