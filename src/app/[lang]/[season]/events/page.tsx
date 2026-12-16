import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { getSeasonEventPage, type EventTab, type SeasonEvent } from '@/lib/eventList';
import { getShellContext } from '@/lib/prefs.server';
import { resolveTab, type TabIconName, type TabSpec } from '@/lib/tabs';
import { fill, type Dict, isLang } from '@/lib/i18n';
import { countryCode } from '@/lib/flags';
import { cookies } from 'next/headers';
import { EVENTS_COOKIE, parseEvents } from '@/lib/eventWatch';
import { FollowEventButton } from '@/components/FollowEventButton';
import { getEventTeamCounts } from '@/lib/eventTeamCounts';
import { PageHeader } from '@/components/PageHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { Tabs, TabPanel } from '@/components/Tabs';
import { EventFilters } from '@/components/EventFilters';
import { EventSearch } from '@/components/EventSearch';
import { Flag } from '@/components/Flag';
import { WeekBadge } from '@/components/WeekBadge';
import { EventTypeBadge } from '@/components/EventTypeBadge';
import { EventLevelBadge } from '@/components/EventLevelBadge';
import { getEventStrength, type EventStrength } from '@/lib/eventStrength';
import { Empty, Panel } from '@/components/ui';
import { SeasonSelect } from '@/components/shell/SeasonSelect';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;
export const metadata: Metadata = { title: 'Events' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{
    season?: string;
    tab?: string;
    page?: string;
    country?: string;
    state?: string;
    type?: string;
    q?: string;
  }>;
}

