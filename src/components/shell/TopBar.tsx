'use client';

import { usePathname, useRouter } from 'next/navigation';
import type { Dict, Lang } from '@/lib/i18n';
import { LiveSearch } from './LiveSearch';
import { SeasonSelect } from './SeasonSelect';
import { ThemeToggle } from './ThemeToggle';
import { TopNavIcons } from './TopNavIcons';
import Link from 'next/link';
import { cx } from '../ui';
import { localeHref } from '@/lib/locale';
import { Mark } from './Mark';

/**
 * Sticky top bar: history, search, season and language.
 *
 * The back/forward buttons are deliberate. The platform is a graph -- team to
 * event to match to another team -- and people follow it several levels deep;
 * reaching for the browser chrome on a phone in a competition venue is exactly
 * where navigation breaks down.
 *
 * The home page is the exception. There, search is the page rather than a
 * utility in its corner, so this bar hands it the width: the field is drawn
 * large, and the two controls that would crowd it step aside -- history,
 * because there is nowhere back to on a landing page, and the season, which
 * the page carries in its own figures line below.
 */
export function TopBar({ t, lang, season }: { t: Dict; lang: Lang; season: number }) {
  const router = useRouter();
  const here = usePathname();
  const onHome = here === `/${lang}` || here === '/';

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-void/90 backdrop-blur">
      {/* On a phone these five controls do not fit on one line -- they used to
          push the page 7px wider than the screen, which made every page scroll
          sideways. Search drops to its own row instead. */}
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 sm:flex-nowrap sm:gap-2 sm:px-4 sm:py-2.5">
        {/* Row one on a phone. `sm:contents` dissolves the box on a laptop, so
            its children become items of the bar itself, exactly as before. */}
        <div className="flex w-full min-w-0 items-center gap-1.5 sm:contents">
          {/* The menu, where a phone expects it. It used to be a round button
              floating over the page, which covered whatever was under it. */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('ftc:menu'))}
            aria-label={t.nav.openMenu}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline text-[15px] leading-none text-muted transition hover:border-crimson/50 hover:text-crimsonText sm:h-9 sm:w-9 lg:hidden"
          >
            <span aria-hidden>{'☰'}</span>
          </button>

          {/* Назад и вперёд -- и на телефоне тоже.
              Они были спрятаны: мол, у телефона есть свой жест назад. Но
              здесь ходят по графу -- команда, турнир, матч, снова команда, --
              и возвращаются на три шага, а системный жест в полноэкранном
              браузере на турнире то перелистывает вкладку, то не срабатывает
              вовсе. Места в строке хватает: до них в ней было занято 261
              пункт из 355, а название и так умеет сжиматься. */}
          {/* `sm:order-1` -- чтобы на широком экране порядок остался прежним:
              там строка не переносится, и без этого стрелки встали бы перед
              названием сайта, а не после него. */}
          <div className={cx('shrink-0 items-center gap-1 sm:order-1', onHome ? 'hidden' : 'flex')}>
            <HistoryButton label={t.nav.back} onClick={() => router.back()}>
              {'←'}
            </HistoryButton>
            <HistoryButton label={t.nav.forward} onClick={() => router.forward()}>
              {'→'}
            </HistoryButton>
          </div>

          {/* Название сайта -- пока колонка слева спрятана. На широком экране
              её голова несёт его сама, и здесь оно было бы вторым подряд --
              но когда колонку сворачивают в ничто (см. Sidebar.tsx), она
              перестаёт его нести, и слева остаётся пустота. `topnav-brand`
              решает это тем же атрибутом, что и иконки разделов рядом: видно
              только пока колонки нет. */}
          <Link
            href={localeHref(lang, season, '/')}
            className="topnav-brand flex min-w-0 shrink items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-[0.02em] text-ink transition hover:text-crimsonText sm:gap-2 sm:text-[14px] sm:tracking-[0.06em]"
          >
            <span className="text-crimsonText">
              <Mark size={27} />
            </span>
            <span className="min-w-0 truncate">
              FTC <span className="text-crimsonText">Analytics</span>
            </span>
          </Link>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:order-3 sm:ml-0">
            {/* On the home page the season is chosen from the figures line;
                on a phone it rides with the search, below. */}
            {/* На телефоне сезон обычно едет со строкой поиска. Там, где у
                страницы поиск свой и той строки нет, он остаётся здесь: иначе
                висел один в пустой строке и название сезона обрезалось. */}
            {/* На телефоне сезон всегда едет строкой ниже -- здесь, в первой
                строке, для него не хватает места рядом с лупой: на
                `ownSearch`-страницах (`/events`) он раньше оставался тут и
                обрезал «FTC Analytics» до «FT…». */}
            {!onHome && (
              <div className="hidden sm:block">
                <SeasonSelect season={season} label={t.nav.season} />
              </div>
            )}

            <TopNavIcons t={t} lang={lang} season={season} />

            <ThemeToggle labels={{ toLight: t.nav.lightMode, toDark: t.nav.darkMode }} />
          </div>
        </div>

        {/* Row two on a phone: the search, full width, which is the thing a
            thumb actually aims at. */}
        <div className="flex w-full min-w-0 items-center gap-1.5 sm:order-2 sm:w-auto sm:flex-1 sm:gap-0">
          <div className="min-w-0 flex-1">
            <LiveSearch t={t} season={season} variant={onHome ? 'hero' : 'bar'} />
          </div>

          {!onHome && (
            <div className="w-[8.5rem] shrink-0 sm:hidden">
              <SeasonSelect season={season} label={t.nav.season} />
            </div>
          )}
        </div>
      </div>

    </header>
  );
}

/** Teams or events -- the two halves of the site, one tap apart. */

function HistoryButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        'flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-panel2 text-[14px] text-muted transition',
        'hover:border-crimson/40 hover:text-crimsonText',
      )}
    >
      {children}
    </button>
  );
}
