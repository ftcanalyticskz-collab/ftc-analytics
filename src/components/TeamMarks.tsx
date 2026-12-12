/**
 * The mark beside a team that reached the World Championship.
 *
 * Qualified this season gets a star -- the live, current fact, worth
 * standing out. Was there last season gets the old globe, quieter: a
 * different claim ("has been") and a reader shouldn't confuse the two.
 */
export function WorldsMark({
  title,
  size = 12,
  tone = 'now',
}: {
  title: string;
  size?: number;
  /** `past` for a team that was there last season: the globe, not the star. */
  tone?: 'now' | 'past';
}) {
  if (tone === 'past') {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size + 1}
        height={size + 1}
        role="img"
        aria-label={title}
        className="inline-block shrink-0 align-middle text-dim"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <title>{title}</title>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18" />
        <path d="M12 3a13.5 13.5 0 0 1 0 18a13.5 13.5 0 0 1 0-18Z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      width={size + 1}
      height={size + 1}
      role="img"
      aria-label={title}
      className="inline-block shrink-0 align-middle text-crimsonText"
      fill="currentColor"
      stroke="none"
    >
      <title>{title}</title>
      <path d="M12 2.5l2.9 6.3 6.9.9-5 4.9 1.2 6.9L12 17.8l-6 3.2 1.2-6.9-5-4.9 6.9-.9L12 2.5Z" />
    </svg>
  );
}

/**
 * The flag beside a team that reached its own country's National
 * Championship -- the same idea as `WorldsMark`, but for the step before
 * Worlds that most countries outside the US have. A team can carry both: one
 * says it cleared its own country, the other that it cleared the world.
 */
export function NationalsMark({
  title,
  size = 12,
  tone = 'now',
}: {
  title: string;
  size?: number;
  tone?: 'now' | 'past';
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size + 1}
      height={size + 1}
      role="img"
      aria-label={title}
      className={`inline-block shrink-0 align-middle ${tone === 'past' ? 'text-dim' : 'text-crimsonText'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <title>{title}</title>
      <path d="M5 21V3" strokeLinecap="round" />
      <path d="M5 4h13l-3.2 4L18 12H5" strokeLinejoin="round" />
    </svg>
  );
}
