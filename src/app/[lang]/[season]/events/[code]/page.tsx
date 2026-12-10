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
import { getOfficialAdvancement } from '@/lib/officialAdvancement';
import { eventAdvances, advancesTo, isChampionshipLevel } from '@/lib/eventTypes';
import { countryCode } from '@/lib/flags';
import { AllianceSimulator } from '@/components/AllianceSimulator';
import { CompareBoard } from '@/components/CompareBoard';
import { ComparePicker } from '@/components/ComparePicker';
import { getTeamPage } from '@/lib/team';
import { matchDialogLabels, scoutingLabels, simulatorLabels } from '@/lib/matchDialog';
import { EventScouting } from '@/components/EventScouting';
import { AlliancePickAdvisor } from '@/components/AlliancePickAdvisor';
import { buildScouting } from '@/lib/scouting';
import { getEventPriorOpr } from '@/lib/priorOpr';
import type { PriorOpr } from '@/lib/opr';
import { getEventOverride, type EventOverride } from '@/lib/adminStore';
import { EventBracket } from '@/components/EventBracket';
import { buildBracket } from '@/lib/bracket';
import { EventAwards } from '@/components/EventAwards';
import { EventRecapPanel } from '@/components/EventRecapPanel';
import { ScaleToFitMobile } from '@/components/ScaleToFitMobile';
import { TeamAvatar } from '@/components/TeamAvatar';
import { RankingsTable } from '@/components/RankingsTable';
import { TeamFinderBar } from '@/components/TeamFinderBar';
import { EventLevelBadge } from '@/components/EventLevelBadge';
import { getEventStrength } from '@/lib/eventStrength';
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

  const [{ t, lang }, page, seasonMarks, strength] = await Promise.all([
    getShellContext(season, isLang(routeLang) ? routeLang : undefined),
    getEventPage(season, code),
    // Whether any season record was set here, so the match list can say so.
    getEventRecordMarks(season, code),
    getEventStrength(season),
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
  ];
  /**
   * Старые адреса `?tab=simulator`, `?tab=compare` и `?tab=predictions` ведут
   * в объединённую вкладку, на свою часть: ссылки на них уже разошлись по
   * переписке, и ронять их в первую попавшуюся вкладку было бы хуже, чем
   * перенаправить.
   */
  const requestedTab =
    query.tab === 'simulator' || query.tab === 'compare' || query.tab === 'predictions'
      ? 'tools'
      : query.tab;
  const tab = resolveTab(requestedTab, tabs);

  /** Какая часть объединённой вкладки открыта. */
  const toolView: 'alliance' | 'compare' | 'predictions' | 'picks' =
    query.view === 'compare' || query.tab === 'compare'
      ? 'compare'
      : query.view === 'predictions' || query.tab === 'predictions'
        ? 'predictions'
        : query.view === 'picks'
          ? 'picks'
          : 'alliance';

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
    tab === 'teams' || (tab === 'tools' && toolView === 'predictions')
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
   * Сколько мест турниру выделено, и кто уже прошёл.
   *
   * Официальный отчёт о продвижении (ftc-events.firstinspires.org) публикует
   * оба числа напрямую -- считать самим смысла нет, когда есть готовый ответ
   * того же FIRST. Он же и правит давний изъян: мы предполагали четыре места
   * для любого турнира, а на деле их число у каждого региона своё (например,
   * у St. Catharines Qualifier 2026 -- три, не четыре), и без ручной отметки
   * в админке таблица Advance молча врала. Админ сильнее официального отчёта
   * (ставит точное число, когда знает его раньше сайта), а наш старый расчёт
   * по прошлым турнирам -- запасной вариант, когда сайт недоступен или ещё не
   * опубликовал отчёт для этого турнира.
   *
   * У дивизиона (KZCMPJNB2) своего отчёта на сайте нет -- FIRST публикует его
   * только под кодом общего турнира (KZCMP), общим на все дивизионы сразу.
   * Без этого запасного кода дивизион тихо съезжал на старый расчёт, который
   * путает «уже прошёл на этот турнир с отбора» с «уже прошёл с него дальше,
   * на Хьюстон» -- и чемпионат показывал почти весь топ уже прошедшим.
   */
  const official =
    (await getOfficialAdvancement(season, code).catch(() => null)) ??
    (event.divisionCode ? await getOfficialAdvancement(season, event.divisionCode).catch(() => null) : null);
  const ADVANCE_SLOTS = override.slots ?? official?.slots ?? 4;

  /**
   * На чемпионатах раньше прятали Advance целиком, потому что официального
   * отчёта ещё не читали вовсе -- своя квота на Хьюстон была ненадёжной
   * догадкой. Теперь отчёт читается (см. `official` выше), и там, где FIRST
   * его реально опубликовал (например, AUCMP), прятать нечего -- неизвестна
   * квота остаётся только там, где официальных данных так и нет.
   */
  const advanceUnavailable = isChampionshipLevel(event.type) && override.slots == null && !official;

  const alreadyAdvanced =
    official?.alreadyAdvanced ??
    (await teamsAlreadyAdvanced(
      season,
      { code: event.code, start: event.startDate, state: event.state, country: event.country },
      ADVANCE_SLOTS,
    ));

  /** Куда ведёт продвижение с этого турнира -- показывается рядом с таблицей Advance. */
  const advanceDestination = advancesTo(event.type, countryCode(event.country));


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
            <EventLevelBadge
              strength={strength.get(event.code)}
              label={t.nav.fieldStrength}
              locale={locale}
              provisionalLabel={t.common.provisional}
            />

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

            {/* Сайт/форма регистрации у организатора -- от FIRST, не стрим.
                На скримаджах и прочих не-рейтинговых турнирах это зачастую
                единственная ссылка вообще: ни трансляции, ни заявленных
                команд через официальный ростер у них нет. */}
            {event.website && (
              <a
                href={event.website}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-hairline px-3 py-2 text-[13px] font-bold uppercase tracking-[0.12em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
              >
                {t.event.eventWebsite}
              </a>
            )}

            {/* Итоги -- на самой странице, а не файлом.
                Кнопка раньше сразу отдавала картинку: чтобы прочитать
                итоги, надо было скачать её и открыть в просмотрщике.
                Теперь она открывает разбор сверху, а картинка осталась
                ссылкой внутри него -- для тех, кому нужно переслать. */}
            {hasResults && (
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

      {/* Разбор открывается прямо в потоке страницы, не поверх неё: решение
          FTSee (referenced by the user) -- так его проще дочитать до конца
          и сразу расшарить, не борясь с модалкой на телефоне. */}
      {showRecap && hasResults && (
        <ScaleToFitMobile>
          <EventRecapPanel
            event={event}
            teams={teams}
            awards={awards}
            statistics={statistics}
            matches={matches}
            alliances={alliances}
            season={season}
            closeHref={`/${season}/events/${code}?${recapQuery.toString()}`}
            alreadyAdvanced={alreadyAdvanced}
            slots={ADVANCE_SLOTS}
            advanceUnavailable={advanceUnavailable}
            strength={strength.get(event.code)}
            locale={locale}
            t={t}
          />
        </ScaleToFitMobile>
      )}

      {teams.length > 0 &&
        (tab === 'rankings' || tab === 'matches' || tab === 'playoff' || tab === 'bracket' || tab === 'awards' || tab === 'teams') && (
          <TeamFinderBar t={t} />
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
            destination={advanceDestination}
            season={season}
            unavailable={advanceUnavailable}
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
              <RankingsTable teams={teams} season={season} t={t} />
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

      {tab === 'tools' && (
        <TabPanel id="tools">
          <div className="mb-2.5 flex w-fit max-w-full gap-0.5 rounded-xl border border-hairline bg-panel2 p-0.5 sm:mb-4">
            {(
              [
                { id: 'alliance', label: t.predict.simTab },
                { id: 'compare', label: t.nav.compare },
                { id: 'predictions', label: t.predict.tab },
                { id: 'picks', label: t.tabs.picks },
              ] as const
            ).map((view) => (
              <LocaleLink
                key={view.id}
                href={`/${season}/events/${code}?tab=tools${view.id === 'alliance' ? '' : `&view=${view.id}`}`}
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

          {toolView === 'predictions' && (
            <ForecastBoard
              matches={matches}
              predictor={new EventPredictor(teams, matches, priorOpr ?? undefined)}
              season={season}
              code={event.code}
              t={t}
            />
          )}

          {toolView === 'picks' && <AlliancePickAdvisor teams={teams} alliances={alliances} season={season} t={t.picks} />}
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

