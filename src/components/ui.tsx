import type { ReactNode } from 'react';
import type { PowerTier, ProviderName, ThreatLevel } from '@/lib/types';

/** Shared presentation primitives for the dark esports chassis. */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Panel({
  id,
  title,
  action,
  children,
  className,
  bodyClassName,
  accent,
}: {
  /**
   * Имя, на которое панель отзывается в адресе, чтобы на неё можно было
   * сослаться с той же страницы. Отступ сверху -- под липкую шапку: без него
   * заголовок, к которому пришли, оказывается под ней.
   */
  id?: string;
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  accent?: 'cyan' | 'flare' | 'magma' | 'plasma' | 'crimson';
}) {
  const accentRing =
    accent === 'cyan'
      ? 'ring-1 ring-cyan/25'
      : accent === 'flare'
        ? 'ring-1 ring-flare/25'
        : accent === 'magma'
          ? 'ring-1 ring-magma/25'
          : accent === 'plasma'
            ? 'ring-1 ring-plasma/25'
            : accent === 'crimson'
              ? 'ring-1 ring-crimson/25'
              : '';

  return (
    <section id={id} className={cx('panel', id && 'scroll-mt-20', accentRing, className)}>
      {(title || action) && (
        <header className="panel-head">
          {title && <h2 className="panel-title">{title}</h2>}
          {action}
        </header>
      )}
      <div className={cx('p-3 sm:p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
  size = 'md',
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'good' | 'bad' | 'warn' | 'info';
  size?: 'sm' | 'md' | 'lg';
}) {
  const toneClass =
    tone === 'good'
      ? 'text-flare'
      : tone === 'bad'
        ? 'text-magma'
        : tone === 'warn'
          ? 'text-scarlet'
          : tone === 'info'
            ? 'text-cyan'
            : 'text-ink';

  return (
    <div className="min-w-0">
      <div className="label leading-tight">{label}</div>
      <div className={cx('nums font-semibold tracking-tight', toneClass, size === 'lg'
          ? 'text-[22px] sm:text-3xl'
          : size === 'sm'
            ? 'text-[15px] sm:text-lg'
            : 'text-[17px] sm:text-2xl')}>
        {value}
      </div>
      {sub && <div className="mt-0.5 truncate text-[13px] text-muted">{sub}</div>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  title,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'cyan' | 'flare' | 'magma' | 'scarlet' | 'plasma' | 'red' | 'blue' | 'gold';
  title?: string;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-hairline bg-panel2 text-muted',
    cyan: 'border-cyan/35 bg-cyan/10 text-cyan',
    flare: 'border-flare/35 bg-flare/10 text-flare',
    magma: 'border-magma/35 bg-magma/10 text-magma',
    scarlet: 'border-scarlet/35 bg-scarlet/10 text-scarlet',
    plasma: 'border-plasma/35 bg-plasma/10 text-plasma',
    red: 'border-allianceRed/40 bg-allianceRed/10 text-allianceRed',
    blue: 'border-allianceBlue/40 bg-allianceBlue/10 text-allianceBlue',
    gold: 'border-gold/40 bg-gold/10 text-gold',
  };

  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[12.5px] font-semibold uppercase tracking-[0.12em]',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Where a number came from. Shown wherever official and analytics data mix. */
export function SourceBadge({ source }: { source: ProviderName }) {
  /**
   * The provenance distinction is kept -- presenting analytics as official
   * results would be a correctness problem -- but the labels name the kind of
   * figure rather than the provider brand.
   */
  const map: Record<ProviderName, { label: string; tone: 'cyan' | 'plasma' | 'scarlet' | 'neutral'; title: string }> = {
    'ftc-events': { label: 'Official', tone: 'cyan', title: 'Official FIRST competition data' },
    'ftc-scout': { label: 'Analytics', tone: 'plasma', title: 'Advanced analytics' },
    derived: { label: 'Computed', tone: 'scarlet', title: 'Computed by this application' },
    upload: { label: 'Upload', tone: 'neutral', title: 'Parsed from an uploaded schedule' },
  };
  const entry = map[source];
  return (
    <Badge tone={entry.tone} title={entry.title}>
      {entry.label}
    </Badge>
  );
}

export function Meter({
  value,
  max = 100,
  tone = 'cyan',
  className,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'cyan' | 'flare' | 'magma' | 'scarlet' | 'plasma';
  className?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fills: Record<string, string> = {
    cyan: 'bg-cyan',
    flare: 'bg-flare',
    magma: 'bg-magma',
    scarlet: 'bg-scarlet',
    plasma: 'bg-plasma',
  };

  return (
    <div
      className={cx('h-1.5 w-full overflow-hidden rounded-full bg-hairline', className)}
      role="meter"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <div className={cx('h-full rounded-full transition-[width] duration-700', fills[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function TierBadge({ tier, score, provisional }: { tier: PowerTier; score: number; provisional?: boolean }) {
  const tone = tier === 'Elite' ? 'flare' : tier === 'Strong' ? 'cyan' : tier === 'Competitive' ? 'plasma' : tier === 'Average' ? 'scarlet' : 'neutral';
  if (provisional) {
    return (
      <Badge tone="neutral" title={`Provisional Power Score ${score.toFixed(1)} -- too little match data to rate this team yet`}>
        {tier} (provisional)
      </Badge>
    );
  }
  return (
    <Badge tone={tone} title={`Power Score ${score.toFixed(1)} of 100`}>
      {tier}
    </Badge>
  );
}

export function ThreatBadge({ threat }: { threat: ThreatLevel }) {
  const tone =
    threat === 'Critical' ? 'magma' : threat === 'High' ? 'scarlet' : threat === 'Moderate' ? 'plasma' : threat === 'Low' ? 'cyan' : 'neutral';
  return <Badge tone={tone}>{threat} threat</Badge>;
}

export function AllianceBadge({ alliance }: { alliance: 'red' | 'blue' }) {
  return <Badge tone={alliance === 'red' ? 'red' : 'blue'}>{alliance} alliance</Badge>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>;
}

/** Row of label/value pairs that stays readable when a value is missing. */
export function DefinitionGrid({ rows, columns = 2 }: { rows: { label: string; value: ReactNode }[]; columns?: 2 | 3 | 4 }) {
  const grid = columns === 4 ? 'sm:grid-cols-4' : columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return (
    <dl className={cx('grid grid-cols-2 gap-x-4 gap-y-3', grid)}>
      {rows.map((row) => (
        <div key={row.label} className="min-w-0">
          <dt className="label">{row.label}</dt>
          <dd className="nums truncate text-sm font-medium text-ink">{row.value ?? '--'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function fmt(value: number | null | undefined, digits = 1, suffix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  return `${value.toFixed(digits)}${suffix}`;
}

export function pct(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  return `${(value * 100).toFixed(digits)}%`;
}

/**
 * Доля сверху, которая не схлопывается в ноль.
 *
 * Место в мире делится на число команд и печаталось с одним знаком после
 * запятой. На шести тысячах команд это значит, что весь первый экран таблицы
 * -- и профиль чемпиона мира -- показывали «0.0%»: колонка из нулей, по
 * которой ни одну строку не отличить от соседней. Ниже процента знаков
 * берётся столько, чтобы осталась одна значащая цифра (0.02%, 0.2%), выше --
 * как раньше.
 */
export function topShare(rank: number | null | undefined, total: number | null | undefined): string {
  if (rank == null || total == null || !Number.isFinite(rank) || !Number.isFinite(total) || total <= 0) return '--';
  const share = (rank / total) * 100;
  if (share >= 10) return `${share.toFixed(0)}%`;
  if (share >= 1) return `${share.toFixed(1)}%`;
  return `${Number(share.toPrecision(1))}%`;
}

export function recordText(record: { wins: number; losses: number; ties: number }): string {
  return `${record.wins}-${record.losses}-${record.ties}`;
}

export function TrendArrow({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null || value === 0) return <span className="text-muted">=</span>;
  const good = invert ? value < 0 : value > 0;
  return (
    <span className={good ? 'text-flare' : 'text-magma'}>
      {value > 0 ? '▲' : '▼'} {Math.abs(value)}
    </span>
  );
}

/** Гласные латиницы и кириллицы -- их код пропускает. */
const VOWELS = /[aeiouAEIOUаеёиоуыэюяАЕЁИОУЫЭЮЯ]/;

/** Только буквы: цифры, значки и каомодзи в код не идут. */
const LETTERS = /[^A-Za-zЀ-ӿ]+/;

/**
 * Трёхбуквенный код команды.
 *
 * Правило одно на все названия, чтобы код команды не приходилось выдумывать
 * каждый раз заново:
 *
 *  - название из одного слова -- первые три буквы: QUANT -> QUA,
 *    xCeption -> XCE, Celestial -> CEL;
 *  - из двух и более -- первая буква первого слова, его **последняя
 *    согласная** и первая буква второго: Forever Knight -> FRK,
 *    White Ravens -> WTR, Nomadic Dragons -> NCD.
 *
 * Последняя согласная, а не вторая буква, -- потому что так код сохраняет
 * опознаваемый хвост слова: «Forever» узнаётся по R, а не по O.
 *
 * Совпадения кодов правило не исключает: у FIZMAT ROBOTICS и FIZMAT NOVA
 * первое слово одно и то же. Это цена короткого кода, и рядом с ним всегда
 * стоит либо номер, либо название целиком.
 *
 * Букв не нашлось вовсе -- остаётся номер: выдуманный код хуже честных цифр.
 */
export function teamTag(name: string | null, teamNumber: number): string {
  const words = (name ?? '').split(LETTERS).filter(Boolean);
  if (words.length === 0) return String(teamNumber);

  const [first, second] = words;

  if (second && first.length >= 2) {
    // Последняя согласная первого слова, не считая его первой буквы.
    const tail = [...first.slice(1)].filter((letter) => !VOWELS.test(letter)).pop();
    if (tail) return `${first[0]}${tail}${second[0]}`.toUpperCase();
  }

  return first.length >= 2 ? first.slice(0, 3).toUpperCase() : String(teamNumber);
}
