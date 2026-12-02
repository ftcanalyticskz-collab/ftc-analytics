'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { RegionGroup } from '@/lib/regions';
import { countryOfRegion } from '@/lib/regions';
import { CountryPicker } from './CountryPicker';
import { cx } from './ui';
import { NavIcon } from './shell/NavIcon';

/**
 * Country, then the region inside it.
 *
 * The provider keeps one flat list where Texas and Kazakhstan are siblings,
 * which means scrolling past fifty US states to reach Romania. These are two
 * steps: pick the country, and the second list holds only that country's
 * regions -- empty and disabled for a country that has none.
 *
 * Only one value reaches the API: `region`, the provider's own code. The
 * country is a grouping for the person choosing, not a second filter.
 */
export function RegionCascade({
  groups,
  region,
  countryLabel,
  regionLabel,
  allCountries,
  allRegions,
  counts,
  locale,
}: {
  groups: RegionGroup[];
  region: string;
  countryLabel: string;
  regionLabel: string;
  allCountries: string;
  allRegions: string;
  /** Teams per provider region code, so each option can say how big it is. */
  counts?: Record<string, number>;
  locale?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const active = countryOfRegion(groups, region);

  /** `Kazakhstan (54)` -- the size is the thing you are choosing between. */
  function withCount(name: string, code: string): string {
    const count = counts?.[code];
    return count ? `${name} (${count.toLocaleString(locale ?? 'en-US')})` : name;
  }

  // The picker keys its counts by country name; the provider keys by code.
  const byCountry: Record<string, number> = {};
  for (const group of groups) {
    const count = counts?.[group.code];
    if (count) byCountry[group.country] = count;
  }

  /**
   * Countries with nothing in them are left out.
   *
   * The provider's region list is the whole catalogue, not this season's: more
   * than twenty of its countries have no team competing, and offering them
   * means offering filters that can only ever return an empty page. The one
   * already chosen always stays, so a shared link never loses its own value,
   * and when no counts are available the full list is shown rather than an
   * arbitrary subset.
   */
  const listed = (
    counts
      ? groups.filter((group) => byCountry[group.country] || group.country === active?.country)
      : groups
  )
    /**
     * Самые большие страны сверху.
     *
     * Порядок приходил из справочника провайдера и был ни алфавитным, ни
     * осмысленным, так что первые строки списка были случайными. Выбирают
     * здесь между странами по тому, сколько в них команд, -- пусть этим
     * список и будет отсортирован. Без счётчиков остаётся имя.
     */
    .slice()
    .sort(
      (a, b) =>
        (byCountry[b.country] ?? 0) - (byCountry[a.country] ?? 0) || a.country.localeCompare(b.country),
    );

  const subdivisions = (active?.subdivisions ?? []).filter(
    // Likewise for a country's own regions: an empty state is not a choice.
    (entry) => !counts || counts[entry.code] || entry.code === region,
  );
  // A country with subdivisions is "whole country" only while no region is set.
  const regionValue = subdivisions.some((entry) => entry.code === region) ? region : '';

  function go(next: string) {
    const query = new URLSearchParams(params.toString());
    if (next && next !== 'All') query.set('region', next);
    else query.delete('region');
    query.delete('page');
    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  /*
   * Оба фильтра в одну строку, как в макете. Помещаются они за счёт
   * подписей: у страны подпись на телефоне скрыта, у региона оставлена --
   * без неё список «All regions» ничего не говорит.
   */
  return (
    <div className={cx('flex w-full flex-wrap items-center gap-x-3 gap-y-2 sm:w-auto', pending && 'opacity-60')}>
      {/* The same picker the events page uses: flags, a filter field and the
          size of each country beside its name. */}
      <CountryPicker
        icon="globe"
        countries={listed.map((group) => group.country)}
        value={active?.country ?? ''}
        label={countryLabel}
        allLabel={allCountries}
        counts={byCountry}
        locale={locale}
        onPick={(country) => {
          const group = listed.find((entry) => entry.country === country);
          go(group ? group.code : '');
        }}
        pending={pending}
      />

      <label className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial sm:gap-2">
        {/* На телефоне подписи нет вовсе: даже одно слово забирало треть
            строки, и «All regions» всё равно обрезалось. Список называет себя
            сам, а рядом стоящая страна подписана так же. */}
        <span className="hidden shrink-0 items-center gap-1.5 text-[11.5px] text-dim sm:inline-flex sm:text-[13px]">
          <NavIcon name="pin" />
          {regionLabel}
        </span>
        <select
          key={`${active?.country ?? 'all'}-${regionValue}`}
          defaultValue={regionValue}
          disabled={subdivisions.length === 0}
          onChange={(event) => go(event.target.value || active?.code || '')}
          className="h-10 w-full min-w-0 rounded-lg border border-hairline bg-panel px-2 text-[13px] text-ink outline-none transition focus:border-crimson/50 disabled:opacity-40 sm:w-[12rem] sm:px-2.5 sm:text-[14px]"
        >
          <option value="">{allRegions}</option>
          {subdivisions.map((entry) => (
            <option key={entry.code} value={entry.code}>
              {withCount(entry.name, entry.code)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
