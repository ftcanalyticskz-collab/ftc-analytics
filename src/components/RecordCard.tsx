import { LocaleLink } from '@/components/LocaleLink';
import type { LandingRecord } from '@/lib/landing';
import type { Dict } from '@/lib/i18n';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { MatchScoreDialog } from './MatchScoreDialog';
import { matchDialogLabels } from '@/lib/matchDialog';
import { Panel, cx, fmt } from './ui';
import { recordLabel } from '@/lib/recordLabel';

/**
 * One season record, shown as the match that set it.
 *
 * A row in a table tells you the number; this tells you the result -- which
 * alliance scored it, against whom, at which event, and how much of the total
 * was earned rather than conceded in penalties. The scoreboard and earned
 * figures are both here because they answer different questions and the
 * difference between them is the whole point of a penalty record.
 */
export function RecordCard({
  record,
  season,
  locale,
  t,
}: {
  record: LandingRecord;
  season: number;
  locale: string;
  t: Dict;
}) {
  const peak = Math.max(record.matchTotal ?? 0, record.opponentTotal ?? 0, 1);

  /**
   * The record names the alliance that set it; the table is laid out by colour,
   * so the two sides are mapped onto red and blue here rather than in the
   * markup.
   */
  const setByRed = record.alliance === 'red';
  const redTeams = setByRed ? record.teams : record.opponents;
  const blueTeams = setByRed ? record.opponents : record.teams;
  const redTotal = setByRed ? record.matchTotal : record.opponentTotal;
  const blueTotal = setByRed ? record.opponentTotal : record.matchTotal;
  const redWon = redTotal !== null && blueTotal !== null && redTotal > blueTotal;
  const blueWon = redTotal !== null && blueTotal !== null && blueTotal > redTotal;
  // A phase record measures one period of the match, not its total.
  const isMatchScore = record.scope === 'scoreboard' || record.key === 'np';
  const date = record.date
    ? new Date(`${record.date}T00:00:00Z`).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;

  return (
    <Panel bodyClassName="space-y-2 sm:space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="label">{recordLabel(t, record.key, record.label)}</span>
        <span className="nums text-[13px] text-dim">
          {date}
          {record.eventPlace ? ` · ${record.eventPlace}` : ''}
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <span className="nums text-2xl font-bold leading-none text-crimsonText sm:text-3xl">{record.value}</span>

        {/* Only a match-score record has a scoreboard total and an earned
            total. On an autonomous or endgame record those are the figures for
            the whole match -- a different number about a different thing -- and
            printing them made every phase card read "248 / 248". */}
        {/* Only a match-score record has a scoreboard total and an earned
            total. On an autonomous or endgame record those are the figures for
            the whole match -- a different number about a different thing -- and
            printing them made every phase card read "248 / 248". The teams are
            not repeated here: the match row below names them. */}
        {isMatchScore && (
          <span className="nums flex flex-wrap items-baseline gap-x-3 text-[13px] text-dim">
            <span>
              {t.landing.colScoreboard} <span className="font-semibold text-muted">{fmt(record.matchTotal, 0)}</span>
            </span>
            <span>
              {t.landing.colEarned} <span className="font-semibold text-muted">{fmt(record.pointsNoPenalty, 0)}</span>
            </span>
            {record.penaltyPoints ? (
              <span className="text-scarlet">
                <span className="font-semibold">+{record.penaltyPoints}</span> {t.records.fromPenalties}
              </span>
            ) : null}
          </span>
        )}
      </div>

      <LocaleLink
        href={`/${season}/events/${record.eventCode}`}
        className="block truncate text-[14px] font-semibold text-ink transition hover:text-crimsonText"
      >
        {record.eventName ?? record.eventCode}
      </LocaleLink>

      {/* The record read as a result: which match, what the two sides scored,
          and who was on them. The match cell opens the full breakdown. */}
      {/* A phone gets the same match stacked. The table below is 34rem
          wide by design -- four columns of teams and bars -- and on a 375px
          screen that meant the blue alliance sat off the edge entirely. */}
      <div className="space-y-1.5 sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="nums text-[13px] font-bold text-ink">
            {matchLabel(record)}
            <span className="ml-1 text-[12.5px] text-dim">{outcomeMark(record)}</span>
          </span>
          <MatchScoreDialog
            season={season}
            code={record.eventCode}
            matchNumber={record.matchNumber}
            series={record.series}
            level={record.level}
            labels={matchDialogLabels(t)}
            title={t.event.breakdownTitle}
            className="rounded-md border border-hairline px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
          >
            {t.event.colResult}
          </MatchScoreDialog>
        </div>

        <PhoneSide teams={redTeams} total={redTotal} peak={peak} alliance="red" won={redWon} season={season} />
        <PhoneSide teams={blueTeams} total={blueTotal} peak={peak} alliance="blue" won={blueWon} season={season} />
      </div>

      <div className="scroll-thin -mx-4 hidden overflow-auto border-t border-hairline sm:mx-0 sm:block sm:rounded-lg sm:border">
        {/* 26rem заставляли таблицу уезжать вбок даже в карточке во всю ширину:
            под каждой из них висела горизонтальная полоса. Команды теперь
            переносятся, и столько ширины таблице не нужно. */}
        <table className="w-full min-w-[20rem] text-left text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="px-3 py-1.5 font-semibold w-[1%] whitespace-nowrap">{t.event.colMatch}</th>
              <th className="px-3 py-1.5 font-semibold w-[1%] whitespace-nowrap">{t.event.colResult}</th>
              <th className="px-3 py-1.5 text-center font-semibold text-allianceRed">{t.event.redAlliance}</th>
              <th className="px-3 py-1.5 text-center font-semibold text-allianceBlue">{t.event.blueAlliance}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="align-middle">
              <td className="nums px-3 py-2 font-semibold text-ink w-[1%] whitespace-nowrap">
                {matchLabel(record)}
                <span className="ml-1 text-[12.5px] text-dim">{outcomeMark(record)}</span>
              </td>

              <td className="px-3 py-2 w-[1%] whitespace-nowrap">
                {/* Clicking the score opens how it was scored. */}
                <MatchScoreDialog
                  season={season}
                  code={record.eventCode}
                  matchNumber={record.matchNumber}
                  series={record.series}
                  level={record.level}
                  labels={matchDialogLabels(t)}
                  title={t.event.breakdownTitle}
                  className="nums flex w-16 flex-col gap-1 rounded transition hover:ring-1 hover:ring-crimson/40"
                >
                  <ScoreBar value={redTotal} peak={peak} alliance="red" won={redWon} />
                  <ScoreBar value={blueTotal} peak={peak} alliance="blue" won={blueWon} />
                </MatchScoreDialog>
              </td>

              <td className="px-3 py-2">
                <Side teams={redTeams} alliance="red" won={redWon} season={season} />
              </td>
              <td className="px-3 py-2">
                <Side teams={blueTeams} alliance="blue" won={blueWon} season={season} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/**
 * One alliance of the record match, as a phone shows it: the score as a bar
 * across the full width, the teams underneath it. No column is competing for
 * room with another, so nothing is cut off and nothing scrolls sideways.
 */
function PhoneSide({
  teams,
  total,
  peak,
  alliance,
  won,
  season,
}: {
  teams: { number: number; name: string | null; country: string | null }[];
  total: number | null;
  peak: number;
  alliance: 'red' | 'blue';
  won: boolean;
  season: number;
}) {
  return (
    <div
      className={cx(
        'rounded-lg border p-1.5',
        won
          ? alliance === 'red'
            ? 'border-allianceRed/70 bg-allianceRed/15'
            : 'border-allianceBlue/70 bg-allianceBlue/15'
          : 'border-hairline bg-panel2/40',
      )}
    >
      <ScoreBar value={total} peak={peak} alliance={alliance} won={won} />
      {/* По команде в строке. В две колонки номер и имя делили между собой
          половину и без того узкой ячейки, и от имени оставалось «Pan...». */}
      <div className="mt-1 flex flex-col gap-1">
        {teams.map((team) => (
          <LocaleLink
            key={team.number}
            href={`/${season}/teams/${team.number}`}
            className="flex min-w-0 max-w-full items-center gap-1 rounded bg-void/40 py-0.5 pl-0.5 pr-1.5 transition hover:bg-void"
          >
            <TeamAvatar teamNumber={team.number} season={season} size={20} />
            <span
              className={cx(
                'nums shrink-0 text-[14px] font-bold',
                alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
              )}
            >
              {team.number}
            </span>
            {team.name && <span className="min-w-0 truncate text-[13px] text-muted">{team.name}</span>}
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

/** `P10`, `Q42`, `F2` -- short, and the same shape the match list uses. */
function matchLabel(record: LandingRecord): string {
  const level = (record.level ?? '').toLowerCase();
  if (level.startsWith('qual')) return `Q${record.matchNumber}`;
  if (level.startsWith('prac')) return `Pr${record.matchNumber}`;
  if (level.includes('final')) return `F${record.series || record.matchNumber}`;
  return `P${record.series || record.matchNumber}`;
}

/** Whether the alliance that set the record went on to win the match. */
function outcomeMark(record: LandingRecord): string {
  const ours = record.matchTotal;
  const theirs = record.opponentTotal;
  if (ours === null || theirs === null || ours === theirs) return '';
  return ours > theirs ? '✓' : '✗';
}

function ScoreBar({
  value,
  peak,
  alliance,
  won,
}: {
  value: number | null;
  peak: number;
  alliance: 'red' | 'blue';
  won: boolean;
}) {
  const share = value && value > 0 ? Math.min(1, value / peak) : 0;

  return (
    <span className="relative flex h-5 items-center overflow-hidden rounded bg-panel2">
      <span
        aria-hidden
        className={cx('absolute inset-y-0 left-0', alliance === 'red' ? 'bg-allianceRed/35' : 'bg-allianceBlue/35')}
        style={{ width: `${(share * 100).toFixed(1)}%` }}
      />
      <span
        className={cx(
          'nums relative px-2 text-[13px]',
          won ? 'font-bold' : 'font-semibold',
          alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
        )}
      >
        {value ?? '--'}
      </span>
    </span>
  );
}

function Side({
  teams,
  alliance,
  won,
  season,
}: {
  teams: { number: number; name: string | null; country: string | null }[];
  alliance: 'red' | 'blue';
  won: boolean;
  season: number;
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap gap-1.5 rounded-lg border p-1.5',
        won
          ? alliance === 'red'
            ? 'border-allianceRed/70 bg-allianceRed/20'
            : 'border-allianceBlue/70 bg-allianceBlue/20'
          : 'border-hairline bg-panel2/40',
      )}
    >
      {teams.length === 0 ? (
        <span className="px-1 text-[13px] text-dim">--</span>
      ) : (
        teams.map((team) => (
          <LocaleLink
            key={team.number}
            href={`/${season}/teams/${team.number}`}
            /* min-w задаёт, когда команды перестают помещаться рядом и встают
               друг под друга. Без него в узкой карточке -- а на главной они
               идут по две в ряд -- каждой доставалась половина и без того
               узкой ячейки, и от названия оставалось «Forev...». Порог
               по содержимому, а не по ширине экрана: одна и та же карточка
               бывает и во всю ширину, и в половину. */
            className="flex min-w-[10.5rem] flex-1 items-center gap-1.5 rounded px-1 py-0.5 transition hover:bg-panel2"
          >
            <TeamAvatar teamNumber={team.number} season={season} size={24} />
            <span className="min-w-0">
              <span
                className={cx(
                  'nums flex items-center gap-1 text-[13.5px] font-bold',
                  won ? 'text-ink' : alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
                )}
              >
                {countryCode(team.country) && (
                  <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
                )}
                {team.number}
              </span>
              {team.name && (
                <span className={cx('block truncate text-[13px] leading-tight', won ? 'text-muted' : 'text-dim')}>
                  {team.name}
                </span>
              )}
            </span>
          </LocaleLink>
        ))
      )}
    </div>
  );
}
