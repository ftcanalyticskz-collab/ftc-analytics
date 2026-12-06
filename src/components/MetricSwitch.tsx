'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { RecordSort } from '@/lib/leaderboard';
import { cx } from './ui';
import { NavIcon, type NavIconName } from './shell/NavIcon';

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

// EPA, CCWM and DPR are a rival site's signature metrics, so offering the
// same set made this a copy of their feature. We rank by the OPR family --
// the provider's own measures everyone in FTC uses -- and by average score.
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
      <Group label={label} icon="trophy">
        {METRICS.map((metric) => (
          <Pill key={metric.id} active={metric.id === sort} onClick={() => pick(metric.id)}>
            {metric.label}
          </Pill>
        ))}
      </Group>

      {/* Which end of the ranking. It lived above the table, away from the
          figure it applies to; "ranked by auOPR, worst first" is one choice
          made in two halves, so the halves sit together. */}
      <Group label={orderLabel} icon="sliders" fixed>
        <Pill active={desc} onClick={() => setDesc(true)}>
          {bestLabel}
        </Pill>
        <Pill active={!desc} onClick={() => setDesc(false)}>
          {worstLabel}
        </Pill>
      </Group>
    </div>
  );
}

function Group({
  label,
  children,
  fixed,
  icon,
}: {
  label: string;
  children: React.ReactNode;
  /** Never shrinks: the order pills are two words and must stay readable. */
  fixed?: boolean;
  icon?: NavIconName;
}) {
  return (
    <div className={cx('flex min-w-0 items-center gap-2', fixed && 'shrink-0')}>
      {/* Подпись -- только на широком экране.
          На телефоне «Ranked by» и «Order» занимали больше места, чем сами
          пилюли, и ряд не помещался в строку. Что означает выбор, видно по
          самим кнопкам. */}
      <span className="hidden shrink-0 items-center gap-1.5 text-[13px] text-dim sm:flex">
        {icon && <NavIcon name={icon} />}
        {label}
      </span>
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
