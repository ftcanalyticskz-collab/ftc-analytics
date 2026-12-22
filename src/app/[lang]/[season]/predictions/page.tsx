import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { getSeasonEventPage } from '@/lib/eventList';
import { getEventPage } from '@/lib/event';
import { getTeamPage } from '@/lib/team';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { countryCode } from '@/lib/flags';
import { EventPredictor } from '@/lib/prediction';
import { PageHeader } from '@/components/PageHeader';
import { ForecastBoard } from '@/components/ForecastBoard';
import { AllianceSimulator } from '@/components/AllianceSimulator';
import { simulatorLabels } from '@/lib/matchDialog';
import { EventPicker } from '@/components/EventPicker';
import { ComparePicker } from '@/components/ComparePicker';
import { CompareBoard } from '@/components/CompareBoard';
import { Flag } from '@/components/Flag';
import { Empty, Panel } from '@/components/ui';
import { SeasonSelect } from '@/components/shell/SeasonSelect';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/** Больше четырёх колонок в сравнении не читается, и это альянс плюс запас. */
const MAX_COMPARE = 4;

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;
export const metadata: Metadata = { title: 'Predictions' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ season?: string; event?: string; teams?: string }>;
}

/**
 * Forecasts for matches still to play.
 *
 * Scoped to one event at a time, and to events that are running or about to:
 * a forecast is only worth anything where the teams have played enough at that
 * event for its own OPR to mean something, and the error of the model is
 * measured from that event's own completed matches.
 *
 * Every number here is an estimate calculated from official event data, and is
 * labelled as one. None of it is a result, and none of it overwrites one.
 */
