'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Dict, Lang } from '@/lib/i18n';
import { localeHref, seasonFromPath } from '@/lib/locale';
import { NAV_SECTIONS } from '@/lib/navigation';
import { cx } from '../ui';
import { NavIcon } from './NavIcon';
import { Mark } from './Mark';
import { SocialLinks } from './SocialLinks';

/**
 * Permanent left navigation.
 *
 * Which entry is active comes from the navigation model, not from an href
 * prefix: a public team profile at `/team/21229` must light up **Teams**, and
 * the watchlist at `/hub` must not be claimed by it.
 *
 * Deliberately plain: line icons at one weight, one grey for every row, and a
 * single filled row for where you are. The only colour is the watchlist, which
 * is the one entry about you rather than about the season. Collapses to a
 * slide-over below `lg`, because the platform is used on phones at the field as
 * much as on a laptop at home.
 */
export function Sidebar({
  t,
  season,
  lang,
  admin,
}: {
  t: Dict;
  season: number;
  lang: Lang;
  /** Вошедшему в админку видны разделы, которых для остальных нет. */
  admin: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // A navigation closes the drawer; leaving it open over the new page is the
  // single most annoying mobile-nav bug.
  useEffect(() => setOpen(false), [pathname]);

  /**
   * The top bar asks for the menu.
   *
   * A window event rather than a context provider: the opener and the drawer
   * are in different branches of the tree, and this is one listener against a
   * provider wrapped round the whole app for a single boolean.
   */
  useEffect(() => {
    const open = () => setOpen(true);
    window.addEventListener('ftc:menu', open);
    return () => window.removeEventListener('ftc:menu', open);
  }, []);

  /**
   * Сезон из адреса главнее пропса: макет не перерисовывается при переходе
   * внутри него, и меню продолжало бы вести в тот год, из которого ушли.
   */
  const active = seasonFromPath(pathname ?? '/') || season;
  const withSeason = (href: string) =>
    href.startsWith('http') ? href : localeHref(lang, active, href);

  const body = (
    <div className="flex h-full flex-col p-2">
      {/* Whose site this is, at the head of the menu. */}
      <Link
        href={localeHref(lang, active, '/')}
        className="mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-extrabold uppercase tracking-[0.06em] text-ink transition hover:text-crimson"
      >
        <span className="text-crimson">
          <Mark size={32} />
        </span>
        FTC <span className="-ml-1 text-crimson">Analytics</span>
      </Link>

      <nav aria-label={t.nav.primary}>
        <ul className="space-y-1">
          {NAV_SECTIONS.filter((section) => section.inSidebar !== false && (!section.adminOnly || admin)).map((section) => {
            const active = section.owns(pathname);
            const starred = section.id === 'hub';

            return (
              <li key={section.id}>
                <Link
                  href={withSeason(section.href)}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] transition',
                    // Полоса слева вместо заливки целиком: приём FTSee
                    // (inset 4px 0 0). Залитая строка перетягивала внимание
                    // с содержимого страницы на меню.
                    active && 'bg-panel2 font-semibold text-ink shadow-[inset_4px_0_0_0_rgb(var(--c-crimson))]',
                    !active && starred && 'text-crimson hover:bg-panel2/60',
                    !active && !starred && 'text-muted hover:bg-panel2/60 hover:text-ink',
                  )}
                >
                  <span className={cx(starred && 'text-crimson')}>
                    <NavIcon name={section.icon} />
                  </span>
                  {t.nav[section.key]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Лозунг в пустоте между меню и ссылками.
          Три слова -- это и есть порядок работы команды: придумать, отработать,
          разобрать. Набран разрядкой и тускло: он здесь не чтобы его читали
          каждый раз, а чтобы низ меню не выглядел обрезанным. */}

      <div className="border-t border-hairline pt-3">
        <SocialLinks t={t} />
      </div>
    </div>
  );

  return (
    <>
      {/* The opener lives in the top bar now.
          A round button floating over the page covered the last rows of
          whatever was behind it, and on a phone that is a third of the screen
          width wasted on chrome. The bar already spans the top and had room.
          They talk through a window event rather than a context provider:
          one listener, no tree to rearrange. */}
      {open && (
        <div
          className="fixed inset-0 z-[55] bg-void/70 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
          role="presentation"
        />
      )}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-[60] w-60 border-r border-hairline bg-carbon/95 backdrop-blur transition-transform lg:z-40 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {body}
      </aside>
    </>
  );
}
