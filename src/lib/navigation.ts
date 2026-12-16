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
  | 'rating'
  | 'predictions'
  | 'countries'
  | 'guide'
  | 'hub'
  | 'scouting'
  | 'about'
  | 'methodology'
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
   * Раздел попадает во вторую группу меню -- «Инструменты».
   *
   * Это страницы, за которыми не ходят каждый день, но за которыми приходят
   * в зал: таймер матча, скаутинг, свои команды. В постоянном списке разделов
   * им не место, а быть доступными только из подвала они не могут -- с
   * телефона подвал это конец длинной прокрутки, и до него не доходят.
   */
  inTools?: boolean;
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
    // Team Rating и Season Records жили на разных адресах с одним и тем же
    // фильтром страны наверху -- теперь это одна страница, вкладки team и
    // matches. Старые /teams и /records остались редиректами, поэтому
    // владение путём за ними сохраняется.
    id: 'rating',
    href: '/rating',
    icon: 'users',
    key: 'rating',
    accent: 'crimson',
    // Public team profiles live under both spellings; the private dashboard does not.
    owns: (pathname) =>
      !isHubPath(pathname) && startsWith(pathname, '/rating', '/teams', '/team', '/records'),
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
    // Сила страны целиком, а не её лучшая команда: рейтинг команд на этот
    // вопрос не отвечает, сколько его ни фильтруй.
    id: 'countries',
    href: '/countries',
    icon: 'flag',
    key: 'countries',
    accent: 'plasma',
    inSidebar: false,
    inTools: true,
    owns: (pathname) => startsWith(pathname, '/countries'),
  },
  {
    id: 'predictions',
    href: '/predictions',
    icon: 'wrench',
    key: 'predictions',
    accent: 'cyan',
    inSidebar: false,
    inTools: true,
    // /compare ведёт сюда же редиректом -- один пункт меню, один экран.
    owns: (pathname) => startsWith(pathname, '/predictions', '/compare'),
  },
  {
    id: 'matchCalc',
    href: '/match-calc',
    icon: 'timer',
    key: 'matchCalc',
    accent: 'plasma',
    // Ни в постоянном списке разделов, ни в «Инструментах» -- за ним заходят
    // по ссылке со страницы турнира, а не ищут в меню.
    inSidebar: false,
    owns: (pathname) => startsWith(pathname, '/match-calc'),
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
    // Страница снята с сайта и лежит в `parked/robogame-guide`. Раздел
    // оставлен, чтобы вернуть его было одной строкой, а не поиском по коду.
    inSidebar: false,
    owns: (pathname) => startsWith(pathname, '/robogame-guide'),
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
    // Из бокового меню убраны: страницы остаются и открываются по ссылке из
    // подвала, но в постоянном списке слева им не место -- туда ходят раз.
    inSidebar: false,
    // What this site is, where its data comes from, and the legal page with it.
    owns: (pathname) => startsWith(pathname, '/about', '/legal'),
  },
  {
    id: 'methodology',
    href: '/methodology',
    icon: 'book',
    key: 'methodology',
    accent: 'muted',
    // Reference page, visited once -- same shelf as About, not the daily list.
    inSidebar: false,
    owns: (pathname) => startsWith(pathname, '/methodology'),
  },
  {
    id: 'api',
    href: '/api-docs',
    icon: 'code',
    key: 'api',
    accent: 'muted',
    inSidebar: false,
    owns: (pathname) => startsWith(pathname, '/api-docs'),
  },
  {
    id: 'home',
    href: '/',
    icon: 'home',
    key: 'home',
    accent: 'ftcBlue',
    // Логотип сверху ведёт на главную, а личный раздел открывается со своей
    // страницы: в постоянном списке слева им не место.
    inSidebar: false,
    owns: (pathname) => pathname === '/',
  },
  {
    id: 'hub',
    href: '/hub',
    icon: 'star',
    key: 'hub',
    accent: 'crimson',
    inSidebar: false,
    inTools: true,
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
  crimson: { bar: 'bg-crimson', icon: 'text-crimsonText', idle: 'group-hover:text-crimsonText' },
  scarlet: { bar: 'bg-scarlet', icon: 'text-scarlet', idle: 'group-hover:text-scarlet' },
  blush: { bar: 'bg-blush', icon: 'text-blush', idle: 'group-hover:text-blush' },
  cyan: { bar: 'bg-cyan', icon: 'text-cyan', idle: 'group-hover:text-cyan' },
  muted: { bar: 'bg-muted', icon: 'text-muted', idle: 'group-hover:text-ink' },
};
