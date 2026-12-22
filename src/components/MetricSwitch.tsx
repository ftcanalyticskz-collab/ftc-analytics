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
    <div className={cx('flex min-w-0 items-center gap-2', pending && 'opacity-60')}>
      {/* Подпись -- только на широком экране.
          На телефоне «Ranked by» занимало больше места, чем сами пилюли, и
          ряд не помещался в строку. Что означает выбор, видно по кнопкам. */}
      <span className="hidden shrink-0 text-[13px] text-dim sm:block">{label}</span>

      {/**
       * Метрика и порядок -- одна полоса, а не две рамки рядом.
       *
       * Было: пилюли в своей рамке, а «Best» -- отдельной кнопкой другой
       * высоты и другой формы в полутора сантиметрах правее. Два контрола
       * об одном и том же (чем ранжировать и каким концом), нарисованные
       * двумя разными системами. Теперь это один сегментированный
       * переключатель: метрики, волосяная черта, и за ней порядок.
       */}
      <div
        role="group"
        aria-label={label}
        className="scroll-thin flex min-w-0 w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-hairline bg-panel2 p-0.5"
      >
        {METRICS.map((metric) => (
          <Pill key={metric.id} active={metric.id === sort} onClick={() => pick(metric.id)}>
            {metric.label}
          </Pill>
        ))}

        <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-hairline" />

        {/**
         * Best и Worst -- обе видны.
         *
         * Одна кнопка-состояние экономила место, но спрашивала угадать, что
         * будет по нажатию, и второй конец списка переставал существовать как
         * выбор. Это те же пилюли, что и у метрик, за волосяной чертой:
         * одна полоса, одна система, оба варианта названы.
         */}
        <span role="group" aria-label={orderLabel} className="flex shrink-0 items-center gap-0.5">
        <Pill active={desc} onClick={() => setDesc(true)}>
          <span aria-hidden className="mr-0.5 text-[10px] opacity-70">
            {'\u2193'}
          </span>
          {bestLabel}
        </Pill>
        <Pill active={!desc} onClick={() => setDesc(false)}>
          <span aria-hidden className="mr-0.5 text-[10px] opacity-70">
            {'\u2191'}
          </span>
          {worstLabel}
        </Pill>
        </span>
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
