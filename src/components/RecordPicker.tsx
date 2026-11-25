'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cx } from './ui';

/**
 * Which record leads the page.
 *
 * The no-penalty match score is the headline by default -- that is the figure
 * FTC keeps records on -- and this picks any of the others to take its place,
 * so the page answers "show me the autonomous record" without scrolling for it.
 *
 * Drawn as a row of pills rather than a dropdown, like the metric switch on the
 * ranking: the choices are few, and a closed dropdown hides the fact that there
 * is an autonomous record to look at.
 */
export function RecordPicker({
  options,
  value,
  label,
  openLabel,
  hideLabel,
}: {
  options: { key: string; label: string }[];
  value: string;
  label: string;
  openLabel: string;
  hideLabel: string;
}) {
  /**
   * Shut on a phone until asked for.
   *
   * These labels are sentences -- "Highest match score (with penalties)" --
   * so the five of them are five rows above the record itself. Closed, the
   * row says which one is showing; `sm:` keeps the full set on a laptop,
   * where it costs one line.
   */
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function pick(next: string) {
    const query = new URLSearchParams(params.toString());
    if (next) query.set('record', next);
    else query.delete('record');
    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  const current = options.find((option) => option.key === value) ?? options[0];

  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', pending && 'opacity-60')}>
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        <button
          type="button"
          onClick={() => setOpen((was) => !was)}
          aria-expanded={open}
          className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-muted transition hover:text-crimson sm:hidden"
        >
          {open ? hideLabel : openLabel}
        </button>
      </div>

      {/* Closed: the one that is showing, as the button that opens the rest. */}
      {!open && current && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full rounded-lg bg-crimsonDeep px-3 py-2 text-left text-[13.5px] font-bold text-white sm:hidden"
        >
          {current.label}
        </button>
      )}
      <div
        role="group"
        aria-label={label}
        className={cx(
          'scroll-thin w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border border-hairline bg-panel2 p-0.5 sm:flex',
          open ? 'flex' : 'hidden',
        )}
      >
        {options.map((option) => {
          const active = option.key === value;

          return (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                pick(option.key);
                setOpen(false);
              }}
              aria-pressed={active}
              className={cx(
                'shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition sm:px-3 sm:text-[13.5px]',
                // Один красный элемент на полосу -- тот, что выбран. Остальные
                // серые: пять красных надписей подряд не оставляют глазу
                // ничего, за что зацепиться.
                active ? 'bg-crimsonDeep text-white' : 'text-muted hover:bg-panel hover:text-ink',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