function formatDate(iso: string | null, locale: string): string {
  if (!iso) return '--';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * The same date without the year, for the phone's narrow column.
 *
 * Every row on this page belongs to the season named at the top, so the year
 * repeated 50 times is the one part that can go.
 */
function formatDateShort(iso: string | null, locale: string): string {
  if (!iso) return '--';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export default async function EventsPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const filters = {
    country: query.country ?? '',
    state: query.state ?? '',
    type: query.type ?? '',
    q: query.q ?? '',
  };
  const page = Number.parseInt(query.page ?? '1', 10);

  /**
   * Every tab reads the same filtered season, so choosing a country scopes all
   * of them. They used to come from a season-wide overview, which is why
   * picking Canada still showed a live event in Michigan.
   */
  const counted = await getSeasonEventPage(season, { page: 1, filters, tab: 'all' });

  const labels: Record<EventTab, string> = {
    live: t.landing.liveEvents,
    upcoming: t.landing.upcoming,
    recent: t.landing.recentResults,
    championship: t.events.championship,
    all: t.events.allEvents,
  };
  const icons: Record<EventTab, TabIconName> = {
    // Live carries the state dot instead, so this is never read for it.
    live: 'calendar',
    upcoming: 'calendar',
    recent: 'clock',
    championship: 'trophy',
    all: 'calendarDays',
  };
  /** What each tab covers, said once under the row rather than guessed at. */
  const scopes: Record<EventTab, string> = {
    live: t.events.scopeLive,
    upcoming: t.events.scopeUpcoming,
    recent: t.events.scopeRecent,
    championship: t.events.scopeChampionship,
    all: t.events.scopeAll,
  };
  const tabs: TabSpec[] = (['live', 'upcoming', 'recent', 'championship', 'all'] as EventTab[]).map((key) => ({
    id: key,
    label: labels[key],
    count: counted.counts[key] || null,
    // Live is the one tab about this moment, so it carries the dot instead of
    // a glyph: green while something is running, struck through while nothing is.
    icon: key === 'live' ? undefined : icons[key],
    signal: key === 'live' ? (counted.counts.live > 0 ? 'on' : 'off') : undefined,
    // «Все турниры» на телефоне живут ссылкой в заголовке списка: пятая
    // вкладка не давала остальным четырём поместиться в строку.
    wideOnly: key === 'all',
  }));

  /**
   * With no tab asked for, land on the first one that has events in it: on a
   * weekday nothing is live, and an empty page is a poor answer to "what is
   * going on" when there are six events this month.
   */
  const tab = resolveTab(query.tab, tabs, { preferContent: true }) as EventTab;
  const data =
    tab === 'all' && (!Number.isFinite(page) || page <= 1)
      ? counted
      : await getSeasonEventPage(season, { page: Number.isFinite(page) ? page : 1, filters, tab });

  // How many teams each listed event has, for the #TEAMS column. Asked only
  // for the rows on screen, so the page does not wait on the whole season.
  const teamCounts = await getEventTeamCounts(season, data.rows.map((event) => event.code));

  /** Сила состава -- одной сводкой на сезон, из той же базы, что и рейтинг. */
  const strength = await getEventStrength(season);

  /** Турниры, отмеченные в этом браузере: звезда в строке знает своё состояние. */
  const saved = parseEvents((await cookies()).get(EVENTS_COOKIE)?.value);

  const emptyLabels: Record<EventTab, string> = {
    live: t.landing.noLiveEvents,
    upcoming: t.events.noneUpcoming,
    recent: t.events.noneRecent,
    championship: t.events.noneChampionship,
    all: t.landing.nothingScheduled,
  };

  const scope = filters.state || filters.country;

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />}
        title={t.nav.events}
        subtitle={`${counted.counts.all.toLocaleString(locale)} ${t.landing.eventsSub}`}
      />

      {/* Поиск -- первым на странице, над счётчиками сезона и вкладками:
          искать конкретный турнир приходят чаще, чем перебирать счётчики. */}
      <div className="mb-4">
        <EventSearch
          initial={filters.q}
          placeholder={t.events.searchPlaceholder}
          clearLabel={t.events.searchClear}
        />
      </div>

      {/* Счётчики сезона строкой. Состояния берутся по всему сезону, а не по
          окну вкладок: «сыгранные» плюс «впереди» плюс «идут сейчас» должны
          давать ровно столько, сколько стоит в «всего». */}
      <div className="mb-4 hidden gap-2 sm:grid sm:grid-cols-3 lg:grid-cols-5">
        {[
          { key: 'all', value: counted.counts.all, label: t.events.allEvents },
          { key: 'live', value: counted.counts.live, label: t.landing.liveEvents },
          { key: 'completed', value: counted.seasonCounts.completed, label: t.events.scopeCompleted },
          { key: 'future', value: counted.seasonCounts.future, label: t.events.scopeFuture },
          { key: 'championship', value: counted.counts.championship, label: t.events.championship },
        ].map((tile) => (
          <div key={tile.key} className="min-w-0 rounded-xl border border-hairline bg-panel px-3 py-2.5">
            <div className="nums text-[22px] font-black leading-none tracking-tight text-crimsonText">
              {tile.value.toLocaleString(locale)}
            </div>
            {/* Подпись под числом, а не рядом: «Championship» и «Completed»
                в строку не помещаются и обрезаются многоточием. */}
            <div className="mt-1 truncate text-[11.5px] uppercase tracking-wide text-muted">{tile.label}</div>
          </div>
        ))}
      </div>

      {/* Page-level filters sit above the tabs: they narrow the season, not
          whichever tab happens to be open. */}
      <Panel className="mb-4" bodyClassName="space-y-2.5 py-2.5 sm:space-y-3 sm:py-3">
        <EventFilters
          countries={data.countries}
          countryCounts={data.countryCounts}
          states={data.states}
          types={data.types}
          country={filters.country}
          state={filters.state}
          type={filters.type}
          locale={locale}
          t={t}
        />
      </Panel>

      <Tabs tabs={tabs} active={tab} accent="crimson" />

      <TabPanel id={tab}>
        <Panel
          title={labels[tab]}
          action={
            data.total > 0 ? (
              <span className="nums text-[13px] text-dim">
                {fill(t.teams.showing, {
                  from: (data.page - 1) * data.pageSize + 1,
                  to: (data.page - 1) * data.pageSize + data.rows.length,
                  total: data.total.toLocaleString(locale),
                })}
              </span>
            ) : null
          }
          bodyClassName="p-0"
        >
          {/* What this tab covers: a date window is not obvious from its name,
              and "Recent" meaning the last thirty days is worth stating. */}
          <p className="border-b border-hairline px-2 py-1.5 sm:px-3 sm:py-2 text-[13.5px] text-dim">{scopes[tab]}</p>

          {data.rows.length === 0 ? (
            <Empty>
              {/* Each tab is empty for its own reason, and naming the scope
                  matters too: "nothing running today" and "nothing running
                  today in Canada" are different facts. */}
              {scope
                ? fill(tab === 'live' ? t.events.noneLiveIn : t.events.noneIn, { place: scope })
                : emptyLabels[tab]}
            </Empty>
          ) : (
            <>
              <div className="scroll-thin overflow-auto">
                {/* Ширину колонки всегда задаёт разметка, а не самое длинное
                    название турнира -- иначе `truncate` у названия не
                    срабатывал, и таблица уезжала вбок внутри карточки,
                    утаскивая за край последнюю колонку (#TEAMS). Поэтому
                    `table-fixed` на всех размерах: у скрытых колонок своя
                    фиксированная ширина, а колонка события остаётся без
                    ширины и забирает всё, что осталось. */}
                <table className="w-full table-fixed text-left text-[13px] sm:text-[13.5px]">
                  <thead className="bg-panel2 text-dim">
                    <tr>
                      <th className="px-2 py-1.5 sm:px-3 sm:py-2 font-semibold">{t.teams.colEvent}</th>
                      <th className="hidden px-2 py-1.5 sm:w-24 sm:table-cell sm:px-3 sm:py-2 font-semibold">{t.events.eventType}</th>
                      <th className="hidden px-2 py-1.5 sm:w-24 sm:table-cell sm:px-3 sm:py-2 font-semibold">{t.events.ratingColumn}</th>
                      <th className="hidden px-2 py-1.5 sm:w-44 sm:table-cell sm:px-3 sm:py-2 font-semibold">{t.events.dateColumn}</th>
                      <th className="hidden px-2 py-1.5 md:w-36 md:table-cell sm:px-3 sm:py-2 font-semibold">{t.tabs.location}</th>
                      <th className="hidden px-2 py-1.5 text-right sm:w-16 sm:table-cell sm:px-3 sm:py-2 font-semibold">
                        #{t.tabs.teams.toUpperCase()}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {data.rows.map((event) => (
                      <EventRow
                        key={event.code}
                        event={event}
                        season={season}
                        locale={locale}
                        teams={teamCounts[event.code]}
                        strength={strength.get(event.code)}
                        saved={saved.includes(event.code.toUpperCase())}
                        t={t}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {data.pages > 1 && (
                <div className="flex items-center justify-center gap-3 border-t border-hairline px-3 py-3">
                  <PageLink
                    query={query}
                    season={season}
                    tab={tab}
                    page={data.page - 1}
                    disabled={data.page <= 1}
                    label={t.teams.prev}
                  >
                    ←
                  </PageLink>
                  <span className="nums text-[13.5px] text-muted">
                    {t.teams.page} <span className="font-bold text-ink">{data.page}</span> / {data.pages}
                  </span>
                  <PageLink
                    query={query}
                    season={season}
                    tab={tab}
                    page={data.page + 1}
                    disabled={data.page >= data.pages}
                    label={t.teams.next}
                  >
                    →
                  </PageLink>
                </div>
              )}
            </>
          )}
        </Panel>
      </TabPanel>
    </main>
  );
}

