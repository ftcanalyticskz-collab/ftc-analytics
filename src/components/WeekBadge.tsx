import { weekOf } from '@/lib/seasonWeeks';

/**
 * "W6" -- which week of the season an event belongs to.
 *
 * Deliberately quiet. FTSee draws this in bright green, which works on their
 * page; here green is spent on one thing only, that something is running right
 * now, and a green pill on every row of a finished season would drain the word
 * of meaning. A week number is a label, not a state, so it is drawn like the
 * other small labels on the page.
 *
 * Nothing is rendered for a season whose start date is not known, rather than a
 * number counted from a guess.
 */
export function WeekBadge({
  season,
  start,
  title,
}: {
  season: number;
  start: string | null | undefined;
  /** Spelled out on hover, since "W6" is only obvious once you know. */
  title?: string;
}) {
  const week = weekOf(season, start);
  if (week === null) return null;

  return (
    <span
      title={title ? `${title} ${week}` : undefined}
      className="nums shrink-0 rounded bg-panel2 px-1.5 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wider text-dim ring-1 ring-hairline"
    >
      W{week}
    </span>
  );
}
