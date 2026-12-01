import { cx } from './ui';

/**
 * Задачи на бонусные RP одного альянса.
 *
 * Это не очки, и строками в таблице счёта им не место: галочки посреди чисел
 * читаются как ещё одна графа начисления. Полоской значков видно с одного
 * взгляда, сколько бонусных очков и за что: выполненная горит цветом
 * альянса, невыполненная приглушена и зачёркнута.
 */
export function RpFlagStrip({
  flags,
  alliance,
}: {
  flags: { key: string; label: string; red: boolean; blue: boolean }[];
  alliance: 'red' | 'blue';
}) {
  // Сколько бонусных очков альянс взял: по зачёркнутым значкам это
  // приходилось пересчитывать глазами, а нужен ответ, а не исходные данные.
  const earnedCount = flags.filter((flag) => (alliance === 'red' ? flag.red : flag.blue)).length;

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
        {earnedCount}/{flags.length} RP
      </span>
      {flags.map((flag) => {
        const earned = alliance === 'red' ? flag.red : flag.blue;
        return (
          <span
            key={flag.key}
            title={flag.label}
            className={cx(
              'rounded border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]',
              earned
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
