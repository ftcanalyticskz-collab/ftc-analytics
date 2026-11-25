'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { CountryPicker } from '@/components/CountryPicker';
import type { Dict } from '@/lib/i18n';

/**
 * Фильтр ленты по стране.
 *
 * Отдельный компонент, а не повторное использование `EventFilters`: там три
 * поля и сброс страницы, здесь одно поле и ничего больше. Сам список стран --
 * это те страны, что встречаются в сегодняшней ленте, а не полный справочник:
 * выбор, который заведомо даёт пустой экран, предлагать не стоит.
 *
 * Выбор живёт в адресе, а не в состоянии компонента: ссылку на «что нового в
 * Казахстане» можно послать, и кнопка «назад» через неё работает.
 */
export function FeedCountryFilter({
  countries,
  value,
  counts,
  locale,
  t,
}: {
  countries: string[];
  value: string;
  counts: Record<string, number>;
  locale: string;
  t: Dict;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function pick(country: string) {
    const query = new URLSearchParams(params.toString());
    if (country) query.set('country', country);
    else query.delete('country');

    const search = query.toString();
    startTransition(() => router.push(search ? `${pathname}?${search}` : pathname, { scroll: false }));
  }

  return (
    <CountryPicker
      countries={countries}
      value={value}
      label={t.today.country}
      allLabel={t.today.allCountries}
      onPick={pick}
      pending={pending}
      counts={counts}
      locale={locale}
    />
  );
}
