import type { Metadata } from 'next';
import { getLandingOverview } from '@/lib/landing';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { getTopMatches, isSortDir, isTopMatchSort } from '@/lib/topMatches';
import { getRegions, getTeamRecords, isRecordSort } from '@/lib/leaderboard';
import { getEliteHistory } from '@/lib/eliteTeams';
import { getRegionCounts } from '@/lib/regionCounts';
import { eventCodesOfTypes, seasonEventTypes } from '@/lib/eventList';
import { parseTypes } from '@/lib/eventTypes';
import { seasonLabel } from '@/lib/seasons';
import { groupRegions } from '@/lib/regions';
import { PageHeader } from '@/components/PageHeader';
import { RecordCard } from '@/components/RecordCard';
import { RecordPicker } from '@/components/RecordPicker';
import { recordLabel } from '@/lib/recordLabel';
import { RegionCascade } from '@/components/RegionCascade';
import { RecordTypePicker } from '@/components/RecordTypePicker';
import { TopMatches } from '@/components/TopMatches';
import { TeamRecordsTable } from '@/components/TeamRecordsTable';
import { Tabs } from '@/components/Tabs';
import type { TabSpec } from '@/lib/tabs';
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
    tab?: string;
    type?: string;
  }>;
}

/**
 * Что показывает страница под рекордом.
 *
 * Четыре вкладки -- это две таблицы, каждая по миру и по выбранному региону.
 * Региону своя вкладка, а не только фильтр: «первое место в Казахстане» и
 * «первое место в мире» -- разные утверждения, и смешивать их в одной
 * таблице, которая молча сужается фильтром, значит давать прочитать одно
 * как другое.
 */
const TABS = ['teams', 'matches', 'regionTeams', 'regionMatches'] as const;
type RecordsTab = (typeof TABS)[number];

function isTab(value: string | undefined): value is RecordsTab {
  return !!value && (TABS as readonly string[]).includes(value);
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
  const current = Number.isFinite(page) ? page : 1;

  /**
   * Фильтр по типу турнира -- списком кодов: тип лежит в списке турниров, а
   * рекорды -- по командам и матчам, где своего поля для типа нет.
   */
  const types = parseTypes(query.type);
  const [eventTypes, codes] = await Promise.all([
    seasonEventTypes(season),
    eventCodesOfTypes(season, types),
  ]);

  const tab: RecordsTab = isTab(query.tab) ? query.tab : 'teams';
  const byTeam = tab === 'teams' || tab === 'regionTeams';
  /** Мировые вкладки не слушают фильтр: мир -- это мир. */
  const scope = tab === 'regionTeams' || tab === 'regionMatches' ? region : 'All';

  const [overview, matches, teams, elite, regions, regionCounts] = await Promise.all([
    getLandingOverview(season),
    byTeam
      ? Promise.resolve(null)
      : getTopMatches({ season, page: current, sort, region: scope, dir, codes }),
    byTeam
      ? getTeamRecords({
          season,
          page: current,
          sort: isRecordSort(query.sort) ? query.sort : 'npOpr',
          desc: dir !== 'asc',
          region: scope,
          codes,
        })
      : Promise.resolve(null),
    byTeam ? getEliteHistory(season) : Promise.resolve(null),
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

  /** Что ссылки таблиц обязаны сохранить: вкладку и фильтр по типу. */
  const keep: Record<string, string> = { tab, ...(query.type ? { type: query.type } : {}) };

  const tabs: TabSpec[] = [
    { id: 'teams', label: t.records.tabTopTeams, icon: 'bars' },
    { id: 'matches', label: t.records.tabTopMatches, icon: 'trophy' },
    { id: 'regionTeams', label: t.records.tabRegionTeams, icon: 'flag' },
    { id: 'regionMatches', label: t.records.tabRegionMatches, icon: 'rise' },
  ];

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
          {/* Все фильтры страницы -- одной полосой над рекордом. Страна
              здесь задаёт регион для двух региональных вкладок внизу. */}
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

            <RecordTypePicker types={eventTypes} value={query.type ?? ''} t={t} />
          </Panel>

          {/* Рекорд, посчитанный по одному региону, обязан сказать об этом
              сам: без подписи он читается как мировой. */}
          {!overview.worldwide && (
            <p className="rounded-xl border border-flare/35 bg-flare/10 px-3 py-2 text-[13px] leading-relaxed text-flare">
              {t.records.regionalOnly}
            </p>
          )}

          {headline && <RecordCard record={headline} season={season} locale={locale} t={t} />}

          {/* shortcut: карточка рекорда фильтр по типу не слушает -- она
              приходит из сезонной сводки, общей с главной, и ради неё
              пришлось бы тащить список кодов через кэш сводки. Поэтому о
              своей области она говорит сама. Выпрямить, когда у рекордов
              появится собственное поле типа турнира. */}
          {types.length > 0 && (
            <p className="rounded-xl border border-hairline bg-panel2/50 px-3 py-2 text-[13px] leading-relaxed text-dim">
              {t.records.typeScope}
            </p>
          )}

          <div>
            <Tabs tabs={tabs} active={tab} accent="crimson" />

            <div className="mt-2.5 sm:mt-4">
              {teams && elite ? (
                <TeamRecordsTable
                  data={teams}
                  season={season}
                  region={scope}
                  sort={isRecordSort(query.sort) ? query.sort : 'npOpr'}
                  desc={dir !== 'asc'}
                  t={t}
                  locale={locale}
                  elite={elite}
                  basePath="/records"
                  keepQuery={keep}
                />
              ) : matches ? (
                <TopMatches
                  data={matches}
                  season={season}
                  sort={sort}
                  dir={dir}
                  region={scope}
                  locale={locale}
                  t={t}
                  keepQuery={keep}
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
