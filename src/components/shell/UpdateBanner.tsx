'use client';

import { useEffect, useState } from 'react';

/**
 * A heads-up during a big backend rewrite: numbers on the site can be stale
 * or briefly wrong while it's underway. Dismissible, remembered per browser
 * like `WelcomeTour`'s own seen-flag -- closing it once is enough.
 */
const KEY = 'ftc_update_banner_dismissed_v1';

export function UpdateBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY) === 'yes') return;
    } catch {
      // Private browsing, or storage switched off. Showing it is the safe
      // way to be wrong.
    }
    setOpen(true);
  }, []);

  function dismiss() {
    try {
      window.localStorage.setItem(KEY, 'yes');
    } catch {
      // Then it is shown again next time, which is no great harm.
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div className="flex items-center gap-3 border-b border-hairline bg-crimsonDeep/90 px-4 py-2 text-[13px] text-white sm:px-5">
      <span className="min-w-0 flex-1">
        Heads up: a major update is underway. Some numbers on this site may be temporarily inaccurate or out of date.
      </span>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded-md px-2 py-1 text-[12px] font-bold uppercase tracking-[0.08em] text-white/90 transition hover:bg-white/15"
      >
        Got it
      </button>
    </div>
  );
}
