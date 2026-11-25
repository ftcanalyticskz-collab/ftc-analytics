import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isAdminView } from '@/lib/adminView';
import { getStories } from '@/lib/stories';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { siteOrigin } from '@/lib/site';
import { PageHeader } from '@/components/PageHeader';
import { StoryCard } from '@/components/stories/StoryCard';

/**
 * Разборы -- обзорная страница.
 *
 * Кэш длиннее, чем у ленты: разбор отвечает на вопрос о сезоне целиком, и его
 * ответ не меняется от того, что где-то закончился один матч.
 */
export const revalidate = 300;

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang: routeLang, season: seasonParam } = await params;
  const lang = isLang(routeLang) ? routeLang : 'en';
  const season = Number.parseInt(seasonParam, 10);
  const origin = siteOrigin();
  const path = (code: string) => `${origin}/${code}/${season}/stories`;

  const title =
    lang === 'ru'
      ? 'Разборы — что данные сезона FTC говорят о командах и регионах'
      : 'Data Stories — what the FTC season data says about teams and regions';

  const description =
    lang === 'ru'
      ? 'У какой страны сильнейшие команды, кто лучше всех играет автоном, какие команды самые стабильные и где FTC растёт быстрее всего — разборы на данных сезона.'
      : 'Which country has the strongest teams, who scores most in autonomous, which teams are the most consistent and where FTC is growing fastest — stories built on season data.';

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: path(lang),
      languages: { en: path('en'), ru: path('ru'), 'x-default': path('en') },
    },
    openGraph: { type: 'website', siteName: 'FTC Analytics', title, description, url: path(lang) },
  };
}

export default async function StoriesPage({ params }: PageProps) {
  /**
   * Раздел закрыт для всех, кроме вошедшего в админку.
   *
   * Прятать пункт в меню мало: адрес знают поисковик и тот, кто однажды
   * сюда заходил. `notFound` вместо редиректа на вход -- страница не
   * сообщает, что существует.
   */
  if (!(await isAdminView())) notFound();

  const { lang: routeLang, season: seasonParam } = await params;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const stories = await getStories(season);

  return (
    <main className="px-2.5 py-2.5 sm:px-5 sm:py-6">
      <PageHeader
        eyebrow={<span className="label">{seasonLabel(season)}</span>}
        title={t.stories.title}
        subtitle={t.stories.subtitle}
      />

      {/* Карточки равной высоты: каждая отвечает на свой вопрос, и ни один из
          семи вопросов не главнее остальных. */}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
        {stories.map((story) => (
          <li key={story.slug}>
            <StoryCard story={story} t={t} locale={locale} />
          </li>
        ))}
      </ul>
    </main>
  );
}
