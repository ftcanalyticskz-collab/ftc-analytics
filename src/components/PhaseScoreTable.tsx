import type { PhaseScoreRow, ScoreValue } from '@/lib/scoreRows';
import { cx } from './ui';

/**
 * Начисление очков: одна строка на игровую задачу, две фазы на альянс.
 *
 * Шапка двухэтажная -- альянс сверху, AUTO и TELE под ним. Без этого четыре
 * колонки чисел подписаны одинаково и непонятно, какая пара чья: подпись
 * цветом работает, пока таблицу видно целиком, и перестаёт при прокрутке.
 *
 * Пустая клетка -- это не ноль. `NA` говорит, что задачи в этой фазе нет
 * (улей в автономке не считают), а `0` -- что была и не выполнили.
 */
export function PhaseScoreTable({
  rows,
  redWon,
  blueWon,
  labels,
}: {
  rows: PhaseScoreRow[];
  redWon: boolean;
  blueWon: boolean;
  labels: { item: string; auto: string; teleop: string; red: string; blue: string };
}) {
  return (
    <div className="scroll-thin overflow-auto rounded-lg border border-hairline">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr>
            <th
              colSpan={2}
              className={cx(
                'px-2 py-1.5 text-center text-[12px] font-extrabold uppercase tracking-[0.1em]',
                redWon ? 'bg-allianceRed text-white' : 'bg-panel2 text-allianceRed',
              )}
            >
              {labels.red}
            </th>
            <th className="bg-panel2 px-2 py-1.5" />
            <th
              colSpan={2}
              className={cx(
                'px-2 py-1.5 text-center text-[12px] font-extrabold uppercase tracking-[0.1em]',
                blueWon ? 'bg-allianceBlue text-white' : 'bg-panel2 text-allianceBlue',
              )}
            >
              {labels.blue}
            </th>
          </tr>
          <tr className="bg-panel2/60 text-dim">
            {[labels.auto, labels.teleop].map((phase, index) => (
              <th key={index} className="px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.08em]">
                {phase}
              </th>
            ))}
            <th className="px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.08em]">
              {labels.item}
            </th>
            {[labels.auto, labels.teleop].map((phase, index) => (
              <th key={index} className="px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.08em]">
                {phase}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="nums divide-y divide-hairline">
          {rows.map((row) => (
            <tr key={row.key} className="transition-colors hover:bg-panel2/60">
              {/* Подпись посередине: альянсы расходятся от неё в свои стороны,
                  как на табло, и колонку больше не надо искать глазами. */}
              {row.phased ? (
                <>
                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} />
                  <Cell value={row.redTele} other={row.blueTele} alliance="red" won={redWon} />
                  <td className="whitespace-nowrap px-3 py-1.5 text-center text-muted">{row.label}</td>
                  <Cell value={row.blueAuto} other={row.redAuto} alliance="blue" won={blueWon} />
                  <Cell value={row.blueTele} other={row.redTele} alliance="blue" won={blueWon} />
                </>
              ) : (
                <>
                  {/* У общематчевой графы нет фазы, на которые её делят. */}
                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} span />
                  <td className="whitespace-nowrap px-3 py-1.5 text-center text-muted">{row.label}</td>
                  <Cell value={row.blueAuto} other={row.redAuto} alliance="blue" won={blueWon} span />
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
  value,
  other,
  alliance,
  span,
  won,
}: {
  value: ScoreValue;
  other: ScoreValue;
  alliance: 'red' | 'blue';
  span?: boolean;
  /** Этот альянс выиграл матч -- его столбцы залиты, как и в сводке. */
  won?: boolean;
}) {
  const ahead = typeof value === 'number' && typeof other === 'number' && value > other;

  return (
    <td
      colSpan={span ? 2 : undefined}
      className={cx(
        // Общематчевая графа стоит посередине пары, иначе прижатая вправо
        // читается как значение одной только телеоперации.
        'px-2 py-1.5',
        'text-center',
        won
          ? cx('text-white', alliance === 'red' ? 'bg-allianceRed/75' : 'bg-allianceBlue/75', ahead && 'font-bold')
          : // Проигравший альянс -- своей бледной подложкой: без неё его половина
            // сливается с фоном окна и раскладка перестаёт читаться как две стороны.
            cx(
              alliance === 'red' ? 'bg-allianceRed/[0.06]' : 'bg-allianceBlue/[0.06]',
              ahead ? (alliance === 'red' ? 'font-bold text-allianceRed' : 'font-bold text-allianceBlue') : 'text-ink',
            ),
      )}
    >
      {value === null ? (
        <span className={cx('text-[11px] italic', won ? 'text-white/55' : 'text-dim/60')}>NA</span>
      ) : typeof value === 'boolean' ? (
        // Крестик на залитом фоне тонет, если красить его в цвет альянса.
        <span className={cx(!value && (won ? 'text-white/50' : 'text-dim/70'))}>{value ? '✓' : '✕'}</span>
      ) : (
        value
      )}
    </td>
  );
}
