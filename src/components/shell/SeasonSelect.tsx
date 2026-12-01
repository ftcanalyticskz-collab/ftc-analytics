'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { SEASONS, seasonInfo } from '@/lib/seasons';
import { seasonFromPath } from '@/lib/locale';
import { cx } from '../ui';

/**
 * Season switcher.
 *
 * A listbox rather than a native `<select>`, because the season is recognised
 * by its artwork long before its name -- and an `<option>` cannot hold an
 * image. Keeps the current route: switching season on an event page returns to
 * the events list, because an event code belongs to exactly one season.
 *
 * Two shapes, one control. `bar` is the boxed button in the top bar; `inline`
 * reads as part of a sentence and is used in the home page's season line,
 * where the season was printed as plain text and looked like something you
 * could change until you tried.
 */
export function SeasonSelect({
  season,
  label,
  variant = 'bar',
}: {
  season: number;
  label: string;
  variant?: 'bar' | 'inline';
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  /**
   * Адрес главнее пропса.
   *
   * Пропс приходит из макета, а макет не перерисовывается при переходе внутри
   * него -- и после смены сезона кнопка продолжала называть прежний год над
   * страницей, показывающей новый. В пути сезон стоит вторым сегментом и на
   * клиенте доступен сразу.
   */
  const shown = seasonFromPath(pathname ?? '/') || season;
  const current = seasonInfo(shown);

  // Clicking away or pressing Escape closes it, which a native select gives
  // for free and a custom one has to earn.
  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function change(next: number) {
    setOpen(false);
    if (next === shown) return;

    /**
     * Сезон -- второй сегмент пути, и смена сезона это просто другой адрес.
     * Куки здесь нет: она и была тем, из-за чего страницы не кэшировались.
     *
     * Код турнира принадлежит ровно одному сезону, поэтому со страницы
     * турнира смена года возвращает к списку: открывать KZASN1 в 2025-м
     * бессмысленно, такого турнира там нет.
     */
    const parts = (pathname ?? '/').split('/').filter(Boolean);
    const [lang, , ...rest] = parts;
    const tail = rest[0] === 'events' && rest.length > 1 ? ['events'] : rest;

    startTransition(() => router.push(`/${[lang, next, ...tail].join('/')}`));
  }

  const inline = variant === 'inline';

  return (
    <div ref={box} className={cx('relative min-w-0', inline ? 'inline-flex' : 'flex-1 sm:flex-initial')}>
      <button
        type="button"
        onClick={() => {
          // The search panel sits in the same bar and would be left open
          // underneath this list; blurring the field closes it.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          setOpen((value) => !value);
        }}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cx(
          'flex min-w-0 items-center gap-2 transition',
          inline
            ? 'rounded-lg border border-transparent px-1.5 py-0.5 text-[15px] font-semibold text-crimsonText hover:border-crimson/40 hover:bg-crimson/5'
            : 'h-8 w-full rounded-lg border border-hairline bg-panel2 px-1.5 text-[13px] font-semibold text-ink hover:border-crimson/40 sm:h-9 sm:px-2 sm:text-[13.5px] sm:w-[11rem]',
          pending && 'opacity-60',
        )}
      >
        <SeasonLogo logo={current.logo} game={current.game} />
        <span className={cx('min-w-0 truncate text-left', inline ? 'nums' : 'flex-1')}>
          {inline ? `${current.game} ${current.years}` : current.years}
        </span>
        <span aria-hidden className={cx('text-[11.5px]', inline ? 'text-crimsonText/70' : 'text-dim')}>
          ▼
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={label}
          /* Above the search panel, which spans the width of the bar and would
             otherwise cover the left edge of this list. */
          className="scroll-thin absolute right-0 top-11 z-[65] max-h-[22rem] w-[15rem] overflow-auto rounded-xl border border-hairline bg-carbon p-1 shadow-2xl"
        >
          {SEASONS.map((entry) => {
            const active = entry.season === shown;

            return (
              <li key={entry.season}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  title={`${entry.game} ${entry.years}`}
                  onClick={() => change(entry.season)}
                  className={cx(
                    // The artwork names the game; the year is what people scan
                    // for, so it gets the size and nothing competes with it.
                    'flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition',
                    active ? 'bg-ink/10' : 'hover:bg-panel2',
                  )}
                >
                  <SeasonLogo logo={entry.logo} game={entry.game} />
                  <span className={cx('nums text-[17px] font-semibold', active ? 'text-dim' : 'text-ink')}>
                    {entry.season}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * The artwork, on nothing.
 *
 * The white around each logo was keyed out of the files themselves, so no tile
 * is needed behind them. Still a fixed box with the image contained inside:
 * the logos are different shapes -- a tall shield, a wide wordmark -- and
 * stretching them to a common size would distort every one of them.
 */
function SeasonLogo({ logo, game }: { logo: string; game: string }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center">
      <img src={logo} alt="" title={game} width={32} height={32} className="max-h-full max-w-full object-contain" />
    </span>
  );
}
