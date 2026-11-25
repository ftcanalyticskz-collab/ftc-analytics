import type { NavIconName } from '@/components/shell/NavIcon';
import type { Dict } from './i18n';

/**
 * Navigation model: which sidebar entry owns which routes, and what colour that
 * section is.
 *
 * Route ownership is declared here rather than inferred from href prefixes,
 * because the two cases that matter are exactly the ones a prefix match gets
 * wrong: `/team/21229` is a public profile that belongs to **Teams**, while
 * `/hub` and `/my-team` are the private dashboard and must not be claimed by
 * the Teams entry.
 */

export type SectionId =
  | 'matchCalc'
  | 'home'
  | 'today'
  | 'stories'
  | 'events'
  | 'teams'
  | 'predictions'
  | 'records'
  | 'guide'
  | 'hub'
  | 'scouting'
  | 'about'
  | 'api';

export interface NavSection {
  id: SectionId;
  href: string;
  icon: NavIconName;
  /** Dictionary key for the label. */
  key: keyof Dict['nav'];
  /** Tailwind token for this section's accent. */
  accent: 'ftcBlue' | 'plasma' | 'crimson' | 'scarlet' | 'blush' | 'cyan' | 'muted';
  /**
   * Whether the entry appears in the sidebar. Scouting is reachable from the
   * footer instead: the menu is for the things people come back to, and every
   * extra line makes the rest harder to find.
   */
  inSidebar?: boolean;
  /**
   * Раздел виден только вошедшему в админку.
   *
   * Лента и разборы собираются автоматически, и пока за ними никто не следит,
   * показывать их всем рано: ошибка в них читается как ошибка сайта. Пункт
   * не просто «неактивен», а отсутствует -- неактивный пункт сообщает чужому
   * человеку, что здесь что-то есть, и предлагает это поискать.
   */
  adminOnly?: boolean;
  /** Decides whether a pathname belongs to this section. */
  owns: (pathname: string) => boolean;
}

/** `/hub` and `/my-team` are the private dashboard, and only those exact paths. */
export function isHubPath(pathname: string): boolean {
  return pathname === '/hub' || pathname === '/my-team';
}

const startsWith = (pathname: string, ...prefixes: string[]) =>
  prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'home',
    href: '/',
    icon: 'home',
    key: 'home',
    accent: 'ftcBlue',
    owns: (pathname) => pathname === '/',
  },
  {
    id: 'today',
    href: '/today',
    icon: 'news',
    key: 'today',
    accent: 'crimson',
    adminOnly: true,
    owns: (pathname) => startsWith(pathname, '/today'),
  },
  {
    id: 'events',
    href: '/events',
    icon: 'calendar',
    key: 'events',
    accent: 'plasma',
    owns: (pathname) => startsWith(pathname, '/events', '/event'),
  },
  {
    id: 'teams',
    href: '/teams',
    icon: 'users',
    key: 'teamRating',
    accent: 'crimson',
    // Public team profiles live under both spellings; the private dashboard does not.
    owns: (pathname) => !isHubPath(pathname) && startsWith(pathname, '/teams', '/team'),
  },
  {
    id: 'predictions',
    href: '/predictions',
    icon: 'chart',
    key: 'predictions',
    accent: 'cyan',
    // Сравнение живёт внутри этого раздела: один пункт меню, две страницы.
    owns: (pathname) => startsWith(pathname, '/predictions', '/compare'),
  },
  {
    id: 'records',
    href: '/records',
    icon: 'trophy',
    key: 'records',
    accent: 'scarlet',
    owns: (pathname) => startsWith(pathname, '/records'),
  },
  {
    id: 'stories',
    href: '/stories',
    icon: 'story',
    key: 'stories',
    accent: 'plasma',
    adminOnly: true,
    owns: (pathname) => startsWith(pathname, '/stories'),
  },
  {
    id: 'guide',
    href: '/robogame-guide',
    icon: 'book',
    key: 'guide',
    accent: 'blush',
    owns: (pathname) => startsWith(pathname, '/robogame-guide'),
  },
  {
    id: 'matchCalc',
    href: '/match-calc',
    icon: 'timer',
    key: 'matchCalc',
    accent: 'plasma',
    owns: (pathname) => startsWith(pathname, '/match-calc'),
  },
  {
    id: 'scouting',
    inSidebar: false,
    href: '/scouting',
    icon: 'users',
    key: 'scouting',
    accent: 'cyan',
    owns: (pathname) => startsWith(pathname, '/scouting'),
  },
  {
    id: 'about',
    href: '/about',
    icon: 'info',
    key: 'about',
    accent: 'muted',
    // What this site is, where its data comes from, and the legal page with it.
    owns: (pathname) => startsWith(pathname, '/about', '/legal'),
  },
  {
    id: 'api',
    href: '/api-docs',
    icon: 'code',
    key: 'api',
    accent: 'muted',
    owns: (pathname) => startsWith(pathname, '/api-docs'),
  },
  {
    id: 'hub',
    href: '/hub',
    icon: 'star',
    key: 'hub',
    accent: 'crimson',
    owns: isHubPath,
  },
];

export function activeSection(pathname: string): NavSection | null {
  return NAV_SECTIONS.find((section) => section.owns(pathname)) ?? null;
}

/**
 * Static class names per accent. Tailwind scans source text, so dynamic
 * `bg-${colour}` strings would never be emitted -- every variant has to appear
 * literally somewhere.
 */
export const ACCENT_CLASS: Record<NavSection['accent'], { bar: string; icon: string; idle: string }> = {
  ftcBlue: { bar: 'bg-ftcBlue', icon: 'text-ftcBlue', idle: 'group-hover:text-ftcBlue' },
  plasma: { bar: 'bg-plasma', icon: 'text-plasma', idle: 'group-hover:text-plasma' },
  crimson: { bar: 'bg-crimson', icon: 'text-crimson', idle: 'group-hover:text-crimson' },
  scarlet: { bar: 'bg-scarlet', icon: 'text-scarlet', idle: 'group-hover:text-scarlet' },
  blush: { bar: 'bg-blush', icon: 'text-blush', idle: 'group-hover:text-blush' },
  cyan: { bar: 'bg-cyan', icon: 'text-cyan', idle: 'group-hover:text-cyan' },
  muted: { bar: 'bg-muted', icon: 'text-muted', idle: 'group-hover:text-ink' },
};