export default async function PredictionsPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  // Live first, then what is about to start: those are the events with matches
  // left to play and enough played to measure against.
  const [live, upcoming] = await Promise.all([
    getSeasonEventPage(season, { page: 1, filters: { country: '', state: '', type: '' }, tab: 'live' }),
    getSeasonEventPage(season, { page: 1, filters: { country: '', state: '', type: '' }, tab: 'upcoming' }),
  ]);

  const candidates = [...live.rows, ...upcoming.rows].slice(0, 12);

  /**
   * Which event to open on.
   *
   * The first upcoming event is usually the wrong answer: a schedule is posted
   * a day or two before, so the nearest event often has no matches at all and
   * the page opened on "nothing to forecast". The first few are loaded and the
   * first one with matches still to play is chosen instead. They are cached, so
   * this costs one round of fetches a day rather than one per visit.
   */
  const asked = query.event ? candidates.find((event) => event.code === query.event) : undefined;

  const probed = asked
    ? []
    : await Promise.all(
        candidates.slice(0, 6).map(async (event) => ({
          event,
          page: await getEventPage(season, event.code).catch(() => null),
        })),
      );

  const withMatches = probed.find((entry) => entry.page?.matches.some((match) => !match.played));
  const fallback = probed.find((entry) => entry.page !== null);

  const chosen = asked ?? withMatches?.event ?? fallback?.event ?? candidates[0] ?? null;
  const page = asked
    ? await getEventPage(season, asked.code).catch(() => null)
    : (withMatches?.page ?? fallback?.page ?? null);

  /** Which events in the list have something to forecast, for a marker. */
  const hasMatches = new Set(
    probed
      .filter((entry) => entry.page?.matches.some((match) => !match.played))
      .map((entry) => entry.event.code),
  );

  const compareNumbers = (query.teams ?? '')
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((value) => Number.isInteger(value) && value > 0 && value < 100000)
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, MAX_COMPARE);

  const compareTeams = (
    await Promise.all(compareNumbers.map((number) => getTeamPage(number, season).catch(() => null)))
  ).filter((page): page is NonNullable<typeof page> => page !== null);

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />}
        title={t.predict.navTitle}
        subtitle={t.predict.intro}
      />

      {candidates.length === 0 ? (
        <Panel title={t.predict.navTitle}>
          <Empty>{t.landing.nothingScheduled}</Empty>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
          <Panel title={t.predict.eventsToday} bodyClassName="p-0">
            <EventPicker
              events={candidates.map((event) => ({
                code: event.code,
                name: event.name,
                country: event.country,
                countryCode: countryCode(event.country),
                date: event.start
                  ? new Date(`${event.start}T00:00:00Z`).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })
                  : null,
                activity: event.activity,
                hasMatches: hasMatches.has(event.code),
              }))}
              active={chosen?.code ?? null}
              season={season}
              statusLabels={{
                live: t.landing.live,
                upcoming: t.landing.upcomingTag,
                completed: t.landing.done,
              }}
              showAll={t.predict.showAllEvents}
              hideLabel={t.predict.hideEvents}
              hint={t.predict.pickEvent}
            />
          </Panel>

          <div>
            {!page ? (
              <p className="rounded-xl border border-hairline bg-panel/60 px-3 py-2.5 text-center text-[13.5px] text-muted">
                {t.predict.pickEvent}
              </p>
            ) : (
              <>
                <Panel className="mb-4" bodyClassName="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <LocaleLink
                        href={`/${season}/events/${page.event.code}`}
                        className="flex min-w-0 items-center gap-2 text-[15px] font-bold text-ink transition hover:text-crimsonText"
                      >
                        {countryCode(page.event.country) && (
                          <Flag code={countryCode(page.event.country)!} title={page.event.country ?? ''} />
                        )}
                        <span className="truncate">{page.event.name}</span>
                      </LocaleLink>
                      <p className="mt-0.5 text-[13.5px] text-muted">
                        {[page.event.city, page.event.country].filter(Boolean).join(', ')}
                        {page.event.startDate
                          ? ` · ${new Date(`${page.event.startDate}T00:00:00Z`).toLocaleDateString(locale, {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              timeZone: 'UTC',
                            })}`
                          : ''}
                      </p>
                    </div>

                    {/* What the event holds, so the header says more than a name. */}
                    <div className="nums flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-[13px]">
                      <span className="text-dim">
                        {t.tabs.teams} <span className="font-bold text-ink">{page.teams.length}</span>
                      </span>
                      <span className="text-dim">
                        {t.tabs.matches} <span className="font-bold text-ink">{page.matches.length}</span>
                      </span>
                      <LocaleLink
                        href={`/${season}/events/${page.event.code}`}
                        className="font-semibold text-crimsonText transition hover:underline"
                      >
                        {page.event.code}
                      </LocaleLink>
                    </div>
                  </div>
                </Panel>

                <ForecastBoard
                  matches={page.matches}
                  predictor={new EventPredictor(page.teams, page.matches)}
                  season={season}
                  code={page.event.code}
                  t={t}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Below the event's own matches: any four teams, paired by hand. */}
      <div className="mt-4">
        <h2 className="mb-2.5 text-[15px] font-extrabold text-ink sm:mb-3">{t.predict.simTab}</h2>
        <AllianceSimulator
          season={season}
          labels={simulatorLabels(t)}
          locale={locale}
          // The teams at the event above, so the eight on screen can be put
          // into a seat without typing their numbers.
          eventTeams={(page?.teams ?? []).map((team) => ({
            number: team.teamNumber,
            name: team.name,
            country: team.country,
          }))}
          eventName={page?.event.name ?? null}
        />
      </div>

      {/*
       * Compare used to be a second page behind a pill switcher at the top of
       * this one -- two screens that both say "pick some teams, see numbers",
       * telling them apart only by which was currently selected. It is a
       * section of this page now, same as the simulator above it: no
       * switching, both tools visible at once.
       */}
      <div id="compare" className="mt-4 scroll-mt-4">
        <h2 className="mb-2.5 text-[15px] font-extrabold text-ink sm:mb-3">{t.compare.title}</h2>
        <div className="space-y-2.5 sm:space-y-4">
          <Panel className="relative z-40" bodyClassName="py-2 sm:py-2.5">
            <ComparePicker
              season={season}
              chosen={compareTeams.map((page) => ({ number: page.profile.number, name: page.profile.name }))}
              max={MAX_COMPARE}
              labels={{
                add: t.compare.add,
                remove: t.compare.remove,
                placeholder: t.compare.placeholder,
                full: t.compare.full.replace('{max}', String(MAX_COMPARE)),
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
      </div>
    </main>
  );
}
