'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { cx } from './ui';

/**
 * Which record leads the page.
 *
 * The no-penalty match score is the headline by default -- that is the figure
 * FTC keeps records on -- and this picks any of the others to take its place.
 *
 * Выпадающим списком, а не полосой пилюль: пилюли стояли отдельной панелью над
 * рекордом и забирали строку высоты, ради которой приходилось листать. Списком
 * он встаёт рядом со страной и регионом -- три фильтра страницы в одной
 * строке, как и ожидается.
 */
export function RecordPicker({
  options,
  value,
  label,
}: {
  options: { key: string; label: string }[];
  value: string;
  label: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function pick(next: string) {
    const query = new URLSearchParams(params.toString());
    if (next) query.set('record', next);
    else query.delete('record');
    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  return (
    <label
      className={cx(
        'flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial sm:gap-2',
        pending && 'opacity-60',
      )}
    >
      <span className="shrink-0 text-[11.5px] text-dim sm:text-[13px]">{label}</span>
      <select
        value={value}
        onChange={(event) => pick(event.target.value)}
        className="h-10 w-full min-w-0 rounded-lg border border-hairline bg-panel px-2 text-[13px] text-ink outline-none transition focus:border-crimson/50 sm:w-[14rem] sm:px-2.5 sm:text-[14px]"
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
