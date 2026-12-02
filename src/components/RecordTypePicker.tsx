'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { TypePicker } from './TypePicker';
import { parseTypes, serializeTypes } from '@/lib/eventTypes';
import type { Dict } from '@/lib/i18n';

/**
 * Фильтр рекордов по типу турнира.
 *
 * Без него рекорд сезона читался как официальный, каким бы турниром он ни был
 * поставлен: товарищеская игра стоит в той же таблице и теми же числами, а
 * ставка у неё другая. Сам список и группы -- те же, что на странице турниров;
 * здесь только адресная строка, потому что страница рекордов серверная.
 */
export function RecordTypePicker({ types, value, t }: { types: string[]; value: string; t: Dict }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function pick(values: string[]) {
    const query = new URLSearchParams(params.toString());
    const next = serializeTypes(values);
    if (next) query.set('type', next);
    else query.delete('type');
    // Страница старого списка на новом не значит ничего.
    query.delete('page');
    startTransition(() => router.push(`${pathname}?${query.toString()}`));
  }

  return (
    <TypePicker
      types={types}
      value={parseTypes(value)}
      label={t.events.eventType}
      allLabel={t.events.allTypes}
      groupLabels={{
        nonOfficial: t.events.groupNonOfficial,
        official: t.events.groupOfficial,
        social: t.events.groupSocial,
        other: t.events.groupOther,
      }}
      onPick={pick}
      pending={pending}
    />
  );
}
