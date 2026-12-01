import { LocaleLink } from '@/components/LocaleLink';
import { advancePoints } from '@/lib/advancePoints';
import { allianceRole, awardMeta } from '@/lib/awards';
import { seasonInfo } from '@/lib/seasons';
import type { Dict } from '@/lib/i18n';
import type { EventTeamRow, EventStatistics } from '@/lib/event';
import type { AllianceSelectionRow, AwardRow, EventSummary, MatchRecord } from '@/lib/types';
import { TeamAvatar } from './TeamAvatar';
import { Mark } from './shell/Mark';
import { cx, fmt, recordText } from './ui';

/**
 * Итоги турнира на самой странице турнира.
 *
 * Раньше кнопка «Анализ» сразу отдавала файл: чтобы прочитать итоги, нужно
 * было скачать картинку и открыть её в просмотрщике -- то есть уйти со
 * страницы ради того, что на ней же и считается. Теперь разбор открывается
 * сверху, над вкладками, а картинка осталась ссылкой внутри него, для тех,
 * кому нужно переслать.
 *
 * Содержимое то же, что в картинке, и собирается из того же: наград,
 * таблицы и статистики турнира. Расходиться им нельзя -- иначе присланный
 * в чат файл не совпадёт с тем, на что человек смотрел.
 */
