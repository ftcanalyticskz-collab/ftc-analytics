import type { EventStrength } from '@/lib/eventStrength';
import { cx } from './ui';

/**
 * Сила состава турнира -- пятью звёздами.
 *
 * Рядом с весом турнира, но про другое: вес -- это ставка, звёзды -- кто
 * приехал. Турнир без сыгранных матчей звёзд не получает, и пустое место здесь
 * честнее нуля: ноль читался бы как «слабый состав», а состава пока просто нет.
 */
export function EventStars({
  strength,
  label,
  locale,
}: {
  strength: EventStrength | undefined;
  /** «Сила состава» -- шкалу надо назвать один раз, на наведении. */
  label: string;
  locale: string;
}) {
  if (!strength) return null;

  const title = `${label}: ${strength.stars}/5 — npOPR ${strength.average.toLocaleString(locale, {
    maximumFractionDigits: 1,
  })} · ${strength.teams}`;

  return (
    <span className="inline-flex shrink-0 items-center align-middle" title={title}>
      <span aria-hidden className="flex items-center gap-[1px] text-[11px] leading-none">
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} className={cx(index < strength.stars ? 'text-gold' : 'text-hairline')}>
            ★
          </span>
        ))}
      </span>
      <span className="sr-only">{title}</span>
    </span>
  );
}
