import type { RpFlag } from '@/lib/scoreRows';
import { cx } from './ui';

/**
 * Очки рейтинга одного альянса: сколько взял и за что.
 *
 * Это не очки матча, и строками в таблице счёта им не место: галочки посреди
 * чисел читаются как ещё одна графа начисления. Полоской значков видно с
 * одного взгляда, сколько RP и за что: взятое горит цветом альянса,
 * невзятое приглушено и зачёркнуто.
 */
export function RpFlagStrip({
  flags,
  alliance,
}: {
  flags: RpFlag[];
  alliance: 'red' | 'blue';
}) {
  /**
   * Складываются очки, а не значки.
   *
   * Победа стоит трёх RP, бонусная задача -- одного, и счёт значков вместо
   * суммы занижал итог втрое у того, кто выиграл и больше ничего не взял.
   */
  const earned = flags.reduce(
    (sum, flag) => sum + ((alliance === 'red' ? flag.red : flag.blue) ? flag.points : 0),
    0,
  );
  const possible = flags.reduce((sum, flag) => sum + flag.points, 0);

  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-1 rounded-lg border p-1.5',
        alliance === 'red'
          ? 'border-allianceRed/40 bg-allianceRed/[0.07]'
          : 'border-allianceBlue/40 bg-allianceBlue/[0.07]',
      )}
    >
      <span
        className={cx(
          'nums mr-0.5 rounded px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em]',
          alliance === 'red' ? 'bg-allianceRed text-white' : 'bg-allianceBlue text-white',
        )}
      >
        {earned}/{possible} RP
      </span>
      {flags.map((flag) => {
        const taken = alliance === 'red' ? flag.red : flag.blue;
        return (
          <span
            key={flag.key}
            title={`${flag.label} -- ${flag.points} RP`}
            className={cx(
              'rounded border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]',
              taken
                ? alliance === 'red'
                  ? 'border-allianceRed/70 bg-allianceRed/25 text-allianceRed'
                  : 'border-allianceBlue/70 bg-allianceBlue/25 text-allianceBlue'
                : 'border-hairline text-dim/60 line-through',
            )}
          >
            {flag.label}
          </span>
        );
      })}
    </div>
  );
}
