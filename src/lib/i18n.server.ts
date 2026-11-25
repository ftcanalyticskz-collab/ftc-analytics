import { cookies } from 'next/headers';
import { DEFAULT_LANG, LANG_COOKIE, dict, isLang, type Dict, type Lang } from './i18n';

/**
 * Server-only half of localization. Kept apart from `i18n.ts` so that client
 * components can import the dictionary and the language list without dragging
 * `next/headers` into a client bundle.
 */

/** Read the chosen language. Falls back to English. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}

/** Language and dictionary in one call, for a server component. */
export async function getDict(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: dict(lang) };
}
