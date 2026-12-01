'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * A diagram you can open full size.
 *
 * The field drawings carry dimensions in small type, and inside a card they are
 * unreadable -- which makes them decoration rather than reference. Clicking one
 * puts it on the whole screen.
 *
 * The overlay is a portal to `document.body`. Every panel here has a
 * `backdrop-filter`, and that makes a containing block for `position: fixed`,
 * so an overlay rendered in place is clipped to the card it came from.
 */
export function Lightbox({
  src,
  alt,
  caption,
  className,
  closeLabel,
}: {
  src: string;
  alt: string;
  caption?: string;
  className?: string;
  closeLabel: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${alt} — ${closeLabel}`}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline bg-carbon"
      >
        <img src={src} alt={alt} className={className ?? 'block w-full'} />
        <span
          aria-hidden
          className="pointer-events-none absolute right-2 top-2 rounded bg-void/70 px-1.5 py-0.5 text-[12.5px] font-bold text-white opacity-0 transition group-hover:opacity-100"
        >
          {'⤢'}
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[95] flex cursor-zoom-out flex-col items-center justify-center gap-2 bg-void/92 p-4"
          >
            <img src={src} alt={alt} className="max-h-[88vh] max-w-full rounded-lg object-contain" />
            {caption && <p className="text-[13.5px] text-muted">{caption}</p>}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-hairline px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {closeLabel}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