function EventRow({
  event,
  season,
  locale,
  teams,
  strength,
  saved,
  t,
}: {
  event: SeasonEvent;
  season: number;
  locale: string;
  teams: number | undefined;
  /** Сила состава -- пусто у турнира, который ещё не играли. */
  strength: EventStrength | undefined;
  /** Отмечен ли турнир в этом браузере. */
  saved: boolean;
  t: Dict;
}) {
  const code = countryCode(event.country);
  const labels = { live: t.landing.live, upcoming: t.landing.upcomingTag, completed: t.landing.done };
  const span =
    event.end && event.end !== event.start
      ? `${formatDate(event.start, locale)} – ${formatDate(event.end, locale)}`
      : formatDate(event.start, locale);
  const shortSpan =
    event.end && event.end !== event.start
      ? `${formatDateShort(event.start, locale)} – ${formatDateShort(event.end, locale)}`
      : formatDateShort(event.start, locale);

  return (
    <tr className="transition-colors hover:bg-panel2/60">
      <td className="px-2 py-1.5 sm:px-3 sm:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FollowEventButton
            code={event.code}
            following={saved}
            followLabel={t.hub.followEvent}
            followingLabel={t.hub.followingEvent}
            failedLabel={t.hub.saveFailed}
            compact
          />

          {/* Not inside the row's link -- it is a sibling of it -- so the
              badge can be a control that opens the broadcast. */}
          <StatusBadge
            status={event.activity}
            labels={labels}
            stream={event.stream}
            streamLabels={{
              watch: t.events.streamWatch,
              missing: t.events.streamMissing,
              missingBody: t.events.streamMissingBody,
              close: t.media.close,
            }}
          />
          <WeekBadge season={season} start={event.start} title={t.nav.week} />
          <LocaleLink
            href={`/${season}/events/${event.code}`}
            className="min-w-0 truncate font-semibold text-ink transition hover:text-crimsonText"
            title={event.name}
          >
            {event.name}
          </LocaleLink>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-dim md:hidden">
          <span className="min-w-0 truncate">
            {[event.city, event.country].filter(Boolean).join(', ') || event.code}
          </span>
          {/* Дата -- здесь же, а не колонкой.
              Своей колонкой она занимала сто двадцать точек из трёхсот
              семидесяти пяти, и таблица уезжала вбок вместе с названием. */}
          <span className="nums whitespace-nowrap sm:hidden">{shortSpan}</span>
        </div>
      </td>
      {/* Badge, not a sentence: the short code FIRST already prints on a
          schedule, colored by the event's own stake in the season instead
          of a separate ten-tick bar next to it. */}
      <td className="hidden px-2 py-1.5 sm:px-3 sm:py-2 sm:table-cell">
        <EventTypeBadge type={event.type} />
      </td>
      {/* Сила состава -- своей колонкой, как тип: это ответ на другой
          вопрос (кто приехал, а не что это за турнир), и обоим тесно в
          одной ячейке. */}
      <td className="hidden px-2 py-1.5 sm:px-3 sm:py-2 sm:table-cell">
        <EventLevelBadge
          strength={strength}
          label={t.nav.fieldStrength}
          locale={locale}
          provisionalLabel={t.common.provisional}
        />
      </td>
      <td className="nums hidden overflow-hidden px-2 py-1.5 text-muted sm:table-cell sm:px-3 sm:py-2">
        <span className="block truncate whitespace-nowrap">{span}</span>
      </td>
      <td className="hidden overflow-hidden px-2 py-1.5 sm:px-3 sm:py-2 md:table-cell">
        <span className="flex min-w-0 items-center gap-2 text-muted">
          {code && <Flag code={code} title={event.country ?? ''} />}
          <span className="min-w-0 truncate">{[event.city, event.state].filter(Boolean).join(', ') || '--'}</span>
        </span>
      </td>
      <td className="nums hidden px-2 py-1.5 text-right text-muted sm:table-cell sm:px-3 sm:py-2">{teams ?? '--'}</td>
    </tr>
  );
}

function PageLink({
  query,
  season,
  tab,
  page,
  disabled,
  label,
  children,
}: {
  query: { country?: string; state?: string; type?: string };
  season: number;
  tab: EventTab;
  page: number;
  disabled: boolean;
  label: string;
  children: string;
}) {
  if (disabled) {
    return (
      <span aria-disabled className="rounded-lg border border-hairline px-3 py-1.5 text-[14px] text-dim opacity-40">
        {children}
      </span>
    );
  }

  const params = new URLSearchParams({ season: String(season), tab });
  if (query.country) params.set('country', query.country);
  if (query.state) params.set('state', query.state);
  if (query.type) params.set('type', query.type);
  if (page > 1) params.set('page', String(page));

  return (
    <LocaleLink
      href={`/events?${params.toString()}`}
      aria-label={label}
      className="rounded-lg border border-hairline px-3 py-1.5 text-[14px] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
    >
      {children}
    </LocaleLink>
  );
}
