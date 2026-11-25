'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PhaseScoreRow, ScoreValue } from '@/lib/scoreRows';
import type { MatchForecast } from '@/lib/prediction';
import { ForecastPanel, type ForecastLabels } from './ForecastPanel';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { cx } from './ui';

/**
 * A match's score, over the list you were reading.
 *
 * Every match on the site now opens this: the phase totals, then every scoring
 * field with its autonomous and driver-controlled halves side by side. The
 * full page is still one click away and still the thing to share -- this is for
 * checking a score without losing your place.
 *
 * Rendered into `document.body`. Panels on this site use `backdrop-blur`, and a
 * backdrop filter becomes the containing block for `position: fixed` inside it
 * -- so the overlay was confined to the panel it was opened from and the dialog
 * was cut off at its edge.
 */

interface MatchDetail {
  key: string;
  label: string;
  level: string;
  eventName: string;
  red: Side;
  blue: Side;
  rows: PhaseScoreRow[];
  /** Задачи на бонусные RP и кто их выполнил. */
  rp: { key: string; label: string; red: boolean; blue: boolean }[];
  played: boolean;
  forecast: MatchForecast | null;
  participants: { teamNumber: number; teamName: string | null; country: string | null; alliance: 'red' | 'blue' }[];
}

interface Side {
  total: number | null;
  totalNoPenalty: number | null;
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  penalty: number | null;
  /** Очки рейтинга за этот матч; в плей-офф их не начисляют. */
  rankingPoints: number | null;
}

export interface MatchScoreDialogLabels {
  title: string;
  /** Подпись над расчётом у сыгранного матча. */
  byNumbers: string;
  auto: string;
  teleop: string;
  endgame: string;
  penalties: string;
  earned: string;
  /** Подпись строки с очками рейтинга. */
  rp: string;
  total: string;
  item: string;
  red: string;
  blue: string;
  fullPage: string;
  close: string;
  loading: string;
  failed: string;
  /** Wording for the forecast shown on a match not yet played. */
  forecast: ForecastLabels;
}

