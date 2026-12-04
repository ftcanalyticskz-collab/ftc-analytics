'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './ui';

/**
 * A window over the page.
 *
 * Things that used to open inline -- the 3D field, a video, the manual -- grew
 * the column they sat in by half a screen, which pushed everything beside them
 * out of line and left a hole down the other side of the page. A window costs
 * the layout nothing and closes again.
 *
 * It is a portal to `document.body`. Every panel here has a `backdrop-filter`,
 * and that makes a containing block for `position: fixed`, so an overlay
 * rendered where it was declared is clipped to the card it came from.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  action,
  children,
  size = 'lg',
  bodyClassName,
  closeLabel = 'Close',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Usually the "open at the source" link, so nothing is trapped in here. */
  action?: ReactNode;
  children: ReactNode;
  /** `xl` -- a near-fullscreen read, like a tournament recap: wider and taller than `full`, and edge-to-edge on a phone instead of leaving margins around a shrunken card. */
  size?: 'md' | 'lg' | 'full' | 'xl';
  bodyClassName?: string;
  closeLabel?: string;
}) {
  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-[96] flex items-center justify-center bg-void/85 p-2 sm:p-5"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={cx(
          'flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-hairline bg-carbon shadow-2xl',
          size === 'md' && 'max-w-2xl',
          size === 'lg' && 'max-w-5xl',
          size === 'full' && 'max-w-7xl',
          size === 'xl' && 'h-full sm:h-[90vh] sm:w-[92vw] sm:max-w-[1500px]',
        )}
        style={{
          height: size === 'md' || size === 'xl' ? undefined : 'min(92vh, 60rem)',
        }}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-hairline px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-extrabold uppercase tracking-[0.08em] text-ink">{title}</p>
            {subtitle && <p className="truncate text-[13px] text-dim">{subtitle}</p>}
          </div>

          {action}

          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="shrink-0 rounded-lg border border-hairline px-2.5 py-1 text-[14px] font-bold text-muted transition hover:border-magma/50 hover:text-magma"
          >
            {'✕'}
          </button>
        </div>

        <div className={cx('min-h-0 flex-1 overflow-auto', bodyClassName ?? 'p-4')}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
