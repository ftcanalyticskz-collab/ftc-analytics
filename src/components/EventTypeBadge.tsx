import { eventDifficulty, eventShortCode, eventTypeLabel } from '@/lib/eventTypes';

/**
 * The event type, as a badge instead of a sentence.
 *
 * A column of "Qualifying Tournament" / "Non-advancing event" / "League
 * Meet" reads as prose, not a thing you scan down -- every row is the widest
 * one. The short code FIRST itself prints on a schedule (QT, LM, SQ) is
 * already built for a glance, so the badge shows that, full name on hover.
 *
 * Its own stake in the season colors it: a Qualifier a shade brighter than a
 * League Meet, a Championship brighter still. One mark instead of a label
 * plus a separate ten-tick weight bar next to it.
 */
export function EventTypeBadge({ type }: { type: string | null | undefined }) {
  const label = type ? eventTypeLabel(type) : null;
  if (!label) return <span className="text-dim">{'--'}</span>;

  const code = eventShortCode(type);
  const weight = eventDifficulty(type);

  // No stake in the season -- a kickoff, a demo -- gets the plain name, not
  // a badge implying it ranks against tournaments it isn't one of.
  if (!code || weight === null) {
    // Одной строкой: «Non-advancing event» в узкой колонке переносился на
    // три строки и растягивал строку турнира втрое против соседних.
    return (
      <span title={label} className="block max-w-[7rem] truncate text-muted">
        {label}
      </span>
    );
  }

  const gold = weight >= 9;
  const alpha = Math.max(0.16, weight / 10);
  const variable = gold ? '--c-gold' : '--c-crimson-text';
  // Высокий alpha делает фон почти сплошным: тот же цвет для текста на
  // таком фоне становится нечитаемым (золото на золоте). Тёмный текст
  // держит контраст, когда фон сам уже достаточно яркий, чтобы его нести.
  const solid = alpha >= 0.6;

  return (
    <span
      title={label}
      className="nums inline-flex w-fit shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11.5px] font-bold tracking-wide"
      style={{
        background: `rgb(var(${variable}) / ${alpha})`,
        color: solid ? 'rgb(20 16 4)' : `rgb(var(${variable}))`,
      }}
    >
      {code}
    </span>
  );
}
