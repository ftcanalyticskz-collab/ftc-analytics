import { DEFAULT_LANG, isLang, type Lang } from './i18n';
import { CURRENT_SEASON, isKnownSeason } from './seasons';

/**
 * Страницы без сезона.
 *
 * Им сезон в адресе не нужен и был бы вреден: он обещал бы, что страница от
 * него зависит, и плодил бы для поисковика одинаковые копии под каждый год.
 */
const SEASONLESS = ['/about', '/methodology', '/legal', '/api-docs', '/admin'];

/**
 * Внутренняя ссылка с языком и сезоном в начале.
 *
 * Оба теперь часть адреса, и каждая ссылка внутри сайта обязана их нести.
 * Язык -- потому что иначе переход сбрасывает выбранный язык. Сезон -- потому
 * что без него страница зависела бы от куки, а значит не могла бы попасть в
 * общий кэш и собиралась бы заново на каждый заход.
 *
 * Ссылка, в которой сезон уже проставлен (`/2025/teams`), проходит как есть:
 * так делают ссылки на чужой сезон -- например, на турнир прошлого года со
 * страницы команды.
 *
 * Внешние ссылки, якоря и `mailto:` проходят насквозь.
 */
export function localeHref(lang: Lang, season: number, href: string): string {
  if (!href.startsWith('/')) return href;
  if (href === '/') return `/${lang}/${season}`;

  const [path] = href.split('?');
  if (SEASONLESS.includes(path)) return `/${lang}${href}`;

  // Сезон уже в начале пути -- значит ссылка ведёт в другой год намеренно.
  const first = href.split('/')[1];
  if (isKnownSeason(Number.parseInt(first ?? '', 10))) return `/${lang}${href}`;

  return `/${lang}/${season}${href}`;
}

/**
 * Язык из пути.
 *
 * Для клиентских компонентов, которым его неоткуда получить пропсом:
 * `usePathname()` отдаёт `/ru/2026/teams`, первый сегмент и есть язык.
 */
export function langFromPath(pathname: string): Lang {
  const first = pathname.split('/')[1];
  return isLang(first) ? first : DEFAULT_LANG;
}

/**
 * Сезон из пути -- второй сегмент.
 *
 * На страницах без сезона (`/ru/about`) его там нет, и тогда берётся текущий:
 * ссылки в меню с такой страницы должны куда-то вести.
 */
export function seasonFromPath(pathname: string): number {
  const second = Number.parseInt(pathname.split('/')[2] ?? '', 10);
  return isKnownSeason(second) ? second : CURRENT_SEASON;
}

/**
 * Путь без языка и сезона: `/en/2026/teams` -> `/teams`.
 *
 * В таком виде разделы меню объявляют, какие адреса им принадлежат
 * (`NAV_SECTIONS[].owns`), а `usePathname()` отдаёт полный путь. Без снятия
 * приставки ни одно сравнение не совпадает, и подсветка текущего раздела
 * молча не загорается никогда.
 */
export function sectionPath(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  if (isLang(parts[0])) parts.shift();
  if (isKnownSeason(Number.parseInt(parts[0] ?? '', 10))) parts.shift();
  return `/${parts.join('/')}`;
}
