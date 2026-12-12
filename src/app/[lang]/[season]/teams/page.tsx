import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang, fill } from '@/lib/i18n';
import { getRegions, getTeamRecords, isRecordSort } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { getEliteHistory } from '@/lib/eliteTeams';
import { getTickets, ALL_REGIONS } from '@/lib/tickets';
import { getRegisteredTeams } from '@/lib/registeredTeams';
import { getRegionSummary } from '@/lib/regionSummary';
import { seasonLabel } from '@/lib/seasons';
import { groupRegions } from '@/lib/regions';
import { PageHeader } from '@/components/PageHeader';
import { RegionCascade } from '@/components/RegionCascade';
import { MetricSwitch } from '@/components/MetricSwitch';
import { TeamRecordsTable } from '@/components/TeamRecordsTable';
import { EmptyState, EmptyAction } from '@/components/EmptyState';
import { Badge, Panel, cx, pct } from '@/components/ui';
import { NavIcon, type NavIconName } from '@/components/shell/NavIcon';

/**
 * Рейтинг считается из сезонного хранилища, которое обновляет только дневной
 * скан -- живым матчам он не подчиняется, так что пять минут в кэше, как у
 * других агрегатов сезона, безопаснее для квоты базы, чем 15 секунд.
 */
export const revalidate = 300;
export const metadata: Metadata = { title: 'Team Rating' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{
    season?: string;
    q?: string;
    page?: string;
    sort?: string;
    dir?: string;
    region?: string;
  }>;
}

