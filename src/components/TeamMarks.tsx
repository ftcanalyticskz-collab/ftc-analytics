/**
 * The globe beside a team that reached the World Championship.
 *
 * The only mark left on a row. A set of suns, moons and stars lived here for a
 * while and was taken out again: on a table of fifty teams most rows carried
 * one, and a mark most rows have is decoration. Where a team stands is now
 * said by the colour of its number instead, which costs no space at all.
 */
export function WorldsMark({
  title,
  size = 12,
  tone = 'now',
}: {
  title: string;
  size?: number;
  /** `past` for a team that was there last season: the same globe, quieter. */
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
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      {/* The meridians curve, so it reads as a sphere and not a target. */}
      <path d="M12 3a13.5 13.5 0 0 1 0 18a13.5 13.5 0 0 1 0-18Z" />
    </svg>
  );
}
