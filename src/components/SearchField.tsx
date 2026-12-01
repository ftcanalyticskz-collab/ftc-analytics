import type { ReactNode } from 'react';
import { cx } from './ui';

/**
 * One look for every search box on the site.
 *
 * There were six, each styled where it was written: different heights, three
 * different focus colours, and only one of them with a magnifier. A search box
 * should be recognisable as a search box before it is read, and that only works
 * if they all agree.
 *
 * The ring is on at rest, not only on focus. These are the controls the pages
 * are built around, and a field that looks like every other dark rectangle has
 * to be hunted for.
 */

/** `lg` for a page's primary search, `md` inside a panel, `sm` in a row. */
export type SearchSize = 'sm' | 'md' | 'lg';

export function searchFieldClass(size: SearchSize = 'md'): string {
  return cx(
    // Красный -- только в фокусе. В покое поле стояло в красной рамке с
    // красным же ореолом вокруг: так выделяют одно действие на экране, а
    // полей на странице бывает три, и все они кричали одинаково.
    'w-full rounded-xl border bg-panel text-ink outline-none transition',
    'border-hairline placeholder:text-dim',
    'hover:border-muted focus:border-crimson',
    size === 'lg' && 'h-10 pl-10 pr-3 text-[15px] sm:h-14 sm:pl-14 sm:text-base',
    size === 'md' && 'h-9 pl-9 pr-3 text-[14px] sm:h-11 sm:pl-10 sm:pr-3.5 sm:text-[15px]',
    size === 'sm' && 'h-9 rounded-lg pl-8 pr-2.5 text-[14px]',
  );
}

/**
 * The magnifier, positioned for the matching size.
 *
 * Above the field rather than level with it: the input is painted later and its
 * background is opaque, so at the same depth the icon disappears under it.
 */
export function SearchIcon({ size = 'md' }: { size?: SearchSize }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      className={cx(
        // z-30, not z-50. The icon only needs to sit above the input's own
        // opaque background; at z-50 it also sat above the results list that
        // opens under the field, so the magnifier floated across the first
        // team in it.
        'pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 text-dim',
        size === 'lg' && 'left-4 h-5 w-5 sm:h-6 sm:w-6',
        size === 'md' && 'left-3 h-[18px] w-[18px]',
        size === 'sm' && 'left-2.5 h-4 w-4',
      )}
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </svg>
  );
}

/** Wraps a field so the icon can sit inside it. */
export function SearchWrap({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('relative min-w-0', className)}>{children}</div>;
}
