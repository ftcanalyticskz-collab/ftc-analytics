import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site';
import { LANGS } from '@/lib/i18n';
import { CURRENT_SEASON } from '@/lib/seasons';

/**
 * The pages worth indexing.
 *
 * Only the fixed ones: teams and events number in the thousands and change
 * daily, and a sitemap that takes a minute to build is a sitemap that times
 * out. Those pages are reachable from these, which is what a crawler needs.
 */
const PATHS: { path: string; priority: number; frequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { path: '/rating', priority: 1, frequency: 'daily' },
  { path: '/events', priority: 0.9, frequency: 'daily' },
  { path: '/news', priority: 0.8, frequency: 'daily' },
  { path: '/countries', priority: 0.7, frequency: 'daily' },
  { path: '/clock', priority: 0.6, frequency: 'weekly' },
  { path: '/about', priority: 0.4, frequency: 'monthly' },
  { path: '/legal', priority: 0.2, frequency: 'yearly' },
];

/**
 * Адреса перечислены с языком, а не без него.
 *
 * Без языка `/teams` -- это не страница, а переадресация на `/ru/teams` или
 * `/en/teams`, и поисковику приходится ходить дважды, чтобы узнать то, что
 * можно сказать сразу. Та же страница на двух языках -- не два разных
 * документа, а один в двух версиях, и `hreflang` говорит об этом прямо:
 * иначе они конкурируют друг с другом в выдаче как дубликаты.
 */
/** Страницы, у которых сезона в адресе нет. */
const SEASONLESS = ['/about', '/legal'];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  const now = new Date();

  /**
   * Сезон -- часть адреса, и в карте сайта стоит текущий.
   *
   * Прошлые сезоны в карту не идут намеренно: это те же страницы с другими
   * числами, и поисковику незачем обходить каждый год -- он дойдёт до них по
   * ссылкам, если они кому-то нужны.
   */
  const prefix = (lang: string, path: string) =>
    SEASONLESS.includes(path) ? `${origin}/${lang}${path}` : `${origin}/${lang}/${CURRENT_SEASON}${path}`;

  return PATHS.flatMap(({ path, priority, frequency }) => {
    const languages = Object.fromEntries(LANGS.map((lang) => [lang, prefix(lang, path)]));

    return LANGS.map((lang) => ({
      url: prefix(lang, path),
      lastModified: now,
      changeFrequency: frequency,
      priority,
      alternates: { languages },
    }));
  });
}
