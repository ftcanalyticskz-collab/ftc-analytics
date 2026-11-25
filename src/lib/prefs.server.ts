import { cookies, headers } from 'next/headers';
import { DEFAULT_LANG, dict, isLang, LANG_COOKIE, type Dict, type Lang } from './i18n';
import { isTheme, SEASON_COOKIE, THEME_COOKIE, type Theme } from './prefs';
import { CURRENT_SEASON, isKnownSeason } from './seasons';

/**
 * Server-side preference resolution.
 *
 * Language falls back to the browser's `Accept-Language` before English, so a
 * Russian-speaking visitor gets Russian on the first page view without having
 * to find the switcher -- an explicit choice, once made, always wins.
 */
export async function resolveLang(): Promise<Lang> {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;

  const header = (await headers()).get('accept-language') ?? '';
  const preferred = header
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase())
    .find((tag) => tag?.startsWith('ru') || tag?.startsWith('en'));

  return preferred?.startsWith('ru') ? 'ru' : DEFAULT_LANG;
}

/**
 * Сезон страницы.
 *
 * Только из адреса. Чтение куки отсюда убрано намеренно: пока оно было, один
 * и тот же адрес отдавал разное разным людям, и ни одна страница не могла
 * попасть в общий кэш -- каждый заход собирался заново. Адрес без сезона
 * сюда уже не доходит: middleware уводит его на адрес с сезоном.
 */
export function resolveSeason(requested?: string | number): number {
  const fromUrl = Number.parseInt(String(requested ?? ''), 10);
  return isKnownSeason(fromUrl) ? fromUrl : CURRENT_SEASON;
}

/** Dark unless the visitor chose otherwise; read on the server so the first
 * paint is already the right colour rather than flashing black then white. */
export async function resolveTheme(): Promise<Theme> {
  const chosen = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(chosen) ? chosen : 'dark';
}

export async function getShellContext(
  requestedSeason?: string | number,
  lang?: Lang,
): Promise<{
  lang: Lang;
  t: Dict;
  season: number;
}> {
  /**
   * Язык приходит из адреса -- страницы лежат под сегментом [lang]. Чтение
   * куки осталось запасным путём: пока не все вызовы переданы на параметр,
   * сайт должен работать и так.
   *
   * Тема здесь не читается вовсе: её ставит скрипт в <head> до первой
   * отрисовки. Каждое чтение куки делает страницу динамической.
   */
  const resolved = lang ?? (await resolveLang());

  return { lang: resolved, t: dict(resolved), season: resolveSeason(requestedSeason) };
}
