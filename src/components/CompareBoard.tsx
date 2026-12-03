import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { TeamPage } from '@/lib/team';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { CsvExportButton } from './CsvExportButton';
import { Panel, cx, fmt, pct } from './ui';

/**
 * Таблица сравнения: строка -- показатель, колонка -- команда.
 *
 * Ориентация выбрана так, а не наоборот, потому что показателей больше, чем
 * команд: четыре колонки влезают на телефон, а четырнадцать -- нет ни на одном
 * экране.
 *
 * Лучшее значение в строке выделено. Это единственная разметка на странице, и
 * она отвечает на вопрос, ради которого сюда приходят.
 */
interface Metric {
  key: string;
  label: string;
  /** Значение для показа. */
  value: (page: TeamPage) => string;
  /** Число для сравнения, или null, если сравнивать нечего. */
  rank: (page: TeamPage) => number | null;
  /** true, если меньше -- лучше (место в рейтинге). */
  lower?: boolean;
  /** Показатель посчитан нами, а не взят у провайдера. */
  derived?: boolean;
}

function winRate(page: TeamPage): number | null {
  const { wins, losses, ties } = page.careerRecord;
  const played = wins + losses + ties;
  return played > 0 ? wins / played : null;
}

export function CompareBoard({
  teams,
  season,
  locale,
  t,
}: {
  teams: TeamPage[];
  season: number;
  locale: string;
  t: Dict;
}) {
  const metrics: Metric[] = [
    {
      key: 'worldRank',
      label: t.teams.colWorldRank,
      value: (page) => (page.analytics.worldRank === null ? '--' : `#${page.analytics.worldRank}`),
      rank: (page) => page.analytics.worldRank,
      lower: true,
    },
    {
      key: 'percentile',
      label: t.compare.percentile,
      value: (page) => (page.analytics.percentile === null ? '--' : pct(page.analytics.percentile, 0)),
      rank: (page) => page.analytics.percentile,
    },
    {
      key: 'npOpr',
      label: 'npOPR',
      value: (page) => fmt(page.analytics.opr, 1),
      rank: (page) => page.analytics.opr,
    },
    {
      key: 'autoOpr',
      label: 'auOPR',
      value: (page) => fmt(page.analytics.autoOpr, 1),
      rank: (page) => page.analytics.autoOpr,
    },
    {
      key: 'teleOpr',
      label: 'teOPR',
      value: (page) => fmt(page.analytics.teleOpr, 1),
      rank: (page) => page.analytics.teleOpr,
    },
    {
      key: 'endgameOpr',
      label: t.compare.endgame,
      value: (page) => fmt(page.analytics.endgameOpr, 1),
      rank: (page) => page.analytics.endgameOpr,
    },
    {
      key: 'record',
      label: t.compare.record,
      value: (page) => `${page.careerRecord.wins}-${page.careerRecord.losses}-${page.careerRecord.ties}`,
      rank: (page) => page.careerRecord.wins,
    },
    {
      key: 'winRate',
      label: t.compare.winRate,
      value: (page) => {
        const rate = winRate(page);
        return rate === null ? '--' : pct(rate, 0);
      },
      rank: winRate,
      derived: true,
    },
    {
      key: 'events',
      label: t.compare.events,
      value: (page) => String(page.careerEvents.length),
      rank: (page) => page.careerEvents.length,
    },
    {
      key: 'awards',
      label: t.compare.awards,
      value: (page) => String(page.awards.length),
      rank: (page) => page.awards.length,
    },
    {
      key: 'rookie',
      label: t.event.rookieYear,
      value: (page) => (page.profile.rookieYear === null ? '--' : String(page.profile.rookieYear)),
      rank: () => null,
    },
  ];

  return (
    <Panel bodyClassName="p-0">
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full text-left text-[13px] sm:text-[14px]">
          <thead>
            <tr className="border-b border-hairline bg-panel2">
              <th className="sticky left-0 z-10 bg-panel2 px-2 py-2 font-semibold text-dim sm:px-3">
                {t.compare.metric}
              </th>
              {teams.map((page) => (
                <th key={page.profile.number} className="px-2 py-2 sm:px-3">
                  <LocaleLink
                    href={`/${season}/teams/${page.profile.number}`}
                    className="flex min-w-0 items-center gap-1.5 transition hover:text-crimsonText"
                  >
                    <TeamAvatar teamNumber={page.profile.number} season={season} size={20} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1">
                        <span className="nums text-[13px] font-bold text-crimsonText sm:text-[14px]">
                          {page.profile.number}
                        </span>
                        {countryCode(page.profile.country) && (
                          <Flag code={countryCode(page.profile.country)!} title={page.profile.country ?? ''} size="sm" />
                        )}
                      </span>
                      <span className="block max-w-[7rem] truncate text-[12.5px] font-normal text-muted sm:max-w-[10rem] sm:text-[13px]">
                        {page.profile.name}
                      </span>
                    </span>
                  </LocaleLink>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {metrics.map((metric) => {
              const scores = teams.map((page) => metric.rank(page));
              const usable = scores.filter((value): value is number => value !== null);
              const best =
                usable.length > 1
                  ? metric.lower
                    ? Math.min(...usable)
                    : Math.max(...usable)
                  : null;

              return (
                <tr key={metric.key} className="border-b border-hairline last:border-0">
                  <th className="sticky left-0 z-10 bg-panel px-2 py-1.5 text-left font-semibold text-dim sm:px-3 sm:py-2">
                    <span className="flex items-center gap-1">
                      {metric.label}
                      {/* Посчитано нами, а не взято у провайдера -- бриф
                          требует, чтобы это было видно. */}
                      {metric.derived && (
                        <span title={t.compare.derived} className="text-[11.5px] text-crimsonText">
                          {'ƒ'}
                        </span>
                      )}
                    </span>
                  </th>

                  {teams.map((page, index) => {
                    const score = scores[index];
                    const leads = best !== null && score !== null && score === best;

                    return (
                      <td
                        key={page.profile.number}
                        className={cx(
                          'nums px-2 py-1.5 sm:px-3 sm:py-2',
                          leads ? 'font-bold text-ink' : 'text-muted',
                        )}
                      >
                        <span className={cx(leads && 'rounded bg-crimsonDeep/25 px-1.5 py-0.5')}>
                          {metric.value(page)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-2.5 py-2 sm:px-3">
        <p className="text-[12.5px] leading-relaxed text-dim">
          {t.compare.legend.replace('{locale}', locale === 'ru-RU' ? '' : '')}
        </p>
        <CsvExportButton
          filename={`team-comparison-${season}.csv`}
          label={t.compare.exportCsv}
          rows={[
            ['Metric', ...teams.map((page) => `${page.profile.number} ${page.profile.name}`)],
            ...metrics.map((metric) => [metric.label, ...teams.map((page) => metric.value(page))]),
          ]}
        />
      </div>
    </Panel>
  );
}
