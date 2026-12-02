import type { Metadata } from 'next';
import { getLandingOverview } from '@/lib/landing';
import { siteOrigin } from '@/lib/site';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { HomeTitle } from '@/components/landing/HomeTitle';
import { CompactStats } from '@/components/landing/CompactStats';
import { LocaleLink } from '@/components/LocaleLink';
import { RecordCard } from '@/components/RecordCard';
import { EventsBoard } from '@/components/landing/SeasonBoard';
import { TopTeams } from '@/components/landing/TopTeams';
import { getTeamRecords } from '@/lib/leaderboard';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
}

/**
 * Заглавная страница сайта для поисковика.
 *
 * До этого канонического адреса не было вовсе, а главная живёт по адресу вида
 * `/en/2026`: для поисковика это значило, что каждый сезон и каждый язык -- отдельный
 * сайт, и они конкурировали друг с другом как дубликаты. `hreflang` говорит, что это
 * одна страница на двух языках, а `x-default` -- куда вести всех остальных.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang: routeLang, season: seasonParam } = await params;
  const lang = isLang(routeLang) ? routeLang : 'en';
  const season = Number.parseInt(seasonParam, 10);
  const origin = siteOrigin();
  const path = (code: string) => `${origin}/${code}/${season}`;

  const title =
    lang === 'ru'
      ? 'FTC Analytics — команды, турниры и рекорды FIRST Tech Challenge'
      : 'FTC Analytics — FIRST Tech Challenge teams, events and records';

  const description =
    lang === 'ru'
      ? 'Рейтинг команд по миру, стране и региону, расписания и результаты турниров, разведка на альянс-селекшен, прогнозы на матчи и рекорды сезона — из официальных источников, бесплатно и без регистрации.'
      : 'Team rating worldwide, by country and by region, event schedules and results, scouting for alliance selection, match forecasts and season records — from the official sources, free and with no sign-up.';

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: path(lang),
      languages: { en: path('en'), ru: path('ru'), 'x-default': path('en') },
    },
    openGraph: {
      type: 'website',
      siteName: 'FTC Analytics',
      title,
      description,
      url: path(lang),
      locale: lang === 'ru' ? 'ru_RU' : 'en_US',
    },
  };
}

/**
 * The launchpad.
 *
 * Order is deliberate: search, then what the season looks like in one line,
 * then what is happening now, recently and next, then the records. Statistics
 * cards, top-scoring matches and anything resembling a marketing section are
 * gone -- the matches moved to Season Records, where they belong.
 */
export default async function HomePage({ params }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const overview = await getLandingOverview(season);
  /**
   * Первая страница того же рейтинга, что живёт на /teams. Пять строк берутся
   * из неё, а не считаются заново, чтобы на главной и в рейтинге не могли
   * оказаться разные «первые места».
   */
  const ranking = await getTeamRecords({ season, page: 1 }).catch(() => null);
  /**
   * Лента FTC Today и разборы с главной убраны намеренно.
   *
   * Их видел только вошедший в админку, а чтобы это узнать, надо прочитать
   * куку -- и главная становилась динамической, собираясь заново на каждый
   * заход ради полосы для одного человека. Обе живут на своих страницах,
   * /today и /stories, и там же закрыты.
   */
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const headline = overview.records.find((record) => record.key === 'np') ?? overview.records[0] ?? null;
  const others = overview.records.filter((record) => record.key !== headline?.key);

  return (
    <main className="space-y-2.5 px-2.5 py-2.5 sm:space-y-5 sm:px-5 sm:py-10">
      {/* 1 -- the name. The search that used to sit here is now the one in
          the bar above, drawn large: there were two of them on this page, with
          two separate histories. */}
      <HomeTitle tagline={t.home.tagline} />

      {/* 2 -- season overview, one line */}
      <div className="mx-auto w-full max-w-3xl">
        <CompactStats data={overview} t={t} />
      </div>

      {overview.stale && (
        <p className="mx-auto max-w-3xl rounded-lg border border-scarlet/30 bg-scarlet/5 p-3 text-center text-[13.5px] text-scarlet">
          {t.home.staleNotice}
        </p>
      )}

      {/* Рекорды мира -- выше турниров.
          Турниры идут каждую неделю и меняются сами, а рекорд сезона --
          то, ради чего на страницу заходят специально. Внизу его
          пролистывали. */}
      {overview.records.length > 0 && (
        <section className="space-y-2 sm:space-y-3">
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            {/* «World records» -- обещание, которое держится только когда
                проход по миру закончен. Иначе это рекорд одного региона. */}
            <h2 className="text-[14px] font-bold uppercase tracking-[0.14em] text-ink">
              {overview.worldwide ? t.landing.worldRecords : t.records.title}
            </h2>
            <LocaleLink
              href={`/${season}/records`}
              className="text-[13.5px] text-muted transition hover:text-crimsonText"
            >
              {t.home.seeAll} {'→'}
            </LocaleLink>
          </header>

          {!overview.worldwide && (
            <p className="rounded-xl border border-flare/35 bg-flare/10 px-3 py-2 text-[13px] leading-relaxed text-flare">
              {t.records.regionalOnly}
            </p>
          )}

          {/* The headline is the penalty-free match score, the figure records
              are actually kept on; the rest read as compact cards. */}
          {headline && <RecordCard record={headline} season={season} locale={locale} t={t} />}

          {/* The headline record above is the one this page is making a
              point of. The other four each carry a match table, which on a
              phone is four more screens of sideways-scrolling grid for
              something the Records page shows properly. */}
          <div className="hidden grid-cols-1 gap-4 sm:grid xl:grid-cols-2">
            {others.map((record) => (
              <RecordCard key={record.key} record={record} season={season} locale={locale} t={t} />
            ))}
          </div>
        </section>
      )}

      {/* 3, 4, 5 -- active, recent and upcoming events */}
      <EventsBoard data={overview} t={t.landing} />

      {/* 6 -- кто сейчас первый в мире */}
      {ranking && (
        <TopTeams rows={ranking.rows.filter((row) => row.place !== null).slice(0, 5)} season={season} t={t} />
      )}

    </main>
  );
}
