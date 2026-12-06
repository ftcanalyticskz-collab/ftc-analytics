'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './ui';

export type EventStatus = 'live' | 'upcoming' | 'completed';

/**
 * Event status, colour-coded consistently everywhere it appears.
 *
 * Live carries a pulsing dot because "is this happening right now?" is the one
 * question a status badge exists to answer, and motion reads faster than a
 * colour alone -- particularly on a phone screen in a bright gym.
 *
 * A live badge is also the way in to the broadcast, where there is one. The
 * next thing anyone wants after seeing that an event is running is to watch
 * it, and the badge is already the thing their eye is on.
 *
 * It only becomes a control when `streamLabels` is passed, and that is on
 * purpose: in some lists the whole row is a link, and a link or a button
 * inside a link is invalid markup that the browser silently rewrites, which
 * breaks hydration on the page that renders it. So the caller, which knows
 * whether it is inside a link, decides.
 */
export function StatusBadge({
  status,
  labels,
  className,
  stream,
  streamLabels,
}: {
  status: EventStatus;
  labels: { live: string; upcoming: string; completed: string };
  className?: string;
  /** The broadcast, when the organisers published one. */
  stream?: string | null;
  /** Pass these only where the badge is NOT inside a link. */
  streamLabels?: { watch: string; missing: string; missingBody: string; close: string };
}) {
  const [told, setTold] = useState(false);

  // Escape closes the note, and the page behind it must not scroll under it.
  useEffect(() => {
    if (!told) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setTold(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [told]);

  const styles: Record<EventStatus, string> = {
    live: 'bg-live/10 text-live border-live/20',
    upcoming: 'bg-sky/10 text-sky border-sky/20',
    // No border or fill: live/upcoming sit next to real buttons that share
    // their border-hairline look, and a status that can never be clicked
    // read as one more button to try. Plain dim text still reads as a tag.
    completed: 'border-transparent text-dim',
  };

  const shell = cx(
    'inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0 text-[11px] font-semibold uppercase tracking-[0.08em] sm:gap-1.5 sm:px-2 sm:py-0.5 sm:text-[12.5px] sm:tracking-[0.12em]',
    styles[status],
    className,
  );

  const inside = (
    <>
      {status === 'live' && <span className="live-dot" aria-hidden />}
      {labels[status]}
    </>
  );

  // Not live, or the caller did not ask for a control: the plain badge.
  if (status !== 'live' || !streamLabels) {
    return <span className={shell}>{inside}</span>;
  }

  if (stream) {
    return (
      <a
        href={stream}
        target="_blank"
        rel="noreferrer noopener"
        title={streamLabels.watch}
        className={cx(shell, 'transition hover:border-live/60 hover:bg-live/20')}
      >
        {inside}
        <span aria-hidden className="opacity-70">
          {'▶'}
        </span>
      </a>
    );
  }

  /**
   * Running, but nothing to watch.
   *
   * Most events are never streamed -- 57 of this season's 1,578 published a
   * link -- so this is the common case, and a badge that looks clickable and
   * then does nothing is worse than one that does not. It says so instead.
   */
  return (
    <>
      <button
        type="button"
        onClick={() => setTold(true)}
        className={cx(shell, 'transition hover:border-live/60 hover:bg-live/20')}
      >
        {inside}
      </button>

      {told &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={streamLabels.missing}
            onClick={() => setTold(false)}
            // A portal to the body: every panel here has a backdrop-filter,
            // and that makes a containing block for position: fixed, so a
            // note rendered in place is clipped to the card it came from.
            className="fixed inset-0 z-[95] flex items-center justify-center bg-void/70 p-4"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-xs rounded-xl border border-hairline bg-carbon p-4 shadow-2xl"
            >
              <p className="text-[14px] font-bold text-ink">{streamLabels.missing}</p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{streamLabels.missingBody}</p>
              <button
                type="button"
                onClick={() => setTold(false)}
                className="mt-3 w-full rounded-lg border border-hairline py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
              >
                {streamLabels.close}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
