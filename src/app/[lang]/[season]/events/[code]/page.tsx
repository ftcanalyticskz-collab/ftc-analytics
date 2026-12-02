import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getEventPage } from '@/lib/event';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { isKnownSeason, seasonLabel } from '@/lib/seasons';
import { resolveTab, type TabSpec } from '@/lib/tabs';
import { PageHeader } from '@/components/PageHeader';
import { cookies } from 'next/headers';
import { EVENTS_COOKIE, parseEvents } from '@/lib/eventWatch';
import { FollowEventButton } from '@/components/FollowEventButton';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Tabs, TabPanel } from '@/components/Tabs';
import { MatchBoard } from '@/components/MatchBoard';
import { getEventRecordMarks, withEventBest } from '@/lib/recordMarks';
import { EventPredictor } from '@/lib/prediction';
import { ForecastBoard } from '@/components/ForecastBoard';
import { StatusBadge } from '@/components/StatusBadge';
import { EventAdvancement } from '@/components/EventAdvancement';
import { teamsAlreadyAdvanced } from '@/lib/advancedAlready';
import { eventAdvances } from '@/lib/eventTypes';
import { AllianceSimulator } from '@/components/AllianceSimulator';
import { CompareBoard } from '@/components/CompareBoard';
import { ComparePicker } from '@/components/ComparePicker';
import { getTeamPage } from '@/lib/team';
import { matchDialogLabels, scoutingLabels, simulatorLabels } from '@/lib/matchDialog';
import { EventScouting } from '@/components/EventScouting';
import { buildScouting } from '@/lib/scouting';
import { getEventPriorOpr } from '@/lib/priorOpr';
import type { PriorOpr } from '@/lib/opr';
import { getEventOverride, type EventOverride } from '@/lib/adminStore';
import { EventBracket } from '@/components/EventBracket';
import { buildBracket } from '@/lib/bracket';
import { EventAwards } from '@/components/EventAwards';
import { EventRecapPanel } from '@/components/EventRecapPanel';
import { TeamAvatar } from '@/components/TeamAvatar';
import { Badge, Empty, Panel, cx, fmt, recordText } from '@/components/ui';
import type { MatchRecord } from '@/lib/types';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;

