'use client';

import { useState } from 'react';
import { LocaleLink } from '@/components/LocaleLink';
import type { EventScoutingData, ScoutAllianceRow, ScoutTeamRow, ScoutTopMatchRow } from '@/lib/scouting';
import { MatchScoreDialog, type MatchScoreDialogLabels } from './MatchScoreDialog';
import { TeamAvatar } from './TeamAvatar';
import { Empty, Panel, cx, fmt } from './ui';

/**
 * Скаутинг турнира: четыре таблицы под одним переключателем.
 *
 * Раньше здесь был список участников с их местом -- то же, что в таблице
 * рядом, но без цифр. Скаутинг нужен, чтобы выбирать партнёров, а для этого
 * нужно четыре разных взгляда: с чем приехали, что показали, как сыграли
 * альянсы и где вообще набирали.
 *
 * Все четыре считаются на сервере и приходят вместе: двадцать строк на
 * таблицу -- это килобайты, а переключение без запроса к серверу
 * мгновенное, что для скаутинга между матчами и важно.
 */

export interface ScoutingLabels {
  pre: string;
  qual: string;
  playoff: string;
  topMatch: string;
  /** Пояснение к переключателю: чем четыре таблицы отличаются. */
  note: string;
  oprRank: string;
  team: string;
  predicted: string;
  predictedHint: string;
  luck: string;
  luckHint: string;
  deltaQual: string;
  deltaQualHint: string;
  rpRank: string;
  from: string;
  noPrior: string;
  seed: string;
  qualOpr: string;
  playoffOpr: string;
  individual: string;
  combined: string;
  multiplier: string;
  multiplierHint: string;
  playoffOprHint: string;
  record: string;
  npPts: string;
  totalPts: string;
  autoPts: string;
  telePts: string;
  match: string;
  surrogateNote: string;
  emptyPre: string;
  emptyPlayoff: string;
  emptyMatches: string;
}

type View = 'pre' | 'qual' | 'playoff' | 'top';

