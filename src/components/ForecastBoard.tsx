import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { EventPredictor } from '@/lib/prediction';
import type { MatchParticipant, MatchRecord } from '@/lib/types';
import { countryCode } from '@/lib/flags';
import { Empty, Panel, cx } from './ui';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { ForecastPanel } from './ForecastPanel';
import { forecastLabels } from '@/lib/matchDialog';
import { fill } from '@/lib/i18n';

/**
 * Every match still to play at an event, each with its forecast.
 *
 * Only unplayed matches: once a match has a score, the score is the answer and
 * a prediction beside it would be noise. Matches with no forecast are still
 * listed, saying why, rather than being dropped -- a missing row looks like a
 * missing match.
 */
export function ForecastBoard({
  matches,
  predictor,
  season,
  code,
  t,
}: {
  matches: MatchRecord[];
  predictor: EventPredictor;
  season: number;
  code: string;
  t: Dict;
}) {
  const upcoming = matches.filter((match) => !match.played);

  if (upcoming.length === 0) {
    /**
     * An event with no matches at all has not published its schedule; one with
     * matches has simply finished them. "Nothing to forecast" reads like a
     * fault, so the two are said apart.
     */
    return (
      <Panel title={t.predict.upcomingTitle}>
        <Empty>{matches.length === 0 ? t.predict.noSchedule : t.predict.noUpcoming}</Empty>
      </Panel>
    );
  }

  return (
    <Panel title={`${t.predict.upcomingTitle} (${upcoming.length})`} bodyClassName="space-y-3">
      <p className="text-[13.5px] leading-relaxed text-muted">{t.predict.intro}</p>

      {upcoming.map((match) => {
        const forecast = predictor.forecast(match);
        const red = match.participants.filter((entry) => entry.alliance === 'red');
        const blue = match.participants.filter((entry) => entry.alliance === 'blue');

        return (
          <div
            key={match.key}
            // Ссылка «Прогноз» из списка квалов ведёт сюда, на свою карточку:
            // без якоря человек попадал в начало вкладки и искал свой матч руками.
            id={`match-${match.key}`}
            className="scroll-mt-24 rounded-xl border border-hairline p-3 target:border-crimson/60"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <LocaleLink
                href={`/${season}/events/${code}/matches/${encodeURIComponent(match.key)}`}
                // Next prefetches every link that scrolls into view, and a schedule is
                // a hundred of them: a hundred requests for pages almost nobody opens,
                // fired while someone is only reading the scores.
                prefetch={false}
                className="nums text-[14px] font-bold text-ink transition hover:text-crimsonText"
              >
                {match.label}
              </LocaleLink>
              {match.scheduledAt && (
                <span className="nums text-[13px] text-dim">
                  {new Date(match.scheduledAt).toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'UTC',
                  })}{' '}
                  UTC
                </span>
              )}
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Alliance teams={red} alliance="red" season={season} />
              <Alliance teams={blue} alliance="blue" season={season} />
            </div>

            <div className="mt-2">
              {forecast ? (
                <ForecastPanel
                  forecast={forecast}
                  redLabel={t.event.redAlliance}
                  blueLabel={t.event.blueAlliance}
                  labels={forecastLabels(t)}
                  // Турнир с десятком несыгранных матчей рисовал полную
                  // панель на каждый -- с таблицей факторов и объяснением
                  // модели -- и редкий, короткий список расписания
                  // становился полуэкранной простынёй. `compact` для этого и
                  // существовал (см. комментарий у самого ForecastPanel), но
                  // здесь не передавался ни разу.
                  compact
                />
              ) : (
                <p className="rounded-lg border border-hairline bg-panel2/40 px-3 py-2 text-[13px] text-dim">
                  {t.predict.noForecast}
                </p>
              )}

              {/* Сказано вслух, на чём построен прогноз до первого матча:
                  на этом турнире таких цифр ещё нет. */}
              {forecast && forecast.fromPrior.length > 0 && (
                <p className="mt-1.5 text-[12px] leading-snug text-dim">
                  {fill(t.predict.priorBasis, { teams: forecast.fromPrior.join(', ') })}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </Panel>
  );
}

function Alliance({
  teams,
  alliance,
  season,
}: {
  teams: MatchParticipant[];
  alliance: 'red' | 'blue';
  season: number;
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap gap-1.5 rounded-lg border p-1.5',
        alliance === 'red' ? 'border-allianceRed/40 bg-allianceRed/5' : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      {teams.map((team) => (
        <LocaleLink
          key={`${team.teamNumber}-${team.station}`}
          href={`/${season}/teams/${team.teamNumber}`}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 transition hover:bg-panel2"
        >
          <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
          <span className="min-w-0">
            <span className="nums flex items-center gap-1 text-[13.5px] font-bold text-ink">
              {countryCode(team.country) && (
                <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
              )}
              {team.teamNumber}
            </span>
            {team.teamName && <span className="block truncate text-[12.5px] text-dim">{team.teamName}</span>}
          </span>
        </LocaleLink>
      ))}
    </div>
  );
}
