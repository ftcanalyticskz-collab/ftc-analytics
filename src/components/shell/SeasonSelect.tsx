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
                    'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition',
                    active ? 'bg-ink/10' : 'hover:bg-panel2',
                  )}
                >
                  <SeasonLogo logo={entry.logo} game={entry.game} size="lg" />
                  {/**
                   * Тот же год, что и на кнопке.
                   *
                   * Кнопка называла сезон «2026-27», а список под ней -- «2026»:
                   * два имени одного и того же в десяти пикселях друг от друга,
                   * и выбранная строка не совпадала с тем, что выбрано.
                   */}
                  {/**
                   * Выбранное -- самое яркое в списке, а не самое тусклое.
                   *
                   * Сначала оно красилось «акцентом», но акцент на этом сайте
                   * с недавних пор монохромный (`--c-crimson` -- серо-синий),
                   * и выбранный год выходил серее всех соседей: ровно то, что
                   * и чинилось. В монохроме отличает яркость, подложка и
                   * галочка, а не цвет.
                   */}
                  <span className={cx('nums flex-1 text-[17px] font-semibold', active ? 'text-ink' : 'text-muted')}>
                    {entry.years}
                  </span>
                  <span aria-hidden className={cx('shrink-0 text-[13px]', active ? 'text-ink' : 'text-transparent')}>
                    {'\u2713'}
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
 * The artwork, in a tile of its own.
 *
 * The white around each logo was keyed out of the files themselves, so the
 * image needs no plate. The tile is for the row, not the logo: these are a
 * tall shield, a wide wordmark and a thin strip, and contained in a bare box
 * each one ends up a different size, so a column of them read as ragged
 * rather than as a list. A square with a hairline gives every row the same
 * anchor whatever shape sits inside it, and `object-contain` still keeps
 * every logo in its own proportions.
 */
function SeasonLogo({ logo, game, size = 'sm' }: { logo: string; game: string; size?: 'sm' | 'lg' }) {
  const big = size === 'lg';
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-hairline bg-panel2',
        big ? 'h-9 w-9 p-1' : 'h-7 w-7 p-0.5',
      )}
    >
      <img src={logo} alt="" title={game} width={36} height={36} className="max-h-full max-w-full object-contain" />
    </span>
  );
}
