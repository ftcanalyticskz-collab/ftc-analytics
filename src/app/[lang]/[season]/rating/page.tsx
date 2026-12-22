import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang, fill } from '@/lib/i18n';
import { getLandingOverview } from '@/lib/landing';
import { getTopMatches, isSortDir, isTopMatchSort } from '@/lib/topMatches';
import { getRegions, getTeamRecords, isRecordSort } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { getEliteHistory } from '@/lib/eliteTeams';
import { getTickets, ALL_REGIONS } from '@/lib/tickets';
import { TicketsTable } from '@/components/TicketsTable';
import { Flag } from '@/components/Flag';
import { countryCode } from '@/lib/flags';
import { getCountryRanking } from '@/lib/countryRank';
import { TeamAvatar } from '@/components/TeamAvatar';
import { eventCodesOfTypes, seasonEventTypes } from '@/lib/eventList';
import { parseTypes } from '@/lib/eventTypes';
import { seasonLabel } from '@/lib/seasons';
import { groupRegions } from '@/lib/regions';
import { PageHeader } from '@/components/PageHeader';
import { RegionCascade } from '@/components/RegionCascade';
import { MetricSwitch } from '@/components/MetricSwitch';
import { TeamRecordsTable } from '@/components/TeamRecordsTable';
import { TopMatches } from '@/components/TopMatches';
import { RecordCard } from '@/components/RecordCard';
import { RecordPicker } from '@/components/RecordPicker';
import { RecordTypePicker } from '@/components/RecordTypePicker';
import { recordLabel } from '@/lib/recordLabel';
import { EmptyState, EmptyAction } from '@/components/EmptyState';
import { Tabs } from '@/components/Tabs';
import type { TabSpec } from '@/lib/tabs';
import { Panel, fmt } from '@/components/ui';
import { LocaleLink } from '@/components/LocaleLink';
import { SeasonSelect } from '@/components/shell/SeasonSelect';

/**
 * Один «Рейтинг» вместо трёх разных страниц.
 *
 * Team Rating, Season Records и билеты дальше отвечали на формы одного
 * вопроса -- кто сильнее и кто уже прошёл -- и жили на разных адресах с
 * повторяющимся фильтром страны/региона наверху. Здесь это одна страница с
 * общим фильтром и вкладками: переключение вкладки не теряет ни фильтр, ни
 * разобранные выше данные страницы.
 *
 * Страны (глубина поля, не сила) по-прежнему считает `/countries` отдельно --
 * другой вопрос, другой набор колонок, вкладкой здесь не прижился.
 */
export const revalidate = 300;
export const metadata: Metadata = { title: 'Rating' };

const TABS = ['team', 'matches', 'nationals', 'worlds'] as const;
type RatingTab = (typeof TABS)[number];

function isTab(value: string | undefined): value is RatingTab {
  return !!value && (TABS as readonly string[]).includes(value);
}

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{
    tab?: string;
    region?: string;
    sort?: string;
    dir?: string;
    page?: string;
    type?: string;
    record?: string;
  }>;
}

