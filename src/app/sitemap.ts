import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site';
import { LANGS } from '@/lib/i18n';
import { CURRENT_SEASON } from '@/lib/seasons';
import { STORY_ORDER } from '@/lib/stories';

/**
 * The pages worth indexing.
 *
 * Only the fixed ones: teams and events number in the thousands and change
 * daily, and a sitemap that takes a minute to build is a sitemap that times
 * out. Those pages are reachable from these, which is what a crawler needs.
 */
const PATHS: { path: string; priority: number; frequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { path: '', priority: 1, frequency: 'daily' },
  // Лента обновляется чаще всего на сайте, и её стоит обходить первой после
  // главной: именно она ведёт на свежие страницы турниров.
  { path: '/teams', priority: 0.9, frequency: 'daily' },
  { path: '/today', priority: 0.9, frequency: 'hourly' },
  { path: '/events', priority: 0.9, frequency: 'daily' },
  { path: '/records', priority: 0.8, frequency: 'daily' },
  { path: '/stories', priority: 0.8, frequency: 'weekly' },
  /**
   * Разборы перечислены по одному, в отличие от команд и турниров.
   *
   * Их семь, и каждый -- отдельная страница с собственным вопросом в
   * заголовке: это ровно те страницы, которые ищут словами («у какой страны
   * самые сильные команды FTC»), и находят их только если они в карте.
   */
  ...STORY_ORDER.map((slug) => ({
    path: `/stories/${slug}`,
    priority: 0.6,
    frequency: 'weekly' as const,
  })),
  { path: '/predictions', priority: 0.7, frequency: 'weekly' },
  { path: '/robogame-guide', priority: 0.7, frequency: 'monthly' },
  { path: '/hub', priority: 0.6, frequency: 'weekly' },
  { path: '/scouting', priority: 0.5, frequency: 'monthly' },
  { path: '/about', priority: 0.4, frequency: 'monthly' },
  { path: '/api-docs', priority: 0.4, frequency: 'monthly' },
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
const SEASONLESS = ['/about', '/legal', '/api-docs'];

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
