import type { Metadata } from 'next';
import { getLandingOverview } from '@/lib/landing';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { getTopMatches, isSortDir, isTopMatchSort } from '@/lib/topMatches';
import { getRegions } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { seasonLabel } from '@/lib/seasons';
import { groupRegions } from '@/lib/regions';
import { PageHeader } from '@/components/PageHeader';
import { RecordCard } from '@/components/RecordCard';
import { RecordPicker } from '@/components/RecordPicker';
import { recordLabel } from '@/lib/recordLabel';
import { RegionCascade } from '@/components/RegionCascade';
import { TopMatches } from '@/components/TopMatches';
import { Badge, Empty, Panel } from '@/components/ui';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;
export const metadata: Metadata = { title: 'Season Records' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{
    season?: string;
    record?: string;
    sort?: string;
    dir?: string;
    page?: string;
    region?: string;
  }>;
}

export default async function RecordsPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const sort = isTopMatchSort(query.sort) ? query.sort : 'np';
  const dir = isSortDir(query.dir) ? query.dir : 'desc';
  const region = query.region ?? 'All';
  const page = Number.parseInt(query.page ?? '1', 10);

  const [overview, matches, regions, regionCounts] = await Promise.all([
    getLandingOverview(season),
    getTopMatches({ season, page: Number.isFinite(page) ? page : 1, sort, region, dir }),
    getRegions(),
    /**
     * The same team counts the teams page shows beside each country, and the
     * only list this page offers.
     *
     * Countries with a fixture but no ranked team used to be listed here too,
     * which is right on the events page and wrong on this one: a record table
     * is built from matches already played, so those countries could only ever
     * open an empty page and arrived without a number beside them. Every
     * country offered here now has results to show, and says how many.
     */
    getRegionCounts(season),
  ]);

  /**
   * The no-penalty match score leads unless another is chosen: that is the
   * figure FTC keeps records on, and the scoreboard total it used to sit
   * beside is a different claim about the same match.
   */
  const headlineKey = overview.records.some((record) => record.key === query.record) ? query.record! : 'np';
  const headline = overview.records.find((record) => record.key === headlineKey) ?? null;

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<Badge>{seasonLabel(season)}</Badge>}
        title={t.nav.records}
        subtitle={t.landing.recordsIntro}
      />

      {overview.records.length === 0 ? (
        <Panel title={t.landing.worldRecords}>
          <Empty>{t.landing.noRecords.replace('{season}', String(season))}</Empty>
        </Panel>
      ) : (
        <div className="space-y-4">
          {/* Три фильтра страницы -- одной полосой над рекордом.
              Тип рекорда стоял отдельной панелью выше и забирал строку
              высоты: выбирают его раз, а место он занимал всегда. */}
          <Panel bodyClassName="flex flex-wrap items-center gap-x-3 gap-y-2">
            <RecordPicker
              options={overview.records.map((record) => ({
                key: record.key,
                label: recordLabel(t, record.key, record.label),
              }))}
              value={headlineKey}
              label={t.records.headline}
            />

            <RegionCascade
              groups={groupRegions(regions)}
              region={region}
              countryLabel={t.events.country}
              regionLabel={t.events.stateRegion}
              allCountries={t.events.allCountries}
              allRegions={t.events.allStates}
              counts={regionCounts}
              locale={locale}
            />
          </Panel>

          {headline && <RecordCard record={headline} season={season} locale={locale} t={t} />}

          <TopMatches data={matches} season={season} sort={sort} dir={dir} region={region} locale={locale} t={t} />
        </div>
      )}
    </main>
  );
}