export function EventRecapPanel({
  event,
  teams,
  awards,
  statistics,
  matches,
  alliances,
  season,
  t,
}: {
  event: EventSummary;
  teams: EventTeamRow[];
  awards: AwardRow[];
  statistics: EventStatistics;
  /** Сыгранные матчи: из них считаются доли фаз и крайние матчи. */
  matches: MatchRecord[];
  /** Состав альянсов -- без него не посчитать очки за выбор и плей-офф. */
  alliances: AllianceSelectionRow[];
  season: number;
  t: Dict;
}) {
  const names = new Map(teams.map((row) => [row.teamNumber, row.name ?? null]));
  const byNumber = new Map(teams.map((row) => [row.teamNumber, row]));

  const winners = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('W'));
  const finalists = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('F'));

  /** Судейские награды, которые называют вслух на церемонии. */
  const judged = awards
    .filter((award) => {
      const label = awardMeta(award.name).label.toLowerCase();
      return label.startsWith('inspire') || label.startsWith('think') || label.startsWith('design');
    })
    .slice(0, 4);

  const ranked = teams.slice().sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));

  /**
   * Кто выходит дальше -- по очкам продвижения из раздела 4 мануала, а не по
   * старой очереди «Inspire 1, капитан победителей, Inspire 2». Очередь из
   * этого сезона убрана, и разбор обязан показывать то же, что вкладка.
   */
  const queue = advancePoints({
    awards,
    alliances,
    matches,
    ranking: teams.map((row) => ({
      teamNumber: row.teamNumber,
      rank: row.rank,
      avgScore: row.avgScore,
    })),
  }).slice(0, 4);

  const topOpr = teams
    .filter((row) => row.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))
    .slice(0, 10);

  const game = seasonInfo(season);
  const where = [event.city, event.state, event.country].filter(Boolean).join(', ');
  const dates =
    event.endDate && event.endDate !== event.startDate
      ? `${event.startDate} – ${event.endDate}`
      : event.startDate ?? '';

  return (
    <section className="mb-4 rounded-2xl border border-hairline bg-panel p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="label text-crimsonText">{t.eventAwards.tournamentResults}</span>
          <h2 className="truncate text-[20px] font-extrabold leading-tight text-ink sm:text-[24px]">
            {event.name}
          </h2>
          <p className="text-[13px] text-muted">{[dates, where].filter(Boolean).join(' · ')}</p>
          <p className="nums text-[12px] text-dim">
            {statistics.teamCount} {t.tabs.teams} · {statistics.matchesPlayed} {t.event.matches} ·{' '}
            {t.event.avgTotal} {fmt(statistics.avgMatchScore, 0)}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 px-2 py-1.5">
            <Mark size={16} />
            <span className="text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-white">
              FTC <span className="text-crimsonText">Analytics</span>
            </span>
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element -- знак сезона
              из public, нужен в своём размере. */}
          <img src={game.logo} alt={game.game} title={`${game.game} ${game.years}`} className="h-[34px] w-auto rounded-md" />
        </div>
      </header>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <AllianceBox label={t.eventAwards.winningAlliance} rows={winners} names={names} season={season} tone="gold" />
        <AllianceBox label={t.eventAwards.finalistAlliance} rows={finalists} names={names} season={season} tone="plain" />
      </div>

      {judged.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2 rounded-xl border border-hairline bg-panel2/40 p-2.5">
          {judged.map((award) => (
            <LocaleLink
              key={`${award.name}-${award.series}-${award.teamNumber}`}
              href={`/${season}/teams/${award.teamNumber}`}
              className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel px-2 py-1 text-[13px] transition hover:border-crimson/50"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-dim">
                {awardMeta(award.name).label} {award.series}
              </span>
              <TeamAvatar teamNumber={award.teamNumber} season={season} size={20} />
              <span className="nums font-bold text-ink">{award.teamNumber}</span>
              <span className="max-w-[9rem] truncate text-muted">{names.get(award.teamNumber) ?? ''}</span>
            </LocaleLink>
          ))}
        </div>
      )}

      {queue.length > 0 && (
        <div className="mt-2.5 rounded-xl border border-hairline bg-panel2/40 p-2.5">
          <p className="label mb-1.5">{t.advance.tab}</p>
          <ol className="space-y-1">
            {queue.map((slot, index) => {
              const row = byNumber.get(slot.teamNumber);
              return (
                <li key={slot.teamNumber}>
                  <LocaleLink
                    href={`/${season}/teams/${slot.teamNumber}`}
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg px-1.5 py-1 transition hover:bg-panel2"
                  >
                    <span className="nums grid h-6 w-6 shrink-0 place-items-center rounded-md bg-crimson text-[12px] font-extrabold text-white">
                      {index + 1}
                    </span>
                    <TeamAvatar teamNumber={slot.teamNumber} season={season} size={20} />
                    <span className="nums text-[14px] font-bold text-ink">{slot.teamNumber}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                      {names.get(slot.teamNumber) ?? ''}
                    </span>
                    <span className="nums text-[12px] text-dim">
                      {slot.total} {t.advance.colTotal.toLowerCase()}
                    </span>
                    {row?.opr !== null && row !== undefined && (
                      <span className="nums shrink-0 text-[12.5px] text-muted">{fmt(row.opr, 0)} npOPR</span>
                    )}
                  </LocaleLink>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {topOpr.length > 0 && (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-hairline">
          <p className="label bg-panel2 px-2.5 py-1.5">{'TOP npOPR'}</p>
          <div className="scroll-thin overflow-auto">
            <table className="w-full min-w-[32rem] text-left text-[13px]">
              <thead className="text-dim">
                <tr>
                  <th className="px-2 py-1.5 font-semibold">#</th>
                  <th className="px-2 py-1.5 font-semibold">{t.tabs.teams}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">npOPR</th>
                  <th className="px-2 py-1.5 text-right font-semibold">auOPR</th>
                  <th className="px-2 py-1.5 text-right font-semibold">teOPR</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{t.event.colResult}</th>
                  <th className="px-2 py-1.5 text-right font-semibold">{t.event.rpRank}</th>
                </tr>
              </thead>
              <tbody className="nums divide-y divide-hairline">
                {topOpr.map((row, index) => (
                  <tr key={row.teamNumber} className="transition-colors hover:bg-panel2/60">
                    <td className="px-2 py-1.5 font-bold text-dim">{index + 1}</td>
                    <td className="px-2 py-1.5">
                      <LocaleLink
                        href={`/${season}/teams/${row.teamNumber}`}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                        <span className="font-bold text-ink">{row.teamNumber}</span>
                        <span className="min-w-0 max-w-[11rem] truncate text-muted">{row.name ?? ''}</span>
                      </LocaleLink>
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-ink">{fmt(row.opr, 1)}</td>
                    <td className="px-2 py-1.5 text-right text-muted">{fmt(row.autoOpr, 1)}</td>
                    <td className="px-2 py-1.5 text-right text-muted">{fmt(row.teleOpr, 1)}</td>
                    <td className="px-2 py-1.5 text-right text-muted">
                      {recordText({ wins: row.wins, losses: row.losses, ties: row.ties })}
                    </td>
                    <td className="px-2 py-1.5 text-right text-muted">{row.rank ? `#${row.rank}` : '--'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EventNumbers matches={matches} statistics={statistics} season={season} names={names} t={t} />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-dim">{t.event.recapFooter}</p>
        <a
          href={`/api/recap/event/${event.season}/${event.code}`}
          download={`ftc-${event.code}-${event.season}.png`}
          className="rounded-lg border border-hairline bg-panel2 px-3 py-1.5 text-[13px] font-bold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
        >
          {t.predict.recapDownload}
        </a>
      </div>
    </section>
  );
}

/** Альянс-победитель или финалист: подпись и его команды. */
function AllianceBox({
  label,
  rows,
  names,
  season,
  tone,
}: {
  label: string;
  rows: AwardRow[];
  names: Map<number, string | null>;
  season: number;
  tone: 'gold' | 'plain';
}) {
  if (rows.length === 0) return null;

  return (
    <div className="rounded-xl border border-hairline bg-panel2/40 p-2.5">
      <p className={tone === 'gold' ? 'label text-flare' : 'label'}>{label}</p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((award) => (
          <li key={`${award.name}-${award.series}-${award.teamNumber}`}>
            <LocaleLink
              href={`/${season}/teams/${award.teamNumber}`}
              className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 transition hover:bg-panel2"
            >
              <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
              <span className="nums text-[14px] font-bold text-ink">{award.teamNumber}</span>
              <span className="min-w-0 truncate text-[13px] text-ink">{names.get(award.teamNumber) ?? ''}</span>
            </LocaleLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * Турнир в цифрах: на чём набирали и где была борьба.
 *
 * Средний счёт говорит, сколько набирали, но не за счёт чего и не насколько
 * ровно. Доли фаз отвечают на первое, медиана рядом со средним -- на второе
 * (разошлись они или нет), а два крайних матча показывают края: один турнир
 * решается в последние двадцать секунд, другой разъезжается на автономке.
 *
 * Всё считается из матчей, которые страница уже загрузила: второго запроса
 * нет, и это те же числа, что в таблицах выше.
 */
function EventNumbers({
  matches,
  statistics,
  season,
  names,
  t,
}: {
  matches: MatchRecord[];
  statistics: EventStatistics;
  season: number;
  names: Map<number, string | null>;
  t: Dict;
}) {
  const played = matches.filter(
    (match) => match.played && match.red.total !== null && match.blue.total !== null,
  );
  if (played.length === 0) return null;

  const sides = played.flatMap((match) => [match.red, match.blue]);
  const totals = sides.map((side) => side.total ?? 0);

  const autos = sides.map((side) => side.auto ?? 0).filter((value) => value > 0);
  const teles = sides.map((side) => side.teleop ?? 0).filter((value) => value > 0);
  const ends = sides.map((side) => side.endgame ?? 0).filter((value) => value > 0);
  const phaseTotal = mean(autos) + mean(teles) + mean(ends);

  const penalised = sides.filter((side) => (side.penalty ?? 0) > 0).length;

  const margins = played.map((match) => ({
    match,
    margin: Math.abs((match.red.total ?? 0) - (match.blue.total ?? 0)),
  }));
  const closest = margins.slice().sort((a, b) => a.margin - b.margin)[0] ?? null;
  const widest = margins.slice().sort((a, b) => b.margin - a.margin)[0] ?? null;

  const phases = [
    { label: t.event.auto, value: mean(autos), className: 'bg-allianceBlue/70 text-ink' },
    { label: t.event.teleop, value: mean(teles), className: 'bg-emerald/70 text-void' },
    { label: t.insights.endgame, value: mean(ends), className: 'bg-crimsonDeep text-white' },
  ];

  return (
    <div className="mt-2.5 space-y-2.5 rounded-xl border border-hairline bg-panel2/40 p-2.5">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <Figure label={t.event.avgTotal} value={fmt(statistics.avgMatchScore, 0)} />
        <Figure label={t.insights.median} value={fmt(median(totals), 0)} />
        <Figure
          label={t.insights.penalised}
          value={sides.length > 0 ? `${Math.round((penalised / sides.length) * 100)}%` : '--'}
        />
        {statistics.highestScore && (
          <Figure label={t.event.highestScore} value={String(statistics.highestScore.pointsNoPenalty)} />
        )}
      </div>

      {phaseTotal > 0 && (
        <div className="space-y-1.5">
          <p className="label">{t.insights.wherePoints}</p>
          <div className="flex h-5 w-full overflow-hidden rounded-lg bg-panel2">
            {phases.map((phase) => (
              <span
                key={phase.label}
                className={cx('flex items-center justify-center text-[12px] font-bold', phase.className)}
                style={{ width: `${((phase.value / phaseTotal) * 100).toFixed(1)}%` }}
                title={`${phase.label}: ${phase.value.toFixed(1)}`}
              >
                {phase.value >= 1 ? Math.round(phase.value) : ''}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-dim">
            {phases.map((phase) => (
              <span key={phase.label} className="flex items-center gap-1.5">
                <span className={cx('h-2 w-2 rounded-sm', phase.className)} aria-hidden />
                {phase.label} <span className="nums font-semibold text-muted">{phase.value.toFixed(1)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {closest && widest && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Extreme title={t.insights.closest} entry={closest} names={names} season={season} t={t} />
          <Extreme title={t.insights.widest} entry={widest} names={names} season={season} t={t} />
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="label">{label}</span>
      <span className="nums text-[15px] font-bold text-ink">{value}</span>
    </span>
  );
}

function Extreme({
  title,
  entry,
  names,
  season,
  t,
}: {
  title: string;
  entry: { match: MatchRecord; margin: number };
  names: Map<number, string | null>;
  season: number;
  t: Dict;
}) {
  return (
    <div className="rounded-lg border border-hairline bg-panel p-2">
      <div className="flex items-baseline gap-2">
        <span className="label">{title}</span>
        <span className="nums ml-auto text-[12px] text-dim">
          {t.insights.margin} {entry.margin}
        </span>
      </div>

      <div className="mt-1 flex items-baseline gap-2">
        <span className="nums text-[13px] font-bold text-muted">{entry.match.label}</span>
        <span className="nums text-[14px] font-bold text-crimsonText">
          {entry.match.red.total} : {entry.match.blue.total}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[12.5px]">
        {entry.match.participants.map((participant) => (
          <LocaleLink
            key={`${participant.alliance}-${participant.teamNumber}`}
            href={`/${season}/teams/${participant.teamNumber}`}
            className="flex min-w-0 items-center gap-1 transition hover:text-crimsonText"
          >
            <span
              className={cx(
                'nums font-bold',
                participant.alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
              )}
            >
              {participant.teamNumber}
            </span>
            <span className="min-w-0 max-w-[6rem] truncate text-dim">
              {names.get(participant.teamNumber) ?? ''}
            </span>
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}
