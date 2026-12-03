'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { Dict } from '@/lib/i18n';
import { CountryPicker } from './CountryPicker';
import { TypePicker } from './TypePicker';
import { parseTypes, serializeTypes } from '@/lib/eventTypes';
import { cx } from './ui';

/**
 * Country, state/region and event-type filters for the season's event list.
 *
 * The options are the values that actually occur this season rather than a
 * fixed catalog, so the list never offers a filter that would return nothing.
 * Changing any of them resets the page: the old page number means nothing
 * against a different list.
 */
export function EventFilters({
  countries,
  countryCounts,
  states,
  types,
  country,
  state,
  type,
  locale,
  t,
}: {
  countries: string[];
  countryCounts: Record<string, number>;
  states: string[];
  types: string[];
  country: string;
  state: string;
  type: string;
  locale: string;
  t: Dict;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: 'country' | 'state' | 'type', value: string) {
    const query = new URLSearchParams(params.toString());
    if (value) query.set(key, value);
    else query.delete(key);

    // A country change invalidates whichever state was chosen inside the old one.
    if (key === 'country') query.delete('state');
    query.delete('page');

    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  return (
    <div className={cx('grid grid-cols-3 items-end gap-x-1.5 gap-y-1.5 sm:flex sm:flex-wrap sm:gap-3', pending && 'opacity-60')}>
      <CountryPicker
        countries={countries}
        value={country}
        label={t.events.country}
        allLabel={t.events.allCountries}
        onPick={(value) => set('country', value)}
        pending={pending}
        counts={countryCounts}
        countUnit={t.common.eventsUnit}
        locale={locale}
      />
      <Field
        label={t.events.stateRegion}
        value={state}
        options={country ? states : []}
        all={country ? t.events.allStates : t.events.chooseCountry}
        onPick={(v) => set('state', v)}
      />
      <TypePicker
        types={types}
        value={parseTypes(type)}
        label={t.events.eventType}
        allLabel={t.events.allTypes}
        groupLabels={{
          nonOfficial: t.events.groupNonOfficial,
          official: t.events.groupOfficial,
          social: t.events.groupSocial,
          other: t.events.groupOther,
        }}
        onPick={(values) => set('type', serializeTypes(values))}
        pending={pending}
      />
    </div>
  );
}

function Field({
  label,
  value,
  options,
  all,
  onPick,
}: {
  label: string;
  value: string;
  options: string[];
  all: string;
  onPick: (value: string) => void;
}) {
  return (
    // Подпись слева от поля на широком экране -- как у страны рядом.
    // Сверху и капсом она стояла только здесь, и три фильтра одной строки
    // читались как три разные вещи.
    <label className="flex min-w-0 flex-col gap-1 sm:flex-1 sm:flex-row sm:items-center sm:gap-2 md:flex-initial">
      <span className="label truncate sm:hidden">{label}</span>
      <span className="hidden shrink-0 text-[13px] text-dim sm:block">{label}</span>
      <select
        key={value}
        defaultValue={value}
        onChange={(event) => onPick(event.target.value)}
        disabled={options.length === 0}
        className="h-9 w-full min-w-0 rounded-lg border border-hairline bg-panel2 px-1.5 text-[12.5px] text-ink outline-none transition focus:border-crimson/50 disabled:opacity-40 sm:h-10 sm:w-[11rem] sm:px-2.5 sm:text-[14px]"
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
