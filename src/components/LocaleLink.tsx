'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';
import { langFromPath, localeHref, seasonFromPath } from '@/lib/locale';

/**
 * Ссылка внутри сайта, которая сама несёт язык.
 *
 * Язык -- первый сегмент адреса, и каждая внутренняя ссылка обязана его
 * повторять: иначе переход уводит на `/teams`, middleware отправляет его
 * обратно на `/ru/teams`, и каждый клик стоит лишний круг к серверу.
 *
 * Язык берётся из текущего пути, а не из пропса. Это позволило заменить
 * `Link` на `LocaleLink` во всех шестидесяти местах одной правкой импорта --
 * вместо того, чтобы протащить `lang` через два десятка компонентов, половина
 * которых о языке ничего не знает и знать не должна.
 *
 * `usePathname` работает и при серверной отрисовке клиентского компонента,
 * поэтому в готовой разметке адрес уже правильный -- до всякой гидрации, и
 * поисковик видит именно его.
 */
export function LocaleLink({ href, ...rest }: ComponentProps<typeof Link>) {
  const pathname = usePathname() ?? '/';
  const target =
    typeof href === 'string'
      ? localeHref(langFromPath(pathname), seasonFromPath(pathname), href)
      : href;

  return <Link href={target} {...rest} />;
}
