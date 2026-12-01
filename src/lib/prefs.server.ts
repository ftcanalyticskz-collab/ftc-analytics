import { cookies } from 'next/headers';
import { DEFAULT_LANG, dict, type Dict, type Lang } from './i18n';
import { isTheme, SEASON_COOKIE, THEME_COOKIE, type Theme } from './prefs';
import { CURRENT_SEASON, isKnownSeason } from './seasons';

/**
 * Язык страницы.
 *
 * Сайт отдаётся только на английском, поэтому выбирать не из чего. Раньше тут
 * читались кука и `Accept-Language` -- каждое такое чтение делает страницу
 * динамической, то есть собираемой заново на каждый заход, и ради одного
 * языка это чистая трата.
 */
export function resolveLang(): Lang {
  return DEFAULT_LANG;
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
  const resolved = lang ?? resolveLang();

  return { lang: resolved, t: dict(resolved), season: resolveSeason(requestedSeason) };
}