export default async function TeamsPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);

  const region = query.region ?? 'All';
  const page = Number.parseInt(query.page ?? '1', 10);
  const current = Number.isFinite(page) ? page : 1;

  const sort = isRecordSort(query.sort) ? query.sort : 'npOpr';
  const desc = query.dir !== 'asc';

  const [records, regions, counts, summary, eliteHistory, worldsTickets] = await Promise.all([
    getTeamRecords({ season, page: current, sort, desc, region }),
    getRegions(),
    // So each country says how many teams it has rather than only its name,
    // and so the list holds only countries this table can actually show.
    getRegionCounts(season),
    // The figures above the table: best out of how many, and of what field.
    getRegionSummary(season, region),
    // Who reached Worlds and the premier events, as a set to check numbers
    // against: two requests for the season rather than one per row.
    getEliteHistory(season),
    // The published roster lags behind the result: a team secures its slot
    // by advancement points the day it wins, long before Worlds prints a
    // roster. The star has to mean "has a ticket", not "roster is out".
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

  /**
   * A region whose season has not started ranks nobody, and the table used to
   * say "not published yet" -- which reads as "no teams here". The registry
   * knows better: the teams exist, they simply have no results, so they are
   * listed with every figure blank.
   */
  const registered =
    records.rows.length === 0 && region !== 'All' ? await getRegisteredTeams(region, season) : [];

  const data =
    registered.length > 0
      ? {
          ...records,
          rows: registered.slice(0, records.pageSize),
          total: registered.length,
          pages: Math.max(1, Math.ceil(registered.length / records.pageSize)),
        }
      : records;

  /** No region filter and no event roster -- "world" and "here" are the same number. */
  const globalView = registered.length === 0 && region === 'All';

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<Badge>{seasonLabel(season)}</Badge>}
        title={t.nav.teamRating}
        subtitle={t.teams.subtitle}
      />

      <div className="space-y-4">
        {/* Чем смотрим, и сколько команд в это попало -- одной карточкой.
            Числа внизу относятся к фильтрам наверху, и разносить их по
            разным блокам значило заставлять связывать их глазами. */}
        <Panel bodyClassName="flex flex-col gap-2.5 p-0 py-2.5">
          <div className="px-2.5 sm:px-4">
            {/* Все фильтры одной строкой, слева направо, как «Country» и
                «State/Region» уже перетекают друг в друга: «Ranked by» и
                «Order» шли следом же, пока их не прижимало вправо через
                `ml-auto` -- это открывало разрыв в пустой середине строки,
                который ничего не разделял. `w-fit`: ряд не растягивается на
                всю карточку, так что на широком экране остаток -- просто
                спокойное поле карточки, а не вторая пустая половина строки
                управления. */}
            <div className="flex w-fit max-w-full flex-wrap items-center gap-x-5 gap-y-2.5">
              <RegionCascade
                groups={groupRegions(regions)}
                region={region}
                countryLabel={t.events.country}
                regionLabel={t.events.stateRegion}
                allCountries={t.events.allCountries}
                allRegions={t.events.allStates}
                counts={counts}
                countUnit={t.common.teamsUnit}
                locale={lang === 'ru' ? 'ru-RU' : 'en-US'}
              />
              {/* Which figure the ranking is by, beside the filters that say
                  which teams are in it: both decide what the table below is. */}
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

        {summary && (() => {
          // Столько плиток, сколько реально рисуется -- иначе пустая колонка
          // остаётся голой: долю и мировую плитку прячут при "All countries"
          // (доля чего, если "здесь" -- это весь мир?), а "активных в мире"
          // FIRST просто не публикует для этого сезона.
          const tileCount =
            1 + (!globalView ? 2 : 0) + (summary.activeWorld !== null ? 1 : 0) + (globalView ? 1 : 0);
          const gridColsClass = (
            {
              1: 'sm:grid-cols-1',
              2: 'sm:grid-cols-2',
              3: 'sm:grid-cols-3',
              4: 'sm:grid-cols-4',
              5: 'sm:grid-cols-5',
            } as const
          )[tileCount as 1 | 2 | 3 | 4 | 5];

          return (
          <div
            className={cx(
              'grid grid-cols-3 gap-1.5 border-t border-hairline px-2.5 pt-2.5 sm:gap-3 sm:px-4 sm:pt-3',
              gridColsClass,
            )}
          >
            <Stat
              icon="users"
              label={registered.length > 0 ? t.predict.sumRegistered : t.predict.sumTeamsHere}
              value={(registered.length > 0 ? registered.length : summary.ranked).toLocaleString(
                lang === 'ru' ? 'ru-RU' : 'en-US',
              )}
            />
            {/* Доля чего, если "здесь" уже и есть весь мир? При "All
                countries" плитка раньше всё равно рисовалась, с прочерком
                вместо числа -- пустая плитка хуже, чем её отсутствие. */}
            {!globalView && summary.share !== null && (
              <Stat icon="chart" label={t.predict.sumShare} value={pct(summary.share, 1)} />
            )}
            {/* «Сколько команд в мировом рейтинге» -- то же число, что первая
                плитка, пока нет своего фильтра региона: показывать его рядом
                значит повторяться. Прежде это прятали только на телефоне;
                на широком экране плитка всё равно дублировала первую. */}
            {!globalView && (
              <div className="hidden sm:block [&>div]:h-full">
                <Stat
                  icon="globe"
                  label={t.predict.sumWorldRanked}
                  value={summary.rankedWorld.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')}
                />
              </div>
            )}

            {/* Числа «активных команд в мире» у FIRST нет -- плитки просто
                не будет, вместо прочерка или выдуманного числа. */}
            {summary.activeWorld !== null && (
              <Stat
                icon="calendar"
                label={t.predict.sumActiveWorld}
                value={summary.activeWorld.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')}
              />
            )}
            {/* Сколько команд уже держат билет на Worlds -- тот же набор,
                что даёт звёздочку в таблице ниже, просто итогом по сезону. */}
            {globalView && (
              <Stat
                icon="star"
                label={t.predict.sumWorldTeams}
                value={elite.now.worlds.size.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')}
              />
            )}
          </div>
          );
        })()}
        </Panel>

        {/* The ranking, and only the ranking. A Top Matches tab lived here for
            a while, copied from a site that has nowhere else to put it; this
            one has Season Records, so it was the same table in two places. */}
        {data.rows.length === 0 && region === 'All' ? (
          // A whole season with no ranked team yet -- its own has not started.
          // A dashed slot with a way out reads as "waiting for data", not as
          // the broken, empty page a lone "not published yet" left behind.
          <EmptyState
            icon="🌐"
            title={t.teams.emptyTitle}
            hint={fill(t.teams.emptyHint, { season: seasonLabel(season) })}
            className="py-20 sm:py-28"
            action={
              elite.previousSeason !== season ? (
                <EmptyAction href={`/${lang}/${elite.previousSeason}/teams`}>
                  {fill(t.teams.emptyAction, { season: seasonLabel(elite.previousSeason) })}
                </EmptyAction>
              ) : undefined
            }
          />
        ) : (
          <TeamRecordsTable
            data={data}
            season={season}
            region={region}
            sort={sort}
            desc={desc}
            t={t}
            locale={lang === 'ru' ? 'ru-RU' : 'en-US'}
            elite={elite}
          />
        )}
      </div>
    </main>
  );
}

/** One figure in the strip above the ranking. */
/**
 * One figure above the ranking.
 *
 * Kept short on purpose: these are context for the table, and every row of
 * height they take is a team you cannot see without scrolling.
 */
function Stat({ label, value, icon }: { label: string; value: string; icon?: NavIconName }) {
  return (
    // На телефоне плитки занимали четверть экрана каждая: подпись в две
    // строки и число размером с заголовок. Здесь они тише, на широком
    // экране остаются прежними.
    // `h-full` и столбец с распором: подпись «share of the ranked field»
    // переносится на вторую строку, и без этого её плитка была выше соседних,
    // а числа стояли на разной высоте.
    <div className="panel flex h-full items-center gap-2.5 px-2 py-1.5 sm:px-3 sm:py-2">
      {icon && (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-panel2 text-muted sm:size-9">
          <NavIcon name={icon} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="label leading-tight">{label}</div>
        <div
          className="nums mt-0.5 text-[15px] font-bold tracking-tight text-ink sm:text-xl"
        >
          {value}
        </div>
      </div>
    </div>
  );
}
