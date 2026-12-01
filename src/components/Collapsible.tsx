'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './ui';

/**
 * A section you open when you want it.
 *
 * The guide holds a whole game manual, and laid out flat it was a wall: the
 * one thing someone came for was ten screens down. Each part is a heading you
 * can read in a second and open if it is the one you need.
 *
 * `defaultOpen` is for the part most people arrive for. Everything else starts
 * shut, so the page you land on is a list of what is here rather than all of
 * it at once.
 */
export function Collapsible({
  title,
  hint,
  badge,
  defaultOpen = false,
  anchor,
  children,
}: {
  title: string;
  /** One line on what is inside, read before deciding to open it. */
  hint?: string;
  badge?: string;
  defaultOpen?: boolean;
  /**
   * A name this section answers to in the URL, so something far up the page
   * can send you here and have it already open when you arrive. Landing on a
   * shut section is the same as not having been sent anywhere.
   */
  anchor?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const host = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!anchor) return;

    function check() {
      if (window.location.hash !== `#${anchor}`) return;
      setOpen(true);
      // After the open, so it scrolls to the section's full height.
      requestAnimationFrame(() => host.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }

    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [anchor]);

  return (
    <section
      ref={host}
      id={anchor}
      className="overflow-hidden rounded-xl border border-hairline bg-panel scroll-mt-4"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-panel2/60"
      >
        <span
          aria-hidden
          className={cx(
            'grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[14px] font-bold transition',
            open ? 'bg-crimsonDeep text-white' : 'bg-panel2 text-crimsonText',
          )}
        >
          {open ? '−' : '+'}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-bold uppercase tracking-[0.1em] text-ink">{title}</span>
            {badge && (
              <span className="nums rounded bg-panel2 px-1.5 py-0.5 text-[12.5px] font-bold text-dim">{badge}</span>
            )}
          </span>
          {hint && <span className="mt-0.5 block text-[13px] text-dim">{hint}</span>}
        </span>
      </button>

      {open && <div className="border-t border-hairline p-4">{children}</div>}
    </section>
  );
}