export function MatchScoreDialog({
  season,
  code,
  matchKey,
  matchNumber,
  series,
  level,
  labels,
  children,
  className,
  title,
}: {
  season: number;
  code: string;
  matchKey?: string;
  matchNumber?: number;
  /** The bracket position, needed when the number is not an identity. */
  series?: number;
  level?: string | null;
  labels: MatchScoreDialogLabels;
  children: React.ReactNode;
  className?: string;
  /** Tooltip for a trigger whose own content does not say what it opens. */
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    // The page behind must not scroll while the dialog is over it.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open || detail) return;

    const params = new URLSearchParams({ season: String(season), code });
    if (matchKey) params.set('key', matchKey);
    if (matchNumber !== undefined) params.set('number', String(matchNumber));
    if (series !== undefined) params.set('series', String(series));
    if (level) params.set('level', level);

    let cancelled = false;
    fetch(`/api/match?${params.toString()}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data: MatchDetail) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [open, detail, season, code, matchKey, matchNumber, series, level]);

  const red = detail?.participants.filter((entry) => entry.alliance === 'red') ?? [];
  const blue = detail?.participants.filter((entry) => entry.alliance === 'blue') ?? [];
  const redWon = (detail?.red.total ?? 0) > (detail?.blue.total ?? 0);
  const blueWon = (detail?.blue.total ?? 0) > (detail?.red.total ?? 0);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} title={title} aria-haspopup="dialog">
        {children}
      </button>

      {open &&
        createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={labels.title}
          className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-void/80 p-3 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="my-auto w-full max-w-2xl rounded-xl border border-hairline bg-panel shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
              <span className="min-w-0 truncate text-[15px] font-bold text-ink">
                {detail ? `${detail.label} — ${labels.title}` : labels.title}
              </span>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label={labels.close}
                className="shrink-0 rounded-md border border-hairline px-2 py-0.5 text-[14px] text-dim transition hover:border-magma/40 hover:text-magma"
              >
                {'✕'}
              </button>
            </div>

            <div className="space-y-3 px-4 py-3">
              {failed ? (
                <p className="py-6 text-center text-[13.5px] text-magma">{labels.failed}</p>
              ) : !detail ? (
                <p className="py-6 text-center text-[13.5px] text-dim">{labels.loading}</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <AllianceHead
                      teams={red}
                      alliance="red"
                      total={detail.red.total}
                      won={redWon}
                      label={labels.red}
                      season={season}
                    />
                    <AllianceHead
                      teams={blue}
                      alliance="blue"
                      total={detail.blue.total}
                      won={blueWon}
                      label={labels.blue}
                      season={season}
                    />
                  </div>

                  {/* Шапка с альянсами и заливка столбца победителя: без них
                      два одинаковых столбца чисел ничего не говорят, пока не
                      вернёшься к карточкам сверху. */}
                  <div className="overflow-hidden rounded-lg border border-hairline">
                    <table className="w-full text-left text-[13.5px]">
                      <thead>
                        <tr>
                          <th className="bg-panel2 px-2 py-1.5" />
                          <th
                            className={cx(
                              'px-2 py-1.5 text-right text-[12px] font-extrabold uppercase tracking-[0.1em]',
                              redWon ? 'bg-allianceRed text-white' : 'bg-panel2 text-allianceRed',
                            )}
                          >
                            {labels.red}
                          </th>
                          <th
                            className={cx(
                              'px-2 py-1.5 text-right text-[12px] font-extrabold uppercase tracking-[0.1em]',
                              blueWon ? 'bg-allianceBlue text-white' : 'bg-panel2 text-allianceBlue',
                            )}
                          >
                            {labels.blue}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="nums divide-y divide-hairline">
                        <Summary
                          label={labels.auto}
                          red={detail.red.auto}
                          blue={detail.blue.auto}
                          redWon={redWon}
                          blueWon={blueWon}
                        />
                        <Summary
                          label={labels.teleop}
                          red={detail.red.teleop}
                          blue={detail.blue.teleop}
                          redWon={redWon}
                          blueWon={blueWon}
                        />
                        <Summary
                          label={labels.endgame}
                          red={detail.red.endgame}
                          blue={detail.blue.endgame}
                          redWon={redWon}
                          blueWon={blueWon}
                        />
                        <Summary
                          label={labels.penalties}
                          red={detail.red.penalty}
                          blue={detail.blue.penalty}
                          tone="scarlet"
                          redWon={redWon}
                          blueWon={blueWon}
                        />
                        {/* Одна строка вместо двух: «93/87» -- счёт на табло и то, что
                            роботы набрали сами. Две отдельные строки чаще всего повторяли
                            одно число: штрафы в большинстве матчей нулевые. */}
                        <Summary
                          label={labels.total}
                          red={detail.red.total}
                          blue={detail.blue.total}
                          redNote={
                            detail.red.totalNoPenalty !== null && detail.red.totalNoPenalty !== detail.red.total
                              ? detail.red.totalNoPenalty
                              : null
                          }
                          blueNote={
                            detail.blue.totalNoPenalty !== null && detail.blue.totalNoPenalty !== detail.blue.total
                              ? detail.blue.totalNoPenalty
                              : null
                          }
                          strong
                          redWon={redWon}
                          blueWon={blueWon}
                        />
                        {/* Счёт говорит, кто сыграл сильнее; RP -- что это дало в таблице.
                            В плей-офф очки рейтинга не начисляют, и строки там нет. */}
                        {detail.level === 'qualification' &&
                          (detail.red.rankingPoints !== null || detail.blue.rankingPoints !== null) && (
                            <Summary
                              label={labels.rp}
                              red={detail.red.rankingPoints}
                              blue={detail.blue.rankingPoints}
                              strong
                              redWon={redWon}
                              blueWon={blueWon}
                            />
                          )}
                      </tbody>
                    </table>
                  </div>

                  {/* Задачи на бонусные RP -- строкой значков, а не тремя строками
                      с галочками посреди чисел: они не очки, и стоять в таблице
                      счёта им незачем. */}
                  {detail.rp.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <RpFlags flags={detail.rp} alliance="red" />
                      <RpFlags flags={detail.rp} alliance="blue" />
                    </div>
                  )}

                  {/* Расчёт -- только у несыгранного матча, где он и есть всё,
                      что можно сказать. У сыгранного ответ -- счёт, а два абзаца про
                      ожидаемые очки под ним только удлиняли окно. На странице
                      прогнозов он как был, там и остался. */}
                  {detail.forecast && !detail.played && (
                    <ForecastPanel
                      forecast={detail.forecast}
                      redLabel={labels.red}
                      blueLabel={labels.blue}
                      labels={labels.forecast}
                    />
                  )}

                  {detail.rows.length > 0 && (
                    <div className="scroll-thin overflow-auto rounded-lg border border-hairline">
                      <table className="w-full text-left text-[13px]">
                        <thead className="bg-panel2 text-dim">
                          <tr>
                            <th className="px-2 py-1.5 font-semibold">{labels.item}</th>
                            <th className="px-2 py-1.5 text-right font-semibold text-allianceRed">{labels.auto}</th>
                            <th className="px-2 py-1.5 text-right font-semibold text-allianceRed">{labels.teleop}</th>
                            <th className="px-2 py-1.5 text-right font-semibold text-allianceBlue">{labels.auto}</th>
                            <th className="px-2 py-1.5 text-right font-semibold text-allianceBlue">{labels.teleop}</th>
                          </tr>
                        </thead>
                        <tbody className="nums divide-y divide-hairline">
                          {detail.rows.map((row) => (
                            <tr key={row.key} className="transition-colors hover:bg-panel2/60">
                              <td className="px-2 py-1.5 text-muted">{row.label}</td>
                              {row.phased ? (
                                <>
                                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} />
                                  <Cell value={row.redTele} other={row.blueTele} alliance="red" won={redWon} />
                                  <Cell value={row.blueAuto} other={row.redAuto} alliance="blue" won={blueWon} />
                                  <Cell value={row.blueTele} other={row.redTele} alliance="blue" won={blueWon} />
                                </>
                              ) : (
                                <>
                                  {/* A whole-match figure has no phase to split
                                      it into, so it spans both columns. */}
                                  <Cell value={row.redAuto} other={row.blueAuto} alliance="red" won={redWon} span />
                                  <Cell value={row.blueAuto} other={row.redAuto} alliance="blue" won={blueWon} span />
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <LocaleLink
                    href={`/${season}/events/${code}/matches/${encodeURIComponent(detail.key)}`}
                    // Next prefetches every link that scrolls into view, and a schedule is
                    // a hundred of them: a hundred requests for pages almost nobody opens,
                    // fired while someone is only reading the scores.
                    prefetch={false}
                    className="block text-right text-[13px] font-semibold text-crimson transition hover:underline"
                  >
                    {labels.fullPage} {'→'}
                  </LocaleLink>
                </>
              )}
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}

function AllianceHead({
  teams,
  alliance,
  total,
  won,
  label,
  season,
}: {
  teams: { teamNumber: number; teamName: string | null; country: string | null }[];
  alliance: 'red' | 'blue';
  total: number | null;
  won: boolean;
  label: string;
  season: number;
}) {
  return (
    <div
      className={cx(
        'rounded-lg border p-2',
        alliance === 'red'
          ? won
            ? 'border-allianceRed/70 bg-allianceRed/20'
            : 'border-allianceRed/40 bg-allianceRed/5'
          : won
            ? 'border-allianceBlue/70 bg-allianceBlue/20'
            : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('label', alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{label}</span>
        <span className="nums text-xl font-bold text-ink">{total ?? '--'}</span>
      </div>
      <div className="mt-1.5 space-y-1">
        {teams.map((team) => (
          <LocaleLink
            key={team.teamNumber}
            href={`/${season}/teams/${team.teamNumber}`}
            className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 transition hover:bg-panel2"
          >
            <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
            {countryCode(team.country) && (
              <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
            )}
            <span className="nums text-[13px] font-bold text-ink">{team.teamNumber}</span>
            <span className="min-w-0 truncate text-[12.5px] text-dim">{team.teamName ?? ''}</span>
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

/**
 * Задачи на бонусные RP одного альянса.
 *
 * Выполненная горит цветом альянса, невыполненная приглушена, -- сразу
 * видно, сколько бонусных очков и за что.
 */
function RpFlags({
  flags,
  alliance,
}: {
  flags: { key: string; label: string; red: boolean; blue: boolean }[];
  alliance: 'red' | 'blue';
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap gap-1 rounded-lg border p-1.5',
        alliance === 'red'
          ? 'border-allianceRed/40 bg-allianceRed/[0.07]'
          : 'border-allianceBlue/40 bg-allianceBlue/[0.07]',
      )}
    >
      {flags.map((flag) => {
        const earned = alliance === 'red' ? flag.red : flag.blue;
        return (
          <span
            key={flag.key}
            title={flag.label}
            className={cx(
              'rounded border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em]',
              earned
                ? alliance === 'red'
                  ? 'border-allianceRed/70 bg-allianceRed/25 text-allianceRed'
                  : 'border-allianceBlue/70 bg-allianceBlue/25 text-allianceBlue'
                : 'border-hairline text-dim/60 line-through',
            )}
          >
            {flag.label}
          </span>
        );
      })}
    </div>
  );
}

function Summary({
  label,
  red,
  blue,
  strong,
  tone,
  redNote,
  blueNote,
  redWon,
  blueWon,
}: {
  label: string;
  red: number | null;
  blue: number | null;
  strong?: boolean;
  tone?: 'scarlet';
  /** Второе число через дробь: счёт без штрафов соперника. */
  redNote?: number | null;
  blueNote?: number | null;
  redWon?: boolean;
  blueWon?: boolean;
}) {
  /**
   * Столбец победителя залит целиком, а не подкрашены отдельные числа.
   *
   * Подкрашивать по строке («здесь больше красный, здесь синий») -- значит
   * рассказывать про каждую графу по отдельности; залитый столбец отвечает
   * на единственный вопрос, с которым сюда приходят: кто выиграл.
   */
  const cell = (won: boolean | undefined, alliance: 'red' | 'blue') =>
    cx(
      'px-2 py-1.5 text-right',
      won
        ? cx('font-bold text-white', alliance === 'red' ? 'bg-allianceRed/85' : 'bg-allianceBlue/85')
        : strong
          ? 'font-bold text-ink'
          : tone === 'scarlet'
            ? 'text-scarlet'
            : 'text-muted',
    );

  return (
    <tr>
      <td className="px-2 py-1.5 text-muted">{label}</td>
      <td className={cell(redWon, 'red')}>
        {red ?? '--'}
        {typeof redNote === 'number' && <span className="font-normal opacity-70">/{redNote}</span>}
      </td>
      <td className={cell(blueWon, 'blue')}>
        {blue ?? '--'}
        {typeof blueNote === 'number' && <span className="font-normal opacity-70">/{blueNote}</span>}
      </td>
    </tr>
  );
}

function Cell({
  value,
  other,
  alliance,
  span,
  won,
}: {
  value: ScoreValue;
  other: ScoreValue;
  alliance: 'red' | 'blue';
  span?: boolean;
  /** Этот альянс выиграл матч -- его столбцы залиты, как и в сводке. */
  won?: boolean;
}) {
  const ahead = typeof value === 'number' && typeof other === 'number' && value > other;

  return (
    <td
      colSpan={span ? 2 : undefined}
      className={cx(
        'px-2 py-1.5 text-right',
        won
          ? cx('text-white', alliance === 'red' ? 'bg-allianceRed/75' : 'bg-allianceBlue/75', ahead && 'font-bold')
          : ahead
            ? alliance === 'red'
              ? 'font-bold text-allianceRed'
              : 'font-bold text-allianceBlue'
            : 'text-ink',
      )}
    >
      {value === null ? '--' : typeof value === 'boolean' ? (value ? '✓' : '✗') : value}
    </td>
  );
}
