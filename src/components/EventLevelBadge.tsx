import type { EventStrength } from '@/lib/eventStrength';

/**
 * Десять уровней, один в один по цвету с референсом пользователя (Faceit):
 * золото -> ледяной белый -> оранжевый -> красный, темнеющий к розовому на
 * десятом. Не выводится формулой -- в исходнике это десять конкретных
 * цветов, а не плавный градиент.
 */
const LEVEL_STYLE: { bg: string; text: string }[] = [
  { bg: '#F4C724', text: '#1a1206' }, // 1
  { bg: '#EAF6FB', text: '#1a1206' }, // 2
  { bg: '#F2893A', text: '#1a1206' }, // 3
  { bg: '#E8453C', text: '#ffffff' }, // 4
  { bg: '#E53A42', text: '#ffffff' }, // 5
  { bg: '#E13348', text: '#ffffff' }, // 6
  { bg: '#DD2C52', text: '#ffffff' }, // 7
  { bg: '#D9255D', text: '#ffffff' }, // 8
  { bg: '#E21F68', text: '#ffffff' }, // 9
  { bg: '#FF1F6E', text: '#ffffff' }, // 10
];

/** Тёмный кружок-часы поверх пилюли, как на референсе. */
function ClockIcon({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden className="shrink-0">
      <circle cx={8} cy={8} r={7} fill="rgba(0,0,0,0.55)" />
      <path
        d="M8 4.3v3.9l2.4 1.4"
        stroke={tone}
        strokeWidth={1.3}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Сила состава турнира -- уровнем 1-10, пилюлей как у Faceit. Рядом с весом
 * турнира, но про другое: вес -- это ставка, уровень -- кто приехал. Турнир
 * без сыгранных матчей уровня не получает, и пустое место здесь честнее
 * нуля: ноль читался бы как «слабый состав», а состава пока просто нет.
 */
export function EventLevelBadge({
  strength,
  label,
  locale,
  provisionalLabel,
}: {
  strength: EventStrength | undefined;
  /** «Сила состава» -- шкалу надо назвать один раз, на наведении. */
  label: string;
  locale: string;
  /** «provisional» -- переведённое слово, добавляется в скобках к тултипу. */
  provisionalLabel?: string;
}) {
  if (!strength) return null;

  const style = LEVEL_STYLE[Math.min(Math.max(strength.level, 1), 10) - 1];
  const title = `${label}: ${strength.level}/10 — ${strength.average.toLocaleString(locale, {
    maximumFractionDigits: 1,
  })} · ${strength.teams}${strength.provisional && provisionalLabel ? ` (${provisionalLabel})` : ''}`;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1.5 align-middle text-[12px] font-extrabold leading-none"
      style={{ backgroundColor: style.bg, color: style.text }}
      title={title}
    >
      #{strength.level}
      <ClockIcon tone={style.bg} />
      {/* Одна точка, не слово: смысл -- "эти цифры одолжены" -- весь и так
          живёт в тултипе. */}
      {strength.provisional && <span aria-hidden className="h-1 w-1 rounded-full bg-black/40" />}
      <span className="sr-only">{title}</span>
    </span>
  );
}
