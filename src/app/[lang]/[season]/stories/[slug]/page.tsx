import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStory, isStorySlug, STORY_KEY, STORY_ORDER } from '@/lib/stories';
import { getShellContext } from '@/lib/prefs.server';
import { dict, isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { siteOrigin } from '@/lib/site';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/ui';
import { LocaleLink } from '@/components/LocaleLink';
import { StoryTable } from '@/components/stories/StoryTable';

export const revalidate = 300;

interface PageProps {
  params: Promise<{ lang: string; season: string; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang: routeLang, season: seasonParam, slug } = await params;
  if (!isStorySlug(slug)) return {};

  const lang = isLang(routeLang) ? routeLang : 'en';
  const t = dict(lang);
  const key = STORY_KEY[slug];
  const season = Number.parseInt(seasonParam, 10);
  const origin = siteOrigin();
  const path = (code: string) => `${origin}/${code}/${season}/stories/${slug}`;

  return {
    title: { absolute: `${t.stories.questions[key]} — FTC Analytics` },
    description: t.stories.methods[key],
    alternates: {
      canonical: path(lang),
      languages: { en: path('en'), ru: path('ru'), 'x-default': path('en') },
    },
    openGraph: {
      type: 'article',
      siteName: 'FTC Analytics',
      title: t.stories.questions[key],
      description: t.stories.methods[key],
      url: path(lang),
    },
  };
}

export default async function StoryPage({ params }: PageProps) {
  const { lang: routeLang, season: seasonParam, slug } = await params;
  if (!isStorySlug(slug)) notFound();

  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const story = await getStory(slug, season);
  const key = STORY_KEY[slug];
  const others = STORY_ORDER.filter((other) => other !== slug);

  return (
    <main className="px-2.5 py-2.5 sm:px-5 sm:py-6">
      <PageHeader
        eyebrow={
          <>
            <LocaleLink
              href={`/${season}/stories`}
              className="label transition hover:text-crimsonText"
            >
              {'←'} {t.stories.backToAll}
            </LocaleLink>
            <span className="label">{seasonLabel(season)}</span>
          </>
        }
        title={t.stories.questions[key]}
        subtitle={t.stories.names[key]}
      />

      <div className="space-y-2.5 sm:space-y-4">
        <Panel>
          <StoryTable story={story} t={t} locale={locale} />
        </Panel>

        {/* Способ подсчёта -- на той же странице, а не в сноске.
            Разбор утверждает что-то о командах и странах; без описания того,
            как он это посчитал, утверждение нельзя ни проверить, ни оспорить,
            и тогда оно ничем не отличается от мнения. */}
        <Panel title={t.stories.method}>
          <p className="max-w-prose text-[13.5px] leading-relaxed text-muted">{t.stories.methods[key]}</p>
        </Panel>

        <nav aria-label={t.stories.backToAll} className="panel p-3 sm:p-4">
          <p className="label mb-2">{t.stories.title}</p>
          <ul className="flex flex-wrap gap-1.5">
            {others.map((other) => (
              <li key={other}>
                <LocaleLink
                  href={`/${season}/stories/${other}`}
                  className="inline-block rounded-md border border-hairline bg-panel2 px-2.5 py-1 text-[13px] text-muted transition hover:border-crimson/40 hover:text-ink"
                >
                  {t.stories.names[STORY_KEY[other]]}
                </LocaleLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}
