import { eventDifficulty, eventShortCode, eventTypeLabel } from '@/lib/eventTypes';
import { cx } from './ui';

/**
 * What an event is worth, out of ten.
 *
 * Ten small marks rather than a number, because the point is comparison at a
 * glance down a list: a qualifier against a league meet is obvious as two
 * lengths, and takes reading as "5 of 10" versus "3 of 10".
 *
 * Nothing is drawn for a kickoff or a workshop. They are not competitions, and
 * giving them a one-out-of-ten would rank them against events they are not in
 * the same business as.
 */
export function EventWeight({
  type,
  label,
  compact = false,
}: {
  type: string | null | undefined;
  /** "Event weight" -- the scale needs naming once, on hover. */
  label: string;
  /** In a table row: the marks only, no number. */
  compact?: boolean;
}) {
  const weight = eventDifficulty(type);
  if (weight === null) return null;

  const code = eventShortCode(type);
  const title = `${label}: ${weight}/10 — ${eventTypeLabel(type ?? '')}`;

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 align-middle" title={title}>
      <span aria-hidden className="flex items-center gap-[1.5px]">
        {Array.from({ length: 10 }, (_, index) => (
          <span
            key={index}
            className={cx(
              'block h-2.5 w-[3px] rounded-[1px]',
              index < weight ? (weight >= 9 ? 'bg-gold' : 'bg-crimson') : 'bg-hairline',
            )}
          />
        ))}
      </span>
      {!compact && (
        <span className="nums text-[12.5px] font-bold text-dim">
          {weight}/10{code ? ` · ${code}` : ''}
        </span>
      )}
      <span className="sr-only">{title}</span>
    </span>
  );
}
