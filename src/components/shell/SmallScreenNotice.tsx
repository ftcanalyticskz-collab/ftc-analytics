'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Said once, on a small screen.
 *
 * The site is a wall of tables and a 3D model, and on a phone some of it is
 * genuinely worse: tables scroll sideways and the field model is five
 * megabytes. Saying so is better than letting someone decide the page is
 * broken. It is a note, not an excuse -- anything here that is actually
 * broken on a phone is a bug and gets fixed.
 *
 * Shown once per browser. Someone who has read it does not need it on every
 * page for the rest of the season.
 */
const KEY = 'ftc_small_screen_notice';

export function SmallScreenNotice({ text, hide }: { text: string; hide: string }) {
  const [show, setShow] = useState(false);
  /**
   * The list pages have neither a wide table nor the 3D field. A profile, an
   * event and the guide do.
   */
  const path = usePathname();
  const onHome = path === '/' || path === '/teams' || path === '/events' || path === '/predictions' || path === '/records' || path === '/compare';

  useEffect(() => {
    // After mounting, never during render: localStorage is invisible to the
    // server, so deciding this while rendering gives the two sides different
    // markup and breaks hydration.
    if (window.innerWidth >= 1024 || onHome) return;

    try {
      if (window.localStorage.getItem(KEY) === 'seen') return;
    } catch {
      // Private browsing: show it, which is the safe way to be wrong.
    }
    setShow(true);
  }, [onHome]);

  function dismiss() {
    setShow(false);
    try {
      window.localStorage.setItem(KEY, 'seen');
    } catch {
      // Then it is said again next time, which is no great harm.
    }
  }

  if (!show) return null;

  return (
    /* One line and a cross. It used to be a paragraph with a button under it,
       which cost a fifth of a phone screen to say something most people read
       once -- and it now arrives just after the welcome dialog, so it has to
       be the quieter of the two. */
    <div className="mx-3 mt-2 flex items-start gap-2 rounded-lg border border-crimson/25 bg-crimson/5 px-2.5 py-2 lg:hidden">
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-dim">{text}</p>
      <button
        type="button"
        onClick={dismiss}
        aria-label={hide}
        className="shrink-0 rounded px-1.5 text-[14px] leading-none text-dim transition hover:text-crimsonText"
      >
        {'✕'}
      </button>
    </div>
  );
}
