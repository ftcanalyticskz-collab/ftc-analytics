import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { getSeasonEventPage } from '@/lib/eventList';
import { getEventPage } from '@/lib/event';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { countryCode } from '@/lib/flags';
import { EventPredictor } from '@/lib/prediction';
import { PageHeader } from '@/components/PageHeader';
import { AnalyticsTabs } from '@/components/AnalyticsTabs';
import { ForecastBoard } from '@/components/ForecastBoard';
import { AllianceSimulator } from '@/components/AllianceSimulator';
import { simulatorLabels } from '@/lib/matchDialog';
import { EventPicker } from '@/components/EventPicker';
import { Flag } from '@/components/Flag';
import { Badge, Empty, Panel } from '@/components/ui';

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
  searchParams: Promise<{ season?: string; event?: string }>;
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

  return (
    <main className="px-3 py-5 sm:px-5">
      <AnalyticsTabs
        active="predictions"
        season={season}
        labels={{ predictions: t.nav.predictions, compare: t.nav.compare }}
      />

      <PageHeader
        eyebrow={<Badge tone="scarlet">{seasonLabel(season)}</Badge>}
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
                        className="flex min-w-0 items-center gap-2 text-[15px] font-bold text-ink transition hover:text-crimson"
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
                        className="font-semibold text-crimson transition hover:underline"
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
    </main>
  );
}
