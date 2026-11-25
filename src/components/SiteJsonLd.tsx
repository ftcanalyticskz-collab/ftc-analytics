import { siteOrigin } from '@/lib/site';
import { config } from '@/lib/config';

/**
 * Что это за сайт -- машиночитаемо.
 *
 * Поисковику видно название сайта, язык и кто его сделал. Без этого он
 * выводит название из заголовка страницы и из текста ссылок на неё, а ссылок
 * на новый домен пока нет вовсе, и имя сайта в выдаче получается случайным.
 *
 * Здесь нет `SearchAction`: строка поиска в выдаче Google требует страницы
 * результатов с запросом в адресе, а на этом сайте поиск -- выпадающий
 * список, который никуда не ведёт. Обещать то, чего нет, значит получить
 * битую ссылку прямо в выдаче.
 */
export function SiteJsonLd({ lang }: { lang: string }) {
  const origin = siteOrigin();

  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: origin,
        name: 'FTC Analytics',
        inLanguage: lang,
        description:
          lang === 'ru'
            ? 'Команды, турниры, расписания, рейтинги, награды и рекорды FIRST Tech Challenge.'
            : 'FIRST Tech Challenge teams, events, schedules, standings, awards and scoring records.',
        publisher: { '@id': `${origin}/#publisher` },
      },
      {
        '@type': 'Organization',
        '@id': `${origin}/#publisher`,
        name: 'FTC Team 32728 Celestial',
        url: origin,
        /** Логотип берётся из той же картинки, что и превью ссылок. */
        logo: `${origin}/opengraph-image`,
        sameAs: [config.links.instagram, config.links.youtube, config.links.telegram].filter(Boolean),
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // Строка собрана здесь, из наших же данных: пользовательского текста в
      // ней нет, подставить сюда нечего.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
