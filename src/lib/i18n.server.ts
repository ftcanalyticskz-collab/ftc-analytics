import { DEFAULT_LANG, dict, type Dict, type Lang } from './i18n';

/**
 * Серверная половина локализации.
 *
 * Куки здесь больше нет: сайт отдаётся только на английском, а чтение куки
 * делало страницу динамической. Файл оставлен, чтобы серверные вызовы не
 * переписывать по всему сайту.
 */

export function getLang(): Lang {
  return DEFAULT_LANG;
}

export function getDict(): { lang: Lang; t: Dict } {
  return { lang: DEFAULT_LANG, t: dict(DEFAULT_LANG) };
}
