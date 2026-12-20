'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Dict, Lang } from '@/lib/i18n';
import { localeHref, seasonFromPath, sectionPath } from '@/lib/locale';
import { NAV_SECTIONS } from '@/lib/navigation';
import { cx } from '../ui';
import { NavIcon } from './NavIcon';

/**
 * The sidebar's sections, as icons in the top bar -- shown only while the
 * sidebar itself is collapsed to nothing (see Sidebar.tsx). Pure CSS decides
 * when: the `data-sidebar-collapsed` attribute is set before first paint, so
 * there is nothing here to flash in or out on load.
 */
export function TopNavIcons({ t, lang, season }: { t: Dict; lang: Lang; season: number }) {
  const pathname = usePathname();
  const activeSeason = seasonFromPath(pathname ?? '/') || season;
  const withSeason = (href: string) => localeHref(lang, activeSeason, href);

  const items = NAV_SECTIONS.filter(
    (section) => (section.inSidebar !== false || section.inTools) && !section.adminOnly,
  );

  return (
    <div className="topnav-icons items-center gap-0.5">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event('ftc:sidebar-expand'))}
        aria-label={t.nav.openMenu}
        title={t.nav.openMenu}
        className="group relative flex h-8 w-8 items-center justify-center rounded-lg text-dim transition hover:bg-panel2 hover:text-ink"
      >
        <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          <path d="m10 6 6 6-6 6" />
        </svg>
        <Tip>{t.nav.openMenu}</Tip>
      </button>

      <div className="mx-1 h-5 w-px bg-hairline" aria-hidden />

      {items.map((section) => {
        const current = section.owns(sectionPath(pathname));
        return (
          <Link
            key={section.id}
            href={withSeason(section.href)}
            aria-current={current ? 'page' : undefined}
            className={cx(
              'group relative flex h-8 w-8 items-center justify-center rounded-lg transition',
              current ? 'bg-panel2 text-crimsonText' : 'text-muted hover:bg-panel2/70 hover:text-ink',
            )}
          >
            <NavIcon name={section.icon} />
            <Tip>{t.nav[section.key]}</Tip>
          </Link>
        );
      })}
    </div>
  );
}

/** Подсказка снизу: тут значки стоят в ряд, а не в столбец, как в меню. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-hairline bg-panel px-2 py-1 text-[12px] text-ink opacity-0 [box-shadow:var(--shadow-lift)] transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}