interface PageProps {
  params: Promise<{ lang: string; season: string; code: string }>;
  searchParams: Promise<{ tab?: string; teams?: string; recap?: string; view?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { season, code } = await params;
  const page = await getEventPage(Number.parseInt(season, 10), code);
  return { title: page?.event.name ?? code };
}

/**
 * Event page.
 *
 * The tab set depends on the event's status. An upcoming event has no matches,
 * no standings and no awards, so offering those tabs would lead to three empty
 * tables; it shows the registered teams and the schedule instead.
 */
export default async function EventPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam, code } = await params;
  const query = await searchParams;

  const season = Number.parseInt(seasonParam, 10);
  // Reject a season the providers do not carry before spending a request on it.
  if (!Number.isFinite(season) || !isKnownSeason(season)) notFound();

  const [{ t, lang }, page, seasonMarks] = await Promise.all([
    getShellContext(season, isLang(routeLang) ? routeLang : undefined),
    getEventPage(season, code),
    // Whether any season record was set here, so the match list can say so.
    getEventRecordMarks(season, code),
  ]);
  if (!page) notFound();

  const { event, teams, matches, awards, alliances, statistics } = page;

  /**
   * Лучший счёт этого турнира -- пометкой на самом матче.
   *
   * Цифра стояла в сводке сверху, а в списке из пятидесяти матчей тот
   * самый матч выглядел как все остальные, и его искали глазами.
   */
  const bestMatch = statistics.highestScore
    ? matches.find((entry) => entry.key === statistics.highestScore?.matchKey) ?? null
    : null;
  const marks = withEventBest(seasonMarks, bestMatch);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const hasResults = statistics.matchesPlayed > 0;
  const hasSchedule = matches.length > 0;
  const upcoming = event.activity === 'upcoming';

  const statusLabels = { live: t.landing.live, upcoming: t.landing.upcomingTag, completed: t.landing.done };

  /**
   * Разбор турнира открыт или нет -- в адресе, как и вкладка.
   *
   * Так на него можно дать ссылку, и так он переживает возврат назад: оба
   * свойства у состояния, спрятанного в компоненте, пропали бы.
   */
  const showRecap = query.recap === '1';
  const recapQuery = new URLSearchParams();
  if (typeof query.tab === 'string') recapQuery.set('tab', query.tab);
  if (!showRecap) recapQuery.set('recap', '1');

  const quals = matches.filter((match) => match.level === 'qualification');
  const playoffs = matches.filter((match) => match.level !== 'qualification');

  /**
   * Сетка плей-офф.
   *
   * Строится, только если известны номера альянсов: без них это был бы тот же
   * список матчей, что и во вкладке рядом, но с выдуманным деревом.
   */
  const bracket = buildBracket(matches, alliances);

  // Only worth offering while something is left to play.
  const upcomingCount = matches.filter((match) => !match.played).length;

  /**
   * Сначала то, что на турнире произошло, потом состав, потом инструменты.
   *
   * «Скаутинг» стоит перед симулятором: состав -- это то, с чего скаутинг
   * начинается, и единственное, что есть на турнире, который ещё не начался.
   * Он же оказывается открытым по умолчанию, когда расписания ещё нет:
   * `resolveTab` берёт первую доступную вкладку.
   */
  /** Турниры, отмеченные в этом браузере: звезда должна знать своё состояние. */
  const saved = parseEvents((await cookies()).get(EVENTS_COOKIE)?.value);

  /**
   * Порядок вкладок: сперва итог турнира, потом его ход, потом счёт
   * поверх него.
   *
   * Таблица рангов идёт первой ещё и потому, что `resolveTab` открывает
   * первую доступную: у сыгранного турнира это ранги, у предстоящего --
   * расписание квалификации, то есть ровно то, что в этот момент есть.
   */
  const tabs: TabSpec[] = [
    { id: 'rankings', label: t.tabs.rankings, icon: 'bars', available: hasResults, count: teams.length || null },
    { id: 'matches', label: t.predict.tabQual, icon: 'flag', available: hasSchedule, count: quals.length || null },
    { id: 'playoff', label: t.predict.tabPlayoff, icon: 'trophy', available: playoffs.length > 0, count: playoffs.length || null },
    { id: 'bracket', label: t.bracket.tab, icon: 'bracket', available: bracket !== null, count: bracket?.matches.length ?? null },
    { id: 'teams', label: t.tabs.scouting, icon: 'search', count: teams.length || null },
    { id: 'awards', label: t.tabs.awards, icon: 'trophy', available: awards.length > 0, count: awards.length || null },
    /**
     * «Дальше» открывается и без наград.
     *
     * Очередь мануала без них не строится, но таблица очков -- строится: место
     * в квалификации и плей-офф уже есть, и после финала это первое, что
     * хочется увидеть, не дожидаясь публикации судейских наград.
     *
     * Вкладки «Insights» здесь больше нет. Её плитки повторяли статистику над
     * таблицей, а то, чего в ней не было -- доли фаз и крайние матчи, --
     * переехало в разбор турнира, к остальным его итогам: это характеристика
     * турнира, а не отдельный раздел сайта.
     */
    {
      id: 'advance',
      label: t.advance.tab,
      icon: 'rise',
      // Со скримиджа никто никуда не проходит -- показывать там нечего.
      available: eventAdvances(event.type) && (awards.length > 0 || hasResults),
    },
    /**
     * Симулятор и сравнение -- одна вкладка.
     *
     * Это два вида одной работы: перед выбором альянсов смотрят, кто с кем
     * сильнее, и кто из двоих лучше. Разведённые по разным вкладкам, они
     * делили ряд пополам и заставляли переключаться туда-сюда прямо во время
     * выбора. Внутри -- переключатель, он же помнит выбранные команды.
     */
    { id: 'tools', label: t.event.toolsTab, icon: 'sliders' },
    {
      id: 'predictions',
      label: t.predict.tab,
      icon: 'crystal',
      available: hasSchedule,
      count: upcomingCount || null,
    },
  ];
  /**
   * Старые адреса `?tab=simulator` и `?tab=compare` ведут в объединённую
   * вкладку, на свою половину: ссылки на них уже разошлись по переписке, и
   * ронять их в первую попавшуюся вкладку было бы хуже, чем перенаправить.
   */
  const requestedTab =
    query.tab === 'simulator' || query.tab === 'compare' ? 'tools' : query.tab;
  const tab = resolveTab(requestedTab, tabs);

  /** Какая половина объединённой вкладки открыта. */
  const toolView: 'alliance' | 'compare' =
    query.view === 'compare' || query.tab === 'compare' ? 'compare' : 'alliance';

  /**
   * Команды для сравнения -- из адреса, и только когда вкладка открыта.
   *
   * Четыре профиля -- это четыре запроса к провайдеру, и делать их на каждом
   * открытии турнира ради вкладки, в которую чаще всего не заходят, незачем.
   */
  const compareNumbers =
    tab === 'tools' && toolView === 'compare'
      ? (query.teams ?? '')
          .split(',')
          .map((part) => Number.parseInt(part.trim(), 10))
          .filter((value) => Number.isInteger(value) && value > 0 && value < 100000)
          .filter((value, index, all) => all.indexOf(value) === index)
          .slice(0, 4)
      : [];

  /**
   * Скаутинг считается только на своей вкладке.
   *
   * OPR «до турнира» -- отдельный запрос к провайдеру, и делать его на каждом
   * открытии страницы ради вкладки, в которую заходят перед выбором альянсов,
   * незачем. Остальные три таблицы считаются из того, что уже загружено.
   */
  /**
   * Тот же запрос нужен и прогнозам: до первого матча OPR на турнире ещё
   * не существует, и считать можно только по тому, с чем команды приехали.
   */
  /**
   * То, что ввёл человек в админке: ссылка на трансляцию и карточки.
   *
   * Ни того ни другого провайдеры не отдают надёжно: трансляцию чаще объявляют
   * в чате, чем заводят в FTC Events, а карточки не публикуются вовсе.
   */
  const override: EventOverride = await getEventOverride(code).catch(() => ({}));

  const priorOpr =
    tab === 'teams' || tab === 'predictions'
      ? await getEventPriorOpr(season, code).catch(() => new Map<number, PriorOpr>())
      : null;

  const scouting =
    tab === 'teams'
      ? buildScouting({
          teams,
          matches,
          alliances,
          prior: priorOpr ?? new Map<number, PriorOpr>(),
        })
      : null;

  const compareTeams = (
    await Promise.all(compareNumbers.map((number) => getTeamPage(number, season).catch(() => null)))
  ).filter((page): page is NonNullable<typeof page> => page !== null);

  /** Админская ссылка сильнее: её ставил тот, кто ведёт турнир. */
  const liveStream = override.stream || event.liveStream;

  const place = [event.venue, [event.city, event.state, event.country].filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(' · ');

  const dates = event.startDate
    ? `${new Date(`${event.startDate}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}${
        event.endDate && event.endDate !== event.startDate
          ? ` – ${new Date(`${event.endDate}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`
          : ''
      }`
    : '--';

  /**
   * Сколько мест турниру выделено.
   *
   * Четыре -- обычная квота отборочного; точное число зависит от региона, и
   * провайдер его не публикует. Вынесено в константу, чтобы тот же счёт шёл и
   * в расчёт прошлых турниров.
   */
  const ADVANCE_SLOTS = override.slots ?? 4;

  const alreadyAdvanced = await teamsAlreadyAdvanced(
    season,
    { code: event.code, start: event.startDate, state: event.state, country: event.country },
    ADVANCE_SLOTS,
  );


  return (
    <main className="px-3 py-5 sm:px-5">
      <Breadcrumbs
        items={[{ label: t.nav.events, href: `/${event.season}/events` }, { label: event.name }]}
      />

      <PageHeader
        eyebrow={
          <>
            <Badge tone="scarlet">{seasonLabel(event.season)}</Badge>
            <StatusBadge
              status={event.activity}
              labels={statusLabels}
              stream={liveStream}
              streamLabels={{
                watch: t.events.streamWatch,
                missing: t.events.streamMissing,
                missingBody: t.events.streamMissingBody,
                close: t.media.close,
              }}
            />
            <span className="chip">{event.code}</span>

            {/* Рекорд счёта турнира -- в шапке, а не только в разборе под
                кнопкой: это первое, что спрашивают о прошедшем турнире.
                Без штрафов соперника -- так его считают в рекордах, и так
                же он стоит в разборе ниже, чтобы числа не разошлись. */}
            {statistics.highestScore && (
              <LocaleLink
                href={`/${season}/events/${code}/matches/${encodeURIComponent(statistics.highestScore.matchKey)}`}
                prefetch={false}
                className="chip border-crimson/40 text-crimsonText transition hover:bg-crimson/10"
                title={statistics.highestScore.label}
              >
                {t.event.highestScore}{' '}
                <span className="nums font-bold">{statistics.highestScore.pointsNoPenalty}</span>
              </LocaleLink>
            )}
          </>
        }
        title={event.name}
        subtitle={`${place || '--'} · ${dates}`}
        actions={
          <>
            <FollowEventButton
              code={event.code}
              following={saved.includes(event.code.toUpperCase())}
              followLabel={t.hub.followEvent}
              followingLabel={t.hub.followingEvent}
              failedLabel={t.hub.saveFailed}
            />

            {liveStream && (
              <a
                href={liveStream}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-[13px] font-bold uppercase tracking-[0.12em] text-crimsonText transition hover:bg-crimson/20"
              >
                {t.event.watchStream}
              </a>
            )}

            {/* Итоги -- на самой странице, а не файлом.
                Кнопка раньше сразу отдавала картинку: чтобы прочитать
                итоги, надо было скачать её и открыть в просмотрщике.
                Теперь она открывает разбор сверху, а картинка осталась
                ссылкой внутри него -- для тех, кому нужно переслать. */}
            {awards.length > 0 && (
              <LocaleLink
                href={`/${season}/events/${code}?${recapQuery.toString()}`}
                prefetch={false}
                scroll={false}
                className={cx(
                  'rounded-lg border px-3 py-2 text-[13px] font-bold uppercase tracking-[0.12em] transition',
                  showRecap
                    ? 'border-crimson bg-crimson text-white'
                    : 'border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
                )}
              >
                {t.event.recapPng}
              </LocaleLink>
            )}
          </>
        }
      />

      {upcoming && !hasSchedule && (
        <p className="mb-4 rounded-lg border border-sky/25 bg-sky/5 p-3 text-[13.5px] leading-relaxed text-sky">
          {t.tabs.notStarted}
        </p>
      )}

      {showRecap && awards.length > 0 && (
        <EventRecapPanel
          event={event}
          teams={teams}
          awards={awards}
          statistics={statistics}
          matches={matches}
          alliances={alliances}
          season={season}
          t={t}
        />
      )}

      <Tabs tabs={tabs} active={tab} accent="plasma" />

      {tab === 'matches' && (
        <TabPanel id="matches">
          <MatchBoard
            title={t.event.qualMatches}
            matches={quals}
            season={season}
            code={code}
            empty={t.event.noMatches}
            marks={marks}
            cards={override.cards}
            t={t}
          />
        </TabPanel>
      )}

      {tab === 'playoff' && (
        <TabPanel id="playoff">
          <MatchBoard
            title={t.event.playoffMatches}
            matches={playoffs}
            season={season}
            code={code}
            empty={t.event.noMatches}
            marks={marks}
            cards={override.cards}
            t={t}
          />
        </TabPanel>
      )}

      {tab === 'bracket' && bracket && (
        <TabPanel id="bracket">
          <EventBracket
            bracket={bracket}
            names={new Map(teams.map((row) => [row.teamNumber, row.name ?? null]))}
            season={season}
            code={event.code}
            t={t}
          />
        </TabPanel>
      )}

      {tab === 'advance' && (
        <TabPanel id="advance">
          <EventAdvancement
            awards={awards}
            rankedTeams={teams.map((row) => ({
              teamNumber: row.teamNumber,
              rank: row.rank,
              avgScore: row.avgScore,
            }))}
            alliances={alliances}
            matches={matches}
            names={new Map(teams.map((row) => [row.teamNumber, row.name ?? null]))}
            slots={ADVANCE_SLOTS}
            alreadyAdvanced={alreadyAdvanced}
            season={season}
            t={t}
          />
        </TabPanel>
      )}

      {tab === 'rankings' && (
        <TabPanel id="rankings">
          <Panel title={`${t.event.rankings} (${teams.length})`} bodyClassName="p-0">
            {teams.length === 0 ? (
              <Empty>{t.event.noRankings}</Empty>
            ) : (
              <div className="scroll-thin overflow-auto">
                {/* На телефоне ширины колонок задаёт разметка, а не самое
                    длинное название: шесть колонок по содержимому давали 428
                    точек на 326 доступных, и таблица уезжала вбок. Средний
                    счёт за матч здесь же -- единственное, без чего список
                    рангов читается, поэтому на узком экране он скрыт. */}
                <table className="w-full table-fixed text-left text-[12.5px] sm:table-auto sm:text-[13.5px]">
                  <thead className="sticky top-0 z-10 bg-panel2 text-dim">
                    <tr>
                      <th className="w-8 px-1.5 py-1.5 font-semibold sm:w-auto sm:px-3 sm:py-2">#</th>
                      <th className="px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2">{t.nav.teams}</th>
                      <th className="w-12 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">RP</th>
                      <th className="w-14 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">
                        {t.competitions.colRecord}
                      </th>
                      <th className="hidden px-1.5 py-1.5 text-right font-semibold sm:table-cell sm:px-3 sm:py-2">
                        {t.landing.colEarned}
                      </th>
                      <th className="w-12 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">OPR</th>
                      {/* Общий OPR говорит, сколько команда добавляет альянсу;
                          эти три -- откуда она это берёт. Робот с автономкой и
                          робот, который всё добирает руками, в одной цифре
                          выглядят одинаково. На телефоне скрыты: там и шести
                          колонок хватало впритык. */}
                      <th className="hidden px-1.5 py-1.5 text-right font-semibold md:table-cell sm:px-3 sm:py-2">
                        auOPR
                      </th>
                      <th className="hidden px-1.5 py-1.5 text-right font-semibold md:table-cell sm:px-3 sm:py-2">
                        teOPR
                      </th>
                      <th className="hidden px-1.5 py-1.5 text-right font-semibold lg:table-cell sm:px-3 sm:py-2">
                        egOPR
                      </th>
                      <th className="hidden px-1.5 py-1.5 text-right font-semibold lg:table-cell sm:px-3 sm:py-2">
                        MAX
                      </th>
                    </tr>
                  </thead>
                  <tbody className="nums divide-y divide-hairline">
                    {teams.map((row) => (
                      <tr key={row.teamNumber} className="transition-colors hover:bg-panel2">
                        <td
                          className={cx(
                            'px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2',
                            (row.rank ?? 99) <= 4 ? 'text-blush' : 'text-dim',
                          )}
                        >
                          {row.rank ?? '--'}
                        </td>
                        <td className="px-1.5 py-1.5 sm:px-3 sm:py-2">
                          {/* Номер и название -- одной ссылкой: по названию
                              тоже переходят на команду, и оно обрезается, а не
                              растягивает колонку. */}
                          <LocaleLink
                            href={`/${season}/teams/${row.teamNumber}`}
                            className="flex min-w-0 items-center gap-1.5 font-semibold text-ink transition hover:text-crimsonText sm:gap-2"
                          >
                            <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                            <span className="shrink-0">{row.teamNumber}</span>
                            <span className="min-w-0 truncate font-normal text-muted">{row.name ?? ''}</span>
                          </LocaleLink>
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-ink sm:px-3 sm:py-2">
                          {fmt(row.rankingPoints, 2)}
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-1.5 text-right text-muted sm:px-3 sm:py-2">
                          {recordText({ wins: row.wins, losses: row.losses, ties: row.ties })}
                        </td>
                        <td className="hidden px-1.5 py-1.5 text-right text-muted sm:table-cell sm:px-3 sm:py-2">
                          {fmt(row.avgScore, 0)}
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-crimsonText sm:px-3 sm:py-2">{fmt(row.opr, 1)}</td>
                        <td className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                          {fmt(row.autoOpr, 1)}
                        </td>
                        <td className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                          {fmt(row.teleOpr, 1)}
                        </td>
                        <td className="hidden px-1.5 py-1.5 text-right text-muted lg:table-cell sm:px-3 sm:py-2">
                          {fmt(row.endgameOpr, 1)}
                        </td>
                        <td className="hidden px-1.5 py-1.5 text-right text-ink lg:table-cell sm:px-3 sm:py-2">
                          {fmt(row.maxScore, 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </TabPanel>
      )}

      {tab === 'awards' && (
        <TabPanel id="awards">
          <EventAwards
            awards={awards}
            names={new Map(teams.map((team) => [team.teamNumber, team.name]))}
            season={season}
            lang={lang}
            t={t}
          />
        </TabPanel>
      )}

      {/* Прогнозы на матчи, которые ещё не сыграли.
          Панели здесь не было вовсе: вкладка числилась в списке, открывалась
          и показывала пустую страницу. `ForecastBoard` сам различает «нет
          расписания» и «все матчи сыграны», так что сыгранный турнир отвечает
          словами, а не пустотой. */}
      {tab === 'predictions' && (
        <TabPanel id="predictions">
          <ForecastBoard
            matches={matches}
            predictor={new EventPredictor(teams, matches, priorOpr ?? undefined)}
            season={season}
            code={event.code}
            t={t}
          />
        </TabPanel>
      )}

      {tab === 'tools' && (
        <TabPanel id="tools">
          <div className="mb-2.5 flex w-fit max-w-full gap-0.5 rounded-xl border border-hairline bg-panel2 p-0.5 sm:mb-4">
            {(
              [
                { id: 'alliance', label: t.predict.simTab },
                { id: 'compare', label: t.nav.compare },
              ] as const
            ).map((view) => (
              <LocaleLink
                key={view.id}
                href={`/${season}/events/${code}?tab=tools${view.id === 'compare' ? '&view=compare' : ''}`}
                scroll={false}
                className={cx(
                  'shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-bold transition sm:text-[14px]',
                  toolView === view.id
                    ? 'bg-crimsonDeep text-white'
                    : 'text-muted hover:bg-panel hover:text-ink',
                )}
              >
                {view.label}
              </LocaleLink>
            ))}
          </div>

          {toolView === 'alliance' && (
            <AllianceSimulator
            season={season}
            labels={simulatorLabels(t)}
            locale={locale}
            // Команды этого турнира, чтобы не набирать номера руками.
            eventTeams={teams.map((row) => ({
              number: row.teamNumber,
              name: row.name,
              country: row.country,
            }))}
              eventName={event.name}
            />
          )}

          {toolView === 'compare' && (
            <div className="space-y-2.5 sm:space-y-4">
            <Panel className="relative z-40" bodyClassName="py-2 sm:py-2.5">
              <ComparePicker
                season={season}
                // Сравнение на турнире -- про его участников.
                eventTeams={teams.map((row) => ({ number: row.teamNumber, name: row.name }))}
                chosen={compareTeams.map((page) => ({
                  number: page.profile.number,
                  name: page.profile.name,
                }))}
                max={4}
                labels={{
                  add: t.compare.add,
                  remove: t.compare.remove,
                  placeholder: t.compare.placeholder,
                  full: t.compare.full.replace('{max}', '4'),
                }}
              />
            </Panel>

            {compareTeams.length === 0 ? (
              <Panel>
                <Empty>{t.compare.empty}</Empty>
              </Panel>
            ) : (
              <CompareBoard teams={compareTeams} season={season} locale={locale} t={t} />
            )}
            </div>
          )}
        </TabPanel>
      )}

      {tab === 'teams' && scouting && (
        <TabPanel id="teams">
          {teams.length === 0 ? (
            <Panel>
              <Empty>{t.event.noTeams}</Empty>
            </Panel>
          ) : (
            <EventScouting
              data={scouting}
              season={season}
              code={event.code}
              labels={scoutingLabels(t)}
              dialogLabels={matchDialogLabels(t)}
            />
          )}
        </TabPanel>
      )}
    </main>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'crimson' }) {
  return (
    <div className="panel p-3.5">
      <div className="label">{label}</div>
      <div className={cx('nums mt-0.5 text-2xl font-bold tracking-tight', tone === 'crimson' ? 'text-crimsonText' : 'text-ink')}>
        {value}
      </div>
      {note && <div className="truncate text-[13px] text-muted">{note}</div>}
    </div>
  );
}

