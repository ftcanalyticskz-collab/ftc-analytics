import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isAdminView } from '@/lib/adminView';
import { filterFeed, getFeed, type FeedBucket } from '@/lib/feed';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { siteOrigin } from '@/lib/site';
import { resolveTab, type TabIconName, type TabSpec } from '@/lib/tabs';
import { PageHeader } from '@/components/PageHeader';
import { Tabs, TabPanel } from '@/components/Tabs';
import { LocaleLink } from '@/components/LocaleLink';
import { FeedCard } from '@/components/feed/FeedCard';
import { FeedCountryFilter } from '@/components/feed/FeedCountryFilter';
import { DataFreshness } from '@/components/feed/DataFreshness';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/**
 * FTC Today -- что происходит в FTC по миру.
 *
 * Страница зависит только от адреса, поэтому её держит кэш: лента собирается
 * из полутора десятков запросов к провайдеру, и собирать её заново на каждый
 * заход нет смысла -- она меняется не чаще, чем приходят результаты.
 */
export const revalidate = 15;

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ tab?: string; country?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang: routeLang, season: seasonParam } = await params;
  const lang = isLang(routeLang) ? routeLang : 'en';
  const season = Number.parseInt(seasonParam, 10);
  const origin = siteOrigin();
  const path = (code: string) => `${origin}/${code}/${season}/today`;

  const title =
    lang === 'ru'
      ? 'FTC сегодня — результаты, награды и рекорды турниров'
      : 'FTC Today — results, awards and records from FTC events';

  const description =
    lang === 'ru'
      ? 'Что происходит в FIRST Tech Challenge прямо сейчас: завершённые турниры, альянсы-победители, награда Inspire, рекорды сезона и ближайшие турниры — из официальных источников.'
      : 'What is happening in FIRST Tech Challenge right now: finished events, winning alliances, Inspire Award, season records and upcoming competitions — from the official sources.';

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

export default async function TodayPage({ params, searchParams }: PageProps) {
  /**
   * Раздел закрыт для всех, кроме вошедшего в админку.
   *
   * Прятать пункт в меню мало: адрес знают поисковик и тот, кто однажды
   * сюда заходил. `notFound` вместо редиректа на вход -- страница не
   * сообщает, что существует.
   */
  if (!(await isAdminView())) notFound();

  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const page = await getFeed(season);
  const country = query.country ?? '';

  /**
   * Счётчики вкладок считаются по уже отфильтрованной стране, а не по всей
   * ленте. Иначе, выбрав Казахстан, во вкладке «Результаты» видно «218» --
   * число записей обо всём мире, -- а в списке четыре.
   */
  const inCountry = filterFeed(page, { country });

  const labels: Record<FeedBucket | 'all', string> = {
    all: t.today.tabAll,
    live: t.today.tabLive,
    past: t.today.tabPast,
    future: t.today.tabFuture,
  };
  const icons: Record<FeedBucket | 'all', TabIconName | undefined> = {
    all: 'bars',
    // У «сейчас» вместо значка точка состояния: она говорит то же и короче.
    live: undefined,
    past: 'trophy',
    future: 'calendar',
  };

  const order: (FeedBucket | 'all')[] = ['all', 'live', 'past', 'future'];
  const counts: Record<FeedBucket | 'all', number> = {
    all: inCountry.length,
    live: inCountry.filter((item) => item.bucket === 'live').length,
    past: inCountry.filter((item) => item.bucket === 'past').length,
    future: inCountry.filter((item) => item.bucket === 'future').length,
  };

  const tabs: TabSpec[] = order.map((id) => ({
    id,
    label: labels[id],
    count: counts[id] || null,
    icon: icons[id],
    signal: id === 'live' ? (counts.live > 0 ? 'on' : 'off') : undefined,
  }));

  // Вкладка по умолчанию -- «Всё»: лента и задумана как один поток, а
  // разбиение по полосам здесь для того, кто пришёл за конкретным.
  const tab = resolveTab(query.tab, tabs) as FeedBucket | 'all';
  const items = tab === 'all' ? inCountry : inCountry.filter((item) => item.bucket === tab);

  /** Сколько записей приходится на страну -- для списка в фильтре. */
  const countryCounts: Record<string, number> = {};
  for (const item of page.items) {
    const name = item.country ?? item.event?.country;
    if (name) countryCounts[name] = (countryCounts[name] ?? 0) + 1;
  }

  return (
    <main className="px-2.5 py-2.5 sm:px-5 sm:py-6">
      <PageHeader
        eyebrow={<span className="label">{seasonLabel(season)}</span>}
        title={t.today.title}
        subtitle={t.today.subtitle}
        actions={
          <FeedCountryFilter
            countries={page.countries}
            value={country}
            counts={countryCounts}
            locale={locale}
            t={t}
          />
        }
      />

      <div className="mb-2.5 sm:mb-4">
        <DataFreshness checkedAt={page.snapshotAt} t={t} locale={locale} />
      </div>

      {page.stale && (
        <p className="mb-2.5 rounded-lg border border-scarlet/30 bg-scarlet/5 p-3 text-[13.5px] text-scarlet sm:mb-4">
          {t.today.staleNotice}
        </p>
      )}

      <Tabs tabs={tabs} active={tab} />

      <TabPanel id={tab}>
        {items.length === 0 ? (
          <div className="panel p-6 text-center">
            <p className="text-[15px] font-semibold text-ink">{t.today.empty}</p>
            <p className="mx-auto mt-1 max-w-md text-[13.5px] text-muted">{t.today.emptyHint}</p>
            <LocaleLink
              href={`/${season}/events`}
              className="mt-3 inline-block text-[13.5px] text-crimsonText transition hover:underline"
            >
              {t.events.allEvents} {'→'}
            </LocaleLink>
          </div>
        ) : (
          /* Одна колонка на телефоне, две на широком экране. Три не ставятся
             намеренно: лента читается сверху вниз, и в трёх колонках порядок
             «новое сверху» перестаёт быть виден. */
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:gap-3 2xl:grid-cols-3">
            {items.map((item) => (
              <li key={item.id}>
                <FeedCard item={item} t={t} locale={locale} />
              </li>
            ))}
          </ul>
        )}
      </TabPanel>
    </main>
  );
}