export default async function RatingPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const tab: RatingTab = isTab(query.tab) ? query.tab : 'team';
  const region = query.region ?? 'All';
  const page = Number.parseInt(query.page ?? '1', 10);
  const current = Number.isFinite(page) ? page : 1;
  const keep: Record<string, string> = { tab };

  const tabs: TabSpec[] = [
    { id: 'team', label: t.nav.ratingTabTeam, icon: 'bars' },
    { id: 'matches', label: t.nav.ratingTabMatches, icon: 'bolt' },
    { id: 'nationals', label: t.tickets.tabNationals, icon: 'flag' },
    { id: 'worlds', label: t.tickets.tabWorlds, icon: 'trophy' },
  ];

  const regions = await getRegions();

  if (tab === 'team') {
    const sort = isRecordSort(query.sort) ? query.sort : 'npOpr';
    const desc = query.dir !== 'asc';

    const [records, counts, eliteHistory, worldsTickets] = await Promise.all([
      getTeamRecords({ season, page: current, sort, desc, region }),
      getRegionCounts(season),
      getEliteHistory(season),
      getTickets(season, ALL_REGIONS, 'worlds'),
    ]);

    const elite = {
      ...eliteHistory,
      now: {
        ...eliteHistory.now,
        worlds: new Set([
          ...eliteHistory.now.worlds,
          ...worldsTickets.rows.flatMap((row) => (row.teamNumber !== null ? [row.teamNumber] : [])),
        ]),
      },
    };

    return (
      <main className="px-3 py-5 sm:px-5">
        <PageHeader eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />} title={t.nav.rating} subtitle={t.teams.subtitle} />

        <div className="space-y-4">
          {/**
           * Фильтры -- панель инструментов, а не карточка.
           *
           * Раньше ряд лежал в Panel: рамка с фоном, внутри неё рамки групп, а
           * внутри них пилюли -- три вложенных серых прямоугольника подряд, и
           * ни один из них ничего не значил. Снаружи осталась одна линия,
           * отделяющая выбор от таблицы, и вложенность стала на уровень
           * меньше.
           */}
          <div className="border-b border-hairline pb-3">
            <div className="flex max-w-full flex-wrap items-center gap-x-5 gap-y-2.5">
                <RegionCascade
                  groups={groupRegions(regions)}
                  region={region}
                  countryLabel={t.events.country}
                  regionLabel={t.events.stateRegion}
                  allCountries={t.events.allCountries}
                  allRegions={t.events.allStates}
                  counts={counts}
                  countUnit={t.common.teamsUnit}
                  locale={locale}
                />
                <MetricSwitch
                  sort={sort}
                  desc={desc}
                  label={t.nav.rankedBy}
                  orderLabel={t.nav.order}
                  bestLabel={t.records.best}
                  worstLabel={t.records.worst}
                />
            </div>
          </div>

          <Tabs tabs={tabs} active={tab} accent="crimson" size="lg" />

          {records.rows.length === 0 && region === 'All' ? (
            /**
             * Пусто бывает по двум разным причинам, и говорить о них одно и
             * то же нельзя: «сезон только начался» на живой базе с шестью
             * тысячами команд -- неправда, и слышал её каждый, кто зашёл в ту
             * секунду, когда база не ответила.
             */
            <EmptyState
              icon={records.unreachable ? '⚠️' : '🌐'}
              title={records.unreachable ? t.teams.downTitle : t.teams.emptyTitle}
              hint={
                records.unreachable
                  ? t.teams.downHint
                  : fill(t.teams.emptyHint, { season: seasonLabel(season) })
              }
              className="py-20 sm:py-28"
              action={
                !records.unreachable && eliteHistory.previousSeason !== season ? (
                  <EmptyAction href={`/${lang}/${eliteHistory.previousSeason}/rating`}>
                    {fill(t.teams.emptyAction, { season: seasonLabel(eliteHistory.previousSeason) })}
                  </EmptyAction>
                ) : undefined
              }
            />
          ) : (
            <TeamRecordsTable
              data={records}
              season={season}
              region={region}
              sort={sort}
              desc={desc}
              t={t}
              locale={locale}
              elite={elite}
              basePath={`/${season}/rating`}
              keepQuery={keep}
            />
          )}
        </div>
      </main>
    );
  }

  if (tab === 'matches') {
    const sort = isTopMatchSort(query.sort) ? query.sort : 'np';
    const dir = isSortDir(query.dir) ? query.dir : 'desc';
    const types = parseTypes(query.type);

    // The event codes have to be in hand before the records are asked for:
    // the type filter is the list of codes, and passing `null` here was what
    // made picking a type on this tab change nothing at all.
    const codes = await eventCodesOfTypes(season, types);

    const [overview, eventTypes, matches, regionCounts] = await Promise.all([
      getLandingOverview(season),
      seasonEventTypes(season),
      getTopMatches({ season, page: current, sort, region, dir, codes }),
      getRegionCounts(season),
    ]);

    const headlineKey = overview.records.some((record) => record.key === query.record) ? query.record! : 'np';
    const headline = overview.records.find((record) => record.key === headlineKey) ?? null;
    const matchesKeep = { ...keep, ...(query.type ? { type: query.type } : {}) };

    return (
      <main className="px-3 py-5 sm:px-5">
        <PageHeader eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />} title={t.nav.rating} subtitle={t.landing.recordsIntro} />

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline pb-3">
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
          </div>

          <Tabs tabs={tabs} active={tab} accent="crimson" size="lg" />

          {!overview.worldwide && region === 'All' && (
            <p className="rounded-xl border border-flare/35 bg-flare/10 px-3 py-2 text-[13px] leading-relaxed text-flare">
              {t.records.regionalOnly}
            </p>
          )}

          {headline && region === 'All' && <RecordCard record={headline} season={season} locale={locale} t={t} />}

          {types.length > 0 && (
            <p className="rounded-xl border border-hairline bg-panel2/50 px-3 py-2 text-[13px] leading-relaxed text-dim">
              {t.records.typeScope}
            </p>
          )}

          <TopMatches
            data={matches}
            season={season}
            sort={sort}
            dir={dir}
            region={region}
            locale={locale}
            t={t}
            keepQuery={matchesKeep}
            basePath={`/${season}/rating`}
          />
        </div>
      </main>
    );
  }

  // tab === 'nationals' || tab === 'worlds'
  const stage = tab;
  const regionCounts = await getRegionCounts(season);
  /**
   * Без выбранной страны этап «в Хьюстон» показывает весь мир -- турниры
   * идут по общему календарю, у каждого региона своя квота. Этап «на
   * национальный» ведёт через тысячи локальных отборов, и общий список там
   * бессмыслен: только там и остаётся просьба выбрать страну.
   */
  const chosen = region !== ALL_REGIONS || stage === 'worlds';
  const tickets = chosen ? await getTickets(season, region, stage) : null;
  const bestByCountry = chosen ? null : new Map((await getCountryRanking(season)).rows.map((row) => [row.country, row.best]));

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />} title={t.nav.rating} subtitle={t.tickets.subtitle} />

      <div className="space-y-4">
        {/* Та же панель инструментов, что и на вкладке Top Teams: Panel здесь
            рисовал карточку вокруг двух выпадающих списков, и выбор региона
            выглядел содержимым страницы, а не её фильтром. */}
        <div className="border-b border-hairline pb-3">
          <div className="flex max-w-full flex-wrap items-center gap-x-5 gap-y-2.5">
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
          </div>
        </div>

        <Tabs tabs={tabs} active={tab} accent="crimson" size="lg" />

        {!chosen || !tickets ? (
          <Panel bodyClassName="p-0">
            <div className="flex items-center gap-2.5 px-3 pb-2 pt-3">
              <p className="min-w-0 flex-1 text-[12.5px] text-muted">{t.tickets.pickRegion}</p>
              <span className="hidden shrink-0 text-[11px] font-bold uppercase tracking-wide text-dim sm:inline">
                {t.countries.colRanked}
              </span>
              <span className="hidden w-[11.5rem] shrink-0 text-[11px] font-bold uppercase tracking-wide text-dim sm:inline">
                {t.countries.colBest}
              </span>
            </div>
            <ol className="divide-y divide-hairline">
              {groupRegions(regions)
                // shortcut: США и Канада сюда не попадают -- у них место
                // разыгрывают штаты и провинции, и единого кода у страны нет.
                .filter((group) => group.subdivisions.length === 0)
                .map((group) => ({ group, teams: regionCounts[group.code] ?? 0 }))
                .sort((a, b) => b.teams - a.teams || a.group.country.localeCompare(b.group.country))
                .map(({ group, teams }, index) => {
                  const best = bestByCountry?.get(group.country) ?? null;
                  return (
                    <li key={group.code}>
                      <LocaleLink
                        href={`/${season}/rating?region=${group.code}&tab=${stage}`}
                        className="flex items-center gap-2.5 px-3 py-2 transition hover:bg-panel2/60"
                      >
                        <span className="nums w-4 shrink-0 text-right text-[12px] font-bold text-dim">
                          {index + 1}
                        </span>
                        {countryCode(group.country) && (
                          <Flag code={countryCode(group.country)!} title={group.country} size="sm" />
                        )}
                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
                          {group.country}
                        </span>
                        <span className="nums shrink-0 text-[12px] font-bold text-dim">{teams}</span>

                        {/* Слот под топ-команду занят всегда, пустой он или нет --
                            иначе строка без неё (нет npOPR пока) подтягивает
                            счётчик к себе, и колонка справа гуляет по строкам. */}
                        <span className="flex w-[11.5rem] shrink-0 items-center gap-1.5 border-l border-hairline pl-2.5">
                          {best ? (
                            <>
                              <TeamAvatar teamNumber={best.teamNumber} season={season} size={20} />
                              <span className="nums shrink-0 text-[12.5px] font-bold text-ink">{best.teamNumber}</span>
                              <span className="hidden min-w-0 truncate text-[12px] text-muted sm:inline">
                                {best.name ?? ''}
                              </span>
                              <span className="nums ml-auto shrink-0 text-[12px] font-semibold text-crimsonText">
                                {fmt(best.npOpr, 1)}
                              </span>
                            </>
                          ) : (
                            <span className="text-[12px] text-dim">—</span>
                          )}
                        </span>
                      </LocaleLink>
                    </li>
                  );
                })}
            </ol>
          </Panel>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="nums text-2xl font-extrabold tracking-tight text-crimsonText sm:text-[28px]">
                {tickets.secured.toLocaleString(locale)}
                <span className="text-dim">/{tickets.slots.toLocaleString(locale)}</span>
              </span>
              <span className="text-[13px] font-semibold text-dim">{t.tickets.sumSecured}</span>

              {stage === 'worlds' && tickets.houston !== null && (
                <span className="ml-auto text-[12.5px] text-muted">
                  {t.tickets.sumHouston}: <span className="nums font-bold text-ink">{tickets.houston}</span>
                </span>
              )}
            </div>

            {tickets.slots > 0 && (
              <div className="h-1 overflow-hidden rounded-full bg-panel2" role="presentation">
                <div
                  className="h-full rounded-full bg-crimson transition-all"
                  style={{ width: `${Math.round((tickets.secured / tickets.slots) * 100)}%` }}
                />
              </div>
            )}

            <p className="text-[12.5px] leading-relaxed text-muted">
              {stage === 'worlds' ? t.tickets.scopeWorlds : t.tickets.scopeNationals}
            </p>

            <TicketsTable rows={tickets.rows} season={season} locale={locale} t={t} />
          </>
        )}
      </div>
    </main>
  );
}
