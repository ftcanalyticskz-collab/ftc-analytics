import type { ReactNode } from 'react';
import { cx } from './ui';

/**
 * Placeholder for data a provider does not publish.
 *
 * A bare line of grey text reads as a rendering failure. A dashed outline reads
 * as a slot waiting to be filled, which is the honest signal here: the data is
 * absent, not broken. The optional action turns the slot into something the
 * reader can actually act on.
 */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  className,
  compact,
}: {
  icon?: string;
  title: string;
  /** Why it is empty, in plain words. Rendered italic and muted. */
  hint?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-panel2/20 text-center',
        compact ? 'gap-1.5 px-4 py-5' : 'gap-2 px-5 py-8',
        className,
      )}
    >
      {icon && (
        <span className={cx('opacity-40', compact ? 'text-xl' : 'text-3xl')} aria-hidden>
          {icon}
        </span>
      )}
      <p className={cx('font-medium text-muted', compact ? 'text-[13.5px]' : 'text-[14px]')}>{title}</p>
      {hint && <p className="max-w-sm text-[13px] italic leading-relaxed text-dim">{hint}</p>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}

/** A quiet, dashed button that matches the placeholder it sits inside. */
export function EmptyAction({
  children,
  onClick,
  href,
  tone = 'crimson',
}: {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  tone?: 'crimson' | 'blush';
}) {
  const classes = cx(
    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold uppercase tracking-[0.1em] transition',
    tone === 'crimson'
      ? 'border-crimson/40 bg-crimson/10 text-crimsonText hover:bg-crimson/20'
      : 'border-blush/40 bg-blush/10 text-blush hover:bg-blush/20',
  );

  if (href) {
    return (
      <a href={href} className={classes}>
        {children}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={classes}>
      {children}
    </button>
  );
}
