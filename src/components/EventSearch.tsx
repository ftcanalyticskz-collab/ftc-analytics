'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { cx } from './ui';

/**
 * Поиск по турнирам сезона.
 *
 * Запрос живёт в адресе, а не в состоянии: фильтры рядом работают так же, и
 * ссылка на «все турниры Казахстана со словом scrimmage» должна открываться
 * у того, кому её переслали.
 *
 * Ввод не отправляется на каждую букву -- 250 мс тишины. Иначе каждое нажатие
 * это переход и запрос к серверу, а список в полторы тысячи строк успевает
 * моргнуть пять раз, пока дописываешь слово.
 */
export function EventSearch({
  initial,
  placeholder,
  clearLabel,
}: {
  initial: string;
  placeholder: string;
  clearLabel: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(initial);

  // Адрес мог смениться не нами -- кнопкой «назад» или сбросом фильтров.
  useEffect(() => setValue(initial), [initial]);

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed === initial) return;

    const timer = setTimeout(() => {
      const query = new URLSearchParams(params.toString());
      if (trimmed) query.set('q', trimmed);
      else query.delete('q');
      // Страница старого списка к новому не относится.
      query.delete('page');
      startTransition(() => router.replace(`${pathname}?${query.toString()}`));
    }, 250);

    return () => clearTimeout(timer);
  }, [value, initial, params, pathname, router]);

  return (
    <div className={cx('relative', pending && 'opacity-70')}>
      <SearchWrap>
        <SearchIcon size="sm" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={searchFieldClass('sm')}
        />
      </SearchWrap>

      {value.length > 0 && (
        <button
          type="button"
          onClick={() => setValue('')}
          aria-label={clearLabel}
          title={clearLabel}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1 text-[14px] leading-none text-dim transition hover:text-crimsonText"
        >
          {'×'}
        </button>
      )}
    </div>
  );
}
