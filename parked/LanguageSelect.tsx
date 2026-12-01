'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { LANGS, isLang, type Lang } from '@/lib/i18n';
import { cx } from '../ui';
import { Flag } from '../Flag';

const FLAG: Record<Lang, string> = { en: '\u{1F1FA}\u{1F1F8}', ru: '\u{1F1F7}\u{1F1FA}' };
/** The same flags as PNGs: emoji flags render as bare letters on Windows. */
const FLAG_CODE: Record<Lang, string> = { en: 'us', ru: 'ru' };
const NAME: Record<Lang, string> = { en: 'English', ru: '\u0420\u0443\u0441\u0441\u043a\u0438\u0439' };

/**
 * Language switcher. The choice is written to a cookie by an API route, because
 * every page that renders text is a server component and so the language has to
 * be known before the markup is built.
 */
export function LanguageSelect({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function choose(next: string) {
    if (!isLang(next)) return;

    /**
     * Язык -- первый сегмент адреса. Меняем его и остаёмся на той же
     * странице: переключение с /ru/teams должно приводить на /en/teams, а не
     * на главную.
     */
    const rest = pathname.split('/').slice(2).join('/');
    const query = params.toString();
    const target = `/${next}${rest ? `/${rest}` : ''}${query ? `?${query}` : ''}`;

    // Куку пишем для middleware: по ней он уводит ссылки без языка.
    document.cookie = `ftc_lang=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.push(target));
  }

  const other = LANGS.find((option) => option !== lang) ?? lang;

  return (
    <>
      <button
        type="button"
        onClick={() => choose(other)}
        aria-label={label}
        title={NAME[other as Lang]}
        className={cx(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-panel2 text-[14px] transition sm:hidden',
          'hover:border-crimson/50',
          pending && 'opacity-60',
        )}
      >
        <Flag code={FLAG_CODE[lang]} title={NAME[lang]} />
      </button>

      <select
      key={lang}
      defaultValue={lang}
      onChange={(event) => choose(event.target.value)}
      aria-label={label}
      className={cx(
        'hidden h-9 min-w-0 shrink rounded-lg border border-hairline bg-panel2 px-2 text-[13.5px] font-semibold text-ink outline-none transition sm:block',
        'focus:border-crimson/50',
        pending && 'opacity-60',
      )}
    >
      {LANGS.map((option) => (
        <option key={option} value={option}>
          {FLAG[option]} {NAME[option]}
        </option>
      ))}
      </select>
    </>
  );
}
