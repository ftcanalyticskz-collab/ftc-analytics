'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { RecordSort } from '@/lib/leaderboard';
import { cx } from './ui';

/**
 * Which figure the ranking is by, as a segmented control.
 *
 * The columns were already sortable, but a sort arrow in a header answers
 * "order this table" -- and the question people actually arrive with is "who is
 * best at auto", which is a different ranking, not a re-ordering of this one.
 * Put at the top, the choice is visible before the table is read.
 *
 * It writes the same `sort` and `dir` the headers write, so the two controls
 * are one state and always agree: pick auOPR here and the Auto OPR column
 * shows its arrow.
 *
 * Only the figures this table actually holds appear. The official data behind
 * these rows publishes OPR and nothing else of the kind, so a tab for any
 * other rating would be a tab that cannot be filled.
 */

const METRICS: { id: RecordSort; label: string }[] = [
  { id: 'npOpr', label: 'npOPR' },
  { id: 'autoOpr', label: 'auOPR' },
  { id: 'dcOpr', label: 'teOPR' },
  { id: 'npAvg', label: 'npAVG' },
];

export function MetricSwitch({
  sort,
  desc,
  label,
  orderLabel,
  bestLabel,
  worstLabel,
}: {
  sort: RecordSort;
  desc: boolean;
  label: string;
  orderLabel: string;
  bestLabel: string;
  worstLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function go(mutate: (query: URLSearchParams) => void) {
    const query = new URLSearchParams(params.toString());
    mutate(query);
    query.delete('page');
    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  function pick(next: RecordSort) {
    if (next === sort) return;
    go((query) => {
      // npOpr is the default, so it is left out of the URL rather than spelled.
      if (next === 'npOpr') query.delete('sort');
      else query.set('sort', next);
      // A new ranking starts at its own top, biggest first.
      query.delete('dir');
    });
  }

  function setDesc(next: boolean) {
    if (next === desc) return;
    go((query) => {
      if (next) query.delete('dir');
      else query.set('dir', 'asc');
    });
  }

  return (
    <div className={cx('flex min-w-0 flex-nowrap items-center gap-1.5 sm:flex-wrap sm:gap-3', pending && 'opacity-60')}>
      <Group label={label}>
        {METRICS.map((metric) => (
          <Pill key={metric.id} active={metric.id === sort} onClick={() => pick(metric.id)}>
            {metric.label}
          </Pill>
        ))}
      </Group>

      {/**
       * Которым концом ранжировать -- одна кнопка, а не пара.
       *
       * Было: подпись «Order» и две пилюли, Best и Worst, в собственной
       * рамке -- три элемента и столько же места, сколько у всех четырёх
       * метрик вместе, ради выбора из двух состояний, одно из которых и так
       * видно по таблице. Теперь кнопка называет текущий порядок и
       * переключает его: читается как состояние, а не как ещё один фильтр.
       */}
      <button
        type="button"
        onClick={() => setDesc(!desc)}
        aria-label={orderLabel}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-hairline px-2.5 text-[13.5px] font-semibold text-muted transition hover:border-crimson/40 hover:text-ink active:scale-[0.97]"
      >
        <span aria-hidden className="text-[11px] text-dim">
          {desc ? '\u2193' : '\u2191'}
        </span>
        {desc ? bestLabel : worstLabel}
      </button>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {/* Подпись -- только на широком экране.
          На телефоне «Ranked by» и «Order» занимали больше места, чем сами
          пилюли, и ряд не помещался в строку. Что означает выбор, видно по
          самим кнопкам. */}
      <span className="hidden shrink-0 text-[13px] text-dim sm:block">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="scroll-thin flex min-w-0 w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border border-hairline bg-panel2 p-0.5"
      >
        {children}
      </div>
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'shrink-0 rounded-lg px-1.5 py-1 text-[12px] font-bold transition active:scale-[0.96] sm:px-3 sm:py-1.5 sm:text-[14px]',
        // The deep red, not the accent: white on the accent red is about
        // 2.9:1 and these labels are small. Inactive is grey, so the strip
        // has exactly one coloured item -- the one that is chosen.
        active ? 'bg-crimsonDeep text-white' : 'text-muted hover:bg-panel hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