export function EventScouting({
  data,
  season,
  code,
  labels,
  dialogLabels,
}: {
  data: EventScoutingData;
  season: number;
  code: string;
  labels: ScoutingLabels;
  dialogLabels: MatchScoreDialogLabels;
}) {
  /**
   * Открывается то, что на этом турнире уже есть.
   *
   * До первого матча единственное содержательное -- предсезонные цифры; после
   * него на них смотрят редко, и держать их первыми значило бы встречать
   * открывшего вкладку таблицей вчерашнего дня.
   */
  const [view, setView] = useState<View>(data.qual.some((row) => row.npOpr !== null) ? 'qual' : 'pre');

  const tabs: { id: View; label: string; available: boolean }[] = [
    { id: 'pre', label: labels.pre, available: true },
    { id: 'qual', label: labels.qual, available: data.qual.some((row) => row.npOpr !== null) },
    { id: 'playoff', label: labels.playoff, available: data.alliances.length > 0 },
    { id: 'top', label: labels.topMatch, available: data.topMatches.length > 0 },
  ];

  return (
    <div className="space-y-2.5">
      <div
        role="group"
        aria-label={labels.note}
        title={labels.note}
        className="scroll-thin flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-xl border border-hairline bg-panel2 p-0.5"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={view === tab.id}
            disabled={!tab.available}
            onClick={() => setView(tab.id)}
            className={cx(
              'shrink-0 rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition sm:px-3 sm:text-[14px]',
              !tab.available
                ? 'cursor-not-allowed text-dim/50'
                : view === tab.id
                  ? 'bg-crimsonDeep text-white'
                  : 'text-muted hover:bg-panel hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {view === 'pre' && <TeamTable rows={data.pre} mode="pre" season={season} labels={labels} />}
      {view === 'qual' && <TeamTable rows={data.qual} mode="qual" season={season} labels={labels} />}
      {view === 'playoff' && <AllianceTable rows={data.alliances} season={season} labels={labels} />}
      {view === 'top' && (
        <TopMatchTable
          rows={data.topMatches}
          season={season}
          code={code}
          labels={labels}
          dialogLabels={dialogLabels}
        />
      )}
    </div>
  );
}

/** Знак расхождения: плюс зелёным, минус красным, ноль серым. */
function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-dim">--</span>;
  if (value === 0) return <span className="text-dim">0</span>;
  return (
    <span className={value > 0 ? 'font-bold text-emerald' : 'font-bold text-blush'}>
      {value > 0 ? '+' : ''}
      {value}
    </span>
  );
}

function TeamTable({
  rows,
  mode,
  season,
  labels,
}: {
  rows: ScoutTeamRow[];
  mode: 'pre' | 'qual';
  season: number;
  labels: ScoutingLabels;
}) {
  if (rows.length === 0) {
    return (
      <Panel>
        <Empty>{labels.emptyPre}</Empty>
      </Panel>
    );
  }

  const withNumbers = rows.filter((row) => row.npOpr !== null).length;

  /**
   * Расчётное место -- только когда расписание опубликовано.
   *
   * До публикации считать его не из чего, и две колонки прочерков на
   * предсезонной таблице выглядели бы поломкой, а не ожиданием.
   */
  const hasSim = rows.some((row) => row.predictedRank !== null);

  return (
    <Panel bodyClassName="p-0">
      {/* Телефон: строка вместо таблицы.
          Семь колонок на экране в 375 точек не помещаются никак -- таблица
          уезжала вбок, и npOPR, ради которого в неё и заходят, оказывался за
          краем. Здесь те же данные в две строки: сверху команда и её npOPR,
          снизу остальные числа подписями. Прокрутки нет, ничего не скрыто. */}
      <ul className="divide-y divide-hairline sm:hidden">
        {rows.map((row) => (
          <li key={row.teamNumber} className="px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={cx(
                  'nums w-6 shrink-0 text-[13px] font-bold',
                  row.oprRank !== null && row.oprRank <= 4 ? 'text-blush' : 'text-dim',
                )}
              >
                {row.oprRank ?? '--'}
              </span>

              <LocaleLink
                href={`/${season}/teams/${row.teamNumber}`}
                className="flex min-w-0 flex-1 items-center gap-1.5"
              >
                <TeamAvatar teamNumber={row.teamNumber} season={season} size={24} />
                <span className="nums shrink-0 text-[14px] font-bold text-ink">{row.teamNumber}</span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] text-muted">{row.name ?? ''}</span>
              </LocaleLink>

              <span className="nums shrink-0 text-[15px] font-bold text-ink">{fmt(row.npOpr, 0)}</span>
            </div>

            <div className="nums mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-8 text-[12.5px] text-dim">
              <span>
                auOPR <span className="font-semibold text-muted">{fmt(row.autoOpr, 0)}</span>
              </span>
              <span>
                teOPR <span className="font-semibold text-muted">{fmt(row.teleOpr, 0)}</span>
              </span>
              {hasSim && (
                <>
                  <span>
                    {labels.predicted} <span className="font-semibold text-muted">{row.predictedRank ?? '--'}</span>
                  </span>
                  <span>
                    {labels.luck} <Delta value={row.luck} />
                  </span>
                  {mode === 'qual' && (
                    <span>
                      {labels.deltaQual} <Delta value={row.delta} />
                    </span>
                  )}
                </>
              )}
              {mode === 'qual' && (
                <span>
                  {labels.rpRank}{' '}
                  <span className="font-semibold text-muted">
                    {row.actualRank !== null ? `#${row.actualRank}` : '--'}
                  </span>
                </span>
              )}
              {mode === 'pre' && row.from && (
                <span>
                  {labels.from} <span className="font-semibold text-muted">{row.from}</span>
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="scroll-thin hidden overflow-auto sm:block">
        <table className="w-full min-w-[34rem] text-left text-[13.5px]">
          <thead className="sticky top-0 z-10 bg-panel2 text-dim">
            <tr>
              <th className="px-2 py-2 font-semibold sm:px-3">{labels.oprRank}</th>
              <th className="px-2 py-2 font-semibold sm:px-3">{labels.team}</th>
              <th className="px-2 py-2 text-right font-semibold">npOPR</th>
              <th className="px-2 py-2 text-right font-semibold">auOPR</th>
              <th className="px-2 py-2 text-right font-semibold">teOPR</th>
              {hasSim && (
                <>
                  <th className="px-2 py-2 text-right font-semibold" title={labels.predictedHint}>
                    {labels.predicted}
                  </th>
                  {/* Везение с расписанием -- в обеих таблицах: до турнира
                      оно говорит, кому достался лёгкий жребий, после --
                      кого он тащил или топил весь турнир. */}
                  <th className="px-2 py-2 text-right font-semibold" title={labels.luckHint}>
                    {labels.luck}
                  </th>
                  {mode === 'qual' && (
                    <th className="px-2 py-2 text-right font-semibold" title={labels.deltaQualHint}>
                      {labels.deltaQual}
                    </th>
                  )}
                </>
              )}
              {mode === 'qual' && (
                <th className="px-2 py-2 text-right font-semibold sm:px-3">{labels.rpRank}</th>
              )}
              {mode === 'pre' && <th className="px-2 py-2 text-right font-semibold sm:px-3">{labels.from}</th>}
            </tr>
          </thead>

          <tbody className="nums divide-y divide-hairline">
            {rows.map((row) => (
              <tr key={row.teamNumber} className="transition-colors hover:bg-panel2/60">
                <td
                  className={cx(
                    'px-2 py-2 font-bold sm:px-3',
                    row.oprRank !== null && row.oprRank <= 4 ? 'text-blush' : 'text-dim',
                  )}
                >
                  {row.oprRank ?? '--'}
                </td>

                <td className="px-2 py-2 sm:px-3">
                  <LocaleLink
                    href={`/${season}/teams/${row.teamNumber}`}
                    className="flex min-w-0 items-center gap-1.5 transition hover:text-crimsonText"
                  >
                    <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                    <span className="font-bold text-ink">{row.teamNumber}</span>
                    <span className="min-w-0 max-w-[10rem] truncate text-muted">{row.name ?? ''}</span>
                  </LocaleLink>
                </td>

                <td className="px-2 py-2 text-right font-bold text-ink">{fmt(row.npOpr, 0)}</td>
                <td className="px-2 py-2 text-right text-muted">{fmt(row.autoOpr, 0)}</td>
                <td className="px-2 py-2 text-right text-muted">{fmt(row.teleOpr, 0)}</td>
                {hasSim && (
                  <>
                    <td className="px-2 py-2 text-right text-muted">{row.predictedRank ?? '--'}</td>
                    <td className="px-2 py-2 text-right">
                      <Delta value={row.luck} />
                    </td>
                    {mode === 'qual' && (
                      <td className="px-2 py-2 text-right">
                        <Delta value={row.delta} />
                      </td>
                    )}
                  </>
                )}

                {mode === 'qual' && (
                  <td className="px-2 py-2 text-right text-muted sm:px-3">
                    {row.actualRank !== null ? `#${row.actualRank}` : '--'}
                  </td>
                )}
                {mode === 'pre' && (
                  <td className="px-2 py-2 text-right text-[12.5px] text-dim sm:px-3">{row.from ?? '--'}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode === 'pre' && withNumbers < rows.length && (
        <p className="border-t border-hairline px-3 py-2 text-[12.5px] text-dim">
          {labels.noPrior.replace('{count}', String(rows.length - withNumbers))}
        </p>
      )}
    </Panel>
  );
}

function AllianceTable({
  rows,
  season,
  labels,
}: {
  rows: ScoutAllianceRow[];
  season: number;
  labels: ScoutingLabels;
}) {
  if (rows.length === 0) {
    return (
      <Panel>
        <Empty>{labels.emptyPlayoff}</Empty>
      </Panel>
    );
  }

  return (
    <Panel bodyClassName="p-0">
      {/* Телефон: карточка на альянс. Таблица здесь двухэтажная -- «свой» и
          «сумма» под общими шапками, -- и на узком экране от неё оставалась
          одна колонка посева. */}
      <ul className="divide-y divide-hairline sm:hidden">
        {rows.map((alliance) => (
          <li key={alliance.seed} className="px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="nums grid h-6 w-6 shrink-0 place-items-center rounded-md bg-crimsonDeep text-[13px] font-extrabold text-white">
                {alliance.seed}
              </span>
              <span className="nums text-[13px] text-dim">
                {alliance.wins}-{alliance.losses}
              </span>
              <span
                className={cx(
                  'nums ml-auto text-[15px] font-bold',
                  alliance.multiplier === null
                    ? 'text-dim'
                    : alliance.multiplier >= 1
                      ? 'text-emerald'
                      : 'text-blush',
                )}
                title={labels.multiplierHint}
              >
                {labels.multiplier} {alliance.multiplier === null ? '--' : alliance.multiplier.toFixed(2)}
              </span>
            </div>

            <ul className="mt-1.5 space-y-1">
              {alliance.teams.map((team) => (
                <li key={team.teamNumber} className="flex items-center gap-1.5">
                  <LocaleLink
                    href={`/${season}/teams/${team.teamNumber}`}
                    className="flex min-w-0 flex-1 items-center gap-1.5"
                  >
                    <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
                    <span className="nums shrink-0 text-[13.5px] font-bold text-ink">{team.teamNumber}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{team.name ?? ''}</span>
                  </LocaleLink>
                  <span className="nums shrink-0 text-[13px] text-ink">{fmt(team.qualOpr, 0)}</span>
                  <span className="shrink-0 text-[12px] text-dim" aria-hidden>
                    {'→'}
                  </span>
                  <span className="nums w-8 shrink-0 text-right text-[13px] text-muted">
                    {fmt(team.playoffOpr, 0)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="nums mt-1.5 flex flex-wrap gap-x-3 text-[12.5px] text-dim">
              <span>
                {labels.qualOpr} <span className="font-semibold text-muted">{fmt(alliance.qualCombined, 0)}</span>
              </span>
              <span>
                {labels.playoffOpr}{' '}
                <span className="font-semibold text-muted">{fmt(alliance.playoffCombined, 0)}</span>
              </span>
            </div>
          </li>
        ))}
      </ul>

      <div className="scroll-thin hidden overflow-auto sm:block">
        <table className="w-full min-w-[34rem] text-left text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="px-2 py-1.5 font-semibold sm:px-3" rowSpan={2}>
                {labels.seed}
              </th>
              <th className="px-2 py-1.5 font-semibold sm:px-3" rowSpan={2}>
                {labels.team}
              </th>
              <th className="px-2 py-1.5 text-center font-semibold" colSpan={2}>
                {labels.qualOpr}
              </th>
              <th className="px-2 py-1.5 text-center font-semibold" colSpan={2} title={labels.playoffOprHint}>
                {labels.playoffOpr}
              </th>
              <th className="px-2 py-1.5 text-right font-semibold" rowSpan={2} title={labels.multiplierHint}>
                {labels.multiplier}
              </th>
              <th className="px-2 py-1.5 text-right font-semibold sm:px-3" rowSpan={2}>
                {labels.record}
              </th>
            </tr>
            <tr className="text-[12px]">
              <th className="px-2 pb-1.5 text-right font-semibold">{labels.individual}</th>
              <th className="px-2 pb-1.5 text-right font-semibold">{labels.combined}</th>
              <th className="px-2 pb-1.5 text-right font-semibold">{labels.individual}</th>
              <th className="px-2 pb-1.5 text-right font-semibold">{labels.combined}</th>
            </tr>
          </thead>

          <tbody className="nums divide-y divide-hairline">
            {rows.map((alliance) =>
              alliance.teams.map((team, index) => (
                <tr
                  key={`${alliance.seed}-${team.teamNumber}`}
                  className={cx(
                    'transition-colors hover:bg-panel2/60',
                    index > 0 && 'border-t-0 border-dashed',
                  )}
                >
                  {index === 0 && (
                    <td
                      className="px-2 py-2 align-top sm:px-3"
                      rowSpan={alliance.teams.length}
                    >
                      <span className="grid h-6 w-6 place-items-center rounded-md bg-crimsonDeep text-[13px] font-extrabold text-white">
                        {alliance.seed}
                      </span>
                    </td>
                  )}

                  <td className="px-2 py-1.5 sm:px-3">
                    <LocaleLink
                      href={`/${season}/teams/${team.teamNumber}`}
                      className="flex min-w-0 items-center gap-1.5 transition hover:text-crimsonText"
                    >
                      <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
                      <span className="font-bold text-ink">{team.teamNumber}</span>
                      <span className="min-w-0 max-w-[9rem] truncate text-muted">{team.name ?? ''}</span>
                    </LocaleLink>
                  </td>

                  <td className="px-2 py-1.5 text-right font-semibold text-ink">{fmt(team.qualOpr, 0)}</td>
                  {index === 0 && (
                    <td className="px-2 py-1.5 text-right font-bold text-ink" rowSpan={alliance.teams.length}>
                      {fmt(alliance.qualCombined, 0)}
                    </td>
                  )}

                  <td className="px-2 py-1.5 text-right text-muted">{fmt(team.playoffOpr, 0)}</td>
                  {index === 0 && (
                    <td className="px-2 py-1.5 text-right font-bold text-ink" rowSpan={alliance.teams.length}>
                      {fmt(alliance.playoffCombined, 0)}
                    </td>
                  )}

                  {index === 0 && (
                    <td
                      className={cx(
                        'px-2 py-1.5 text-right font-bold',
                        alliance.multiplier === null
                          ? 'text-dim'
                          : alliance.multiplier >= 1
                            ? 'text-emerald'
                            : 'text-blush',
                      )}
                      rowSpan={alliance.teams.length}
                    >
                      {alliance.multiplier === null ? '--' : alliance.multiplier.toFixed(2)}
                    </td>
                  )}

                  {index === 0 && (
                    <td className="px-2 py-1.5 text-right text-muted sm:px-3" rowSpan={alliance.teams.length}>
                      {alliance.wins}-{alliance.losses}
                    </td>
                  )}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function TopMatchTable({
  rows,
  season,
  code,
  labels,
  dialogLabels,
}: {
  rows: ScoutTopMatchRow[];
  season: number;
  code: string;
  labels: ScoutingLabels;
  dialogLabels: MatchScoreDialogLabels;
}) {
  if (rows.length === 0) {
    return (
      <Panel>
        <Empty>{labels.emptyMatches}</Empty>
      </Panel>
    );
  }

  return (
    <Panel bodyClassName="p-0">
      {/* Телефон: матч строкой. Сверху альянс и его счёт без штрафных,
          снизу остальные числа подписями -- вместо семи колонок, из которых
          на экран попадали две. */}
      <ul className="divide-y divide-hairline sm:hidden">
        {rows.map((row) => (
          <li key={`${row.matchKey}-${row.place}`} className="px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className={cx('nums w-5 shrink-0 text-[13px] font-bold', row.place <= 3 ? 'text-blush' : 'text-dim')}>
                {row.place}
              </span>

              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                {row.teams.map((team) => (
                  <LocaleLink
                    key={team.teamNumber}
                    href={`/${season}/teams/${team.teamNumber}`}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
                    <span className="nums shrink-0 text-[13.5px] font-bold text-ink">{team.teamNumber}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{team.name ?? ''}</span>
                  </LocaleLink>
                ))}
              </span>

              <span className="nums shrink-0 text-[16px] font-bold text-ink">{row.npPoints}</span>
            </div>

            <div className="nums mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-7 text-[12.5px] text-dim">
              <span>
                {labels.totalPts} <span className="font-semibold text-muted">{row.totalPoints ?? '--'}</span>
              </span>
              <span>
                {labels.autoPts} <span className="font-semibold text-muted">{row.autoPoints ?? '--'}</span>
              </span>
              <span>
                {labels.telePts} <span className="font-semibold text-muted">{row.telePoints ?? '--'}</span>
              </span>
              <MatchScoreDialog
                season={season}
                code={code}
                matchKey={row.matchKey}
                labels={dialogLabels}
                title={dialogLabels.title}
                className="font-bold text-muted underline underline-offset-4"
              >
                {row.matchLabel}
              </MatchScoreDialog>
            </div>
          </li>
        ))}
      </ul>

      <div className="scroll-thin hidden overflow-auto sm:block">
        <table className="w-full min-w-[32rem] text-left text-[13.5px]">
          <thead className="sticky top-0 z-10 bg-panel2 text-dim">
            <tr>
              <th className="px-2 py-2 font-semibold sm:px-3">#</th>
              <th className="px-2 py-2 font-semibold sm:px-3">{labels.team}</th>
              <th className="px-2 py-2 text-right font-semibold">{labels.npPts}</th>
              <th className="px-2 py-2 text-right font-semibold">{labels.totalPts}</th>
              <th className="px-2 py-2 text-right font-semibold">{labels.autoPts}</th>
              <th className="px-2 py-2 text-right font-semibold">{labels.telePts}</th>
              <th className="px-2 py-2 text-right font-semibold sm:px-3">{labels.match}</th>
            </tr>
          </thead>

          <tbody className="nums divide-y divide-hairline">
            {rows.map((row) => (
              <tr key={`${row.matchKey}-${row.place}`} className="transition-colors hover:bg-panel2/60">
                <td className={cx('px-2 py-2 font-bold sm:px-3', row.place <= 3 ? 'text-blush' : 'text-dim')}>
                  {row.place}
                </td>

                <td className="px-2 py-2 sm:px-3">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {row.teams.map((team) => (
                      <LocaleLink
                        key={team.teamNumber}
                        href={`/${season}/teams/${team.teamNumber}`}
                        className="flex min-w-0 items-center gap-1 transition hover:text-crimsonText"
                      >
                        <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
                        <span className="font-bold text-ink">{team.teamNumber}</span>
                        <span className="min-w-0 max-w-[7rem] truncate text-muted">{team.name ?? ''}</span>
                      </LocaleLink>
                    ))}
                  </span>
                </td>

                <td className="px-2 py-2 text-right font-bold text-ink">{row.npPoints}</td>
                <td className="px-2 py-2 text-right text-muted">{row.totalPoints ?? '--'}</td>
                <td className="px-2 py-2 text-right text-muted">{row.autoPoints ?? '--'}</td>
                <td className="px-2 py-2 text-right text-muted">{row.telePoints ?? '--'}</td>

                <td className="px-2 py-2 text-right sm:px-3">
                  <MatchScoreDialog
                    season={season}
                    code={code}
                    matchKey={row.matchKey}
                    labels={dialogLabels}
                    title={dialogLabels.title}
                    className="font-semibold text-muted underline-offset-4 transition hover:text-crimsonText hover:underline"
                  >
                    {row.matchLabel}
                  </MatchScoreDialog>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-hairline px-3 py-2 text-[12.5px] text-dim">{labels.surrogateNote}</p>
    </Panel>
  );
}
