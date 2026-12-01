import type { PhaseScoreRow, ScoreValue } from '@/lib/scoreRows';
import { cx } from './ui';

/**
 * Разбор счёта: одна строка на игровую задачу, четыре колонки -- две фазы
 * каждого альянса.
 *
 * Подпись задачи слева, а не посередине: в окне поверх списка читают сверху
 * вниз по названиям, и столбец названий должен быть один и на краю. Он
 * прилипший, поэтому на телефоне таблица прокручивается под ним вбок, а
 * видно всегда, о какой задаче речь.
 *
 * Пустая клетка -- это не ноль. `NA` говорит, что задачи в этой фазе нет
 * (улей в автономке не считают), а `0` -- что была и не выполнили.
 */
export function ScoreBreakdownTable({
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
  if (rows.length === 0) return null;

  return (
    <div className="scroll-thin overflow-x-auto rounded-lg border border-hairline">
      <table className="w-full min-w-[22rem] border-separate border-spacing-0 text-left text-[12.5px] sm:min-w-0 sm:text-[13px]">
        <thead>
          <tr>
            <th
              rowSpan={2}
              scope="col"
              className="sticky left-0 z-20 border-b border-hairline bg-panel2 px-2 py-1.5 text-left text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-dim sm:px-3 sm:text-[11px]"
            >
              {labels.item}
            </th>
            <th
              colSpan={2}
              scope="colgroup"
              className={cx(
                'px-1.5 py-1.5 text-center text-[11px] font-extrabold uppercase tracking-[0.1em] sm:px-2 sm:text-[12px]',
                redWon ? 'bg-allianceRed text-white' : 'bg-panel2 text-allianceRed',
              )}
            >
              {labels.red}
            </th>
            <th
              colSpan={2}
              scope="colgroup"
              className={cx(
                'px-1.5 py-1.5 text-center text-[11px] font-extrabold uppercase tracking-[0.1em] sm:px-2 sm:text-[12px]',
                blueWon ? 'bg-allianceBlue text-white' : 'bg-panel2 text-allianceBlue',
              )}
            >
              {labels.blue}
            </th>
          </tr>
          <tr className="text-dim">
            {[
              { phase: labels.auto, alliance: 'red' as const },
              { phase: labels.teleop, alliance: 'red' as const },
              { phase: labels.auto, alliance: 'blue' as const },
              { phase: labels.teleop, alliance: 'blue' as const },
            ].map((head, index) => (
              <th
                key={index}
                scope="col"
                className={cx(
                  'border-b border-hairline px-1.5 py-1 text-center text-[10px] font-semibold uppercase tracking-[0.06em] sm:px-2 sm:text-[11px]',
                  head.alliance === 'red' ? 'bg-allianceRed/[0.12]' : 'bg-allianceBlue/[0.12]',
                )}
              >
                {head.phase}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="nums">
          {rows.map((row) => (
            <tr key={row.key} className="group">
              <th
                scope="row"
                className="sticky left-0 z-10 max-w-[9rem] truncate border-b border-hairline bg-panel px-2 py-1.5 text-left font-normal text-muted group-hover:bg-panel2 sm:max-w-none sm:whitespace-nowrap sm:px-3"
                title={row.label}
              >
                {row.label}
              </th>
              {row.phased ? (
                <>
                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} />
                  <Cell value={row.redTele} other={row.blueTele} alliance="red" won={redWon} />
                  <Cell value={row.blueAuto} other={row.redAuto} alliance="blue" won={blueWon} />
                  <Cell value={row.blueTele} other={row.redTele} alliance="blue" won={blueWon} />
                </>
              ) : (
                <>
                  {/* У общематчевой графы нет фаз, на которые её делят. */}
                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} span />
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
        'border-b border-hairline px-1.5 py-1.5 text-center sm:px-2',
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
        // Прочерк значил бы ноль. `NA` -- что задачи в этой фазе нет вовсе.
        <span className={cx('text-[10.5px] italic', won ? 'text-white/55' : 'text-dim/60')} title="not applicable">
          NA
        </span>
      ) : typeof value === 'boolean' ? (
        // Крестик на залитом фоне тонет, если красить его в цвет альянса.
        <span
          aria-label={value ? 'yes' : 'no'}
          className={cx(!value && (won ? 'text-white/50' : 'text-dim/70'))}
        >
          {value ? '✓' : '✕'}
        </span>
      ) : (
        value
      )}
    </td>
  );
}
