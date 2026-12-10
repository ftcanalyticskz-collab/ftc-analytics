'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { MatchParticipant, MatchRecord } from '@/lib/types';
import { markKey, type EventRecordMarks, type RecordMarkKind } from '@/lib/recordMarks';
import { Empty, Panel, cx } from './ui';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { MatchScoreDialog } from './MatchScoreDialog';
import { matchDialogLabels } from '@/lib/matchDialog';
import { matchClock } from '@/lib/matchClock';
import { cardFor, type CardKind, type MatchCard } from '@/lib/cards';
import {
  allianceBlockClass,
  allianceHoverClass,
  allianceNameClass,
  allianceNumberClass,
} from '@/lib/alliance';

/**
 * The match list of an event, read as two alliances facing each other.
 *
 * A flat "124 vs 11" row makes you work out who won and who played with whom.
 * Here each alliance is a block of its own teams, the winning block is filled,
 * and the two scores sit side by side as bars -- the shape of the result is
 * visible before any number is read.
 */
export function MatchBoard({
  title,
  matches,
  season,
  code,
  empty,
  marks,
  cards,
  t,
}: {
  title: string;
  matches: MatchRecord[];
  season: number;
  code: string;
  empty: string;
  /** Season records set at this event, by match number. */
  marks?: EventRecordMarks;
  /**
   * Карточки по ключу матча -- из админки, потому что провайдеры их
   * не публикуют.
   */
  cards?: Record<string, MatchCard[]>;
  t: Dict;
}) {
  const params = useSearchParams();
  const digits = params.get('find') ?? '';
  const mode = params.get('mode') === 'filter' ? 'filter' : params.get('mode') === 'highlight' ? 'highlight' : null;
  const hasTeam = (match: MatchRecord) =>
    digits.length > 0 && match.participants.some((entry) => String(entry.teamNumber).includes(digits));

  const rows = useMemo(
    () => (mode === 'filter' && digits.length > 0 ? matches.filter(hasTeam) : matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [matches, mode, digits],
  );

  if (rows.length === 0) {
    return (
      <Panel title={title}>
        <Empty>{empty}</Empty>
      </Panel>
    );
  }

  return (
    <Panel title={`${title} (${rows.length})`} bodyClassName="p-0">
      {/* Телефон: карточки. */}
      <ul className="divide-y divide-hairline sm:hidden">
        {rows.map((match) => {
          const red = match.participants.filter((entry) => entry.alliance === 'red');
          const blue = match.participants.filter((entry) => entry.alliance === 'blue');
          const redScore = match.red.total;
          const blueScore = match.blue.total;
          const decided = redScore !== null && blueScore !== null;
          const peak = Math.max(redScore ?? 0, blueScore ?? 0, 1);
          const rowMarks = marks?.get(markKey(match.level, match.series, match.matchNumber)) ?? [];
          /**
           * Матч из расписания, а не сыгранный.
           *
           * Расписание выходит до первого матча, и весь список стоял с пустыми
           * полосами «--» и кнопкой «RESULT», которая открывала пустой разбор.
           * У такого матча есть ровно одна цифра, которую ищут, -- когда он идёт.
           */
          const pending = !match.played && !decided;
          const when = matchClock(match.scheduledAt);
          const matchCards = cards?.[match.key];
          // RP есть только в квалификации: в сетке их не начисляют.
          const qual = match.level === 'qualification';
          const found = mode === 'highlight' && hasTeam(match);

          return (
            <li key={match.key} className={cx('space-y-1.5 px-2.5 py-2', found && 'bg-emerald/15')}>
              <div className="flex items-center gap-2">
                <MatchScoreDialog
                  season={season}
                  code={code}
                  matchKey={match.key}
                  labels={matchDialogLabels(t)}
                  title={t.event.breakdownTitle}
                  className="nums shrink-0 text-[13.5px] font-bold text-ink"
                >
                  {match.label}
                </MatchScoreDialog>

                {rowMarks.map((mark) => (
                  <span
                    key={mark.kind}
                    className={cx(
                      'shrink-0 rounded border px-1 py-0 text-[11px] font-bold uppercase tracking-[0.08em]',
                      markClass(mark.kind),
                    )}
                  >
                    {markLabel(mark.kind, t)}
                  </span>
                ))}

                {pending ? (
                  <span className="ml-auto flex shrink-0 items-baseline gap-1 rounded-md border border-crimson/35 bg-crimson/10 px-2 py-0.5">
                    <span className="nums text-[13px] font-bold text-crimsonText">{when ? when.time : '--'}</span>
                    {when && <span className="nums text-[10.5px] font-semibold text-dim">{when.day}</span>}
                    {match.field && <span className="text-[10.5px] text-dim">{match.field}</span>}
                  </span>
                ) : (
                  <MatchScoreDialog
                    season={season}
                    code={code}
                    matchKey={match.key}
                    labels={matchDialogLabels(t)}
                    className="ml-auto shrink-0 rounded-md border border-hairline px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted"
                    title={t.event.breakdownTitle}
                  >
                    {t.event.colResult}
                  </MatchScoreDialog>
                )}
              </div>

              <PhoneAlliance
                teams={red}
                alliance="red"
                score={redScore}
                peak={peak}
                won={decided && (redScore ?? 0) > (blueScore ?? 0)}
                pending={pending}
                rp={qual ? match.red.rankingPoints : null}
                cards={matchCards}
                labels={t.admin}
                season={season}
              />
              <PhoneAlliance
                teams={blue}
                alliance="blue"
                score={blueScore}
                peak={peak}
                won={decided && (blueScore ?? 0) > (redScore ?? 0)}
                pending={pending}
                rp={qual ? match.blue.rankingPoints : null}
                cards={matchCards}
                labels={t.admin}
                season={season}
              />

              {/* Прогноз имеет смысл ровно до матча, и искать его руками во вкладке
                  на пятьдесят карточек никто не станет: ссылка ведёт сразу на свою. */}
              {pending && <ForecastLink season={season} code={code} matchKey={match.key} t={t} />}
            </li>
          );
        })}
      </ul>

      <div className="scroll-thin hidden overflow-auto sm:block">
        <table className="w-full text-left text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="px-3 py-2 font-semibold w-[1%] whitespace-nowrap">{t.event.colMatch}</th>
              <th className="px-3 py-2 font-semibold w-[1%] whitespace-nowrap">{t.event.colResult}</th>
              <th className="px-3 py-2 text-center font-semibold text-allianceRed">{t.event.redAlliance}</th>
              <th className="hidden px-3 py-2 text-center font-semibold text-allianceBlue sm:table-cell">
                {t.event.blueAlliance}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {rows.map((match) => {
              const red = match.participants.filter((entry) => entry.alliance === 'red');
              const blue = match.participants.filter((entry) => entry.alliance === 'blue');
              const redScore = match.red.total;
              const blueScore = match.blue.total;
              const decided = redScore !== null && blueScore !== null;
              const redWon = decided && redScore > blueScore;
              const blueWon = decided && blueScore > redScore;
              const peak = Math.max(redScore ?? 0, blueScore ?? 0, 1);
              const pending = !match.played && !decided;
              const when = matchClock(match.scheduledAt);
              const matchCards = cards?.[match.key];
              const qual = match.level === 'qualification';
              const found = mode === 'highlight' && hasTeam(match);

              return (
                <tr key={match.key} className={cx('align-middle transition-colors hover:bg-panel2/60', found && 'bg-emerald/15')}>
                  <td className="px-3 py-2">
                    {/* A season record set in this match is said above it: in a
                        flat table the row itself gives no sign of it. */}
                    {(marks?.get(markKey(match.level, match.series, match.matchNumber)) ?? []).map((mark) => (
                      <span
                        key={mark.kind}
                        className={cx(
                          'mb-1 block w-fit rounded border px-1.5 py-0.5 text-[11.5px] font-bold uppercase tracking-[0.1em]',
                          markClass(mark.kind),
                        )}
                      >
                        {markLabel(mark.kind, t)}
                      </span>
                    ))}
                    <MatchScoreDialog
                      season={season}
                      code={code}
                      matchKey={match.key}
                      labels={matchDialogLabels(t)}
                      title={t.event.breakdownTitle}
                      className="nums font-semibold text-ink underline-offset-4 transition hover:text-crimsonText hover:underline"
                    >
                      {match.label}
                    </MatchScoreDialog>
                  </td>

                  <td className="px-3 py-2">
                    {/* До игры разбирать нечего: вместо двух пустых полос и кнопки
                        «Result» стоит время из расписания и поле. */}
                    {pending ? (
                      <div className="w-32 rounded-lg border border-crimson/30 bg-crimson/10 px-2 py-1.5">
                        <span className="nums block text-[15px] font-bold text-crimsonText">
                          {when ? when.time : '--'}
                        </span>
                        <span className="nums block text-[11px] text-dim">
                          {when?.day}
                          {match.field ? ` · ${match.field}` : ''}
                        </span>
                        <span className="mt-0.5 block text-[9.5px] font-bold uppercase tracking-[0.1em] text-dim">
                          {t.tabs.schedule}
                        </span>
                        <ForecastLink season={season} code={code} matchKey={match.key} t={t} className="mt-1.5" />
                      </div>
                    ) : (
                    <MatchScoreDialog
                      season={season}
                      code={code}
                      matchKey={match.key}
                      labels={matchDialogLabels(t)}
                      className="group flex w-32 flex-col gap-1 rounded-lg border border-transparent p-1 transition hover:border-crimson/40 hover:bg-panel2/60"
                      title={t.event.breakdownTitle}
                    >
                      <ScoreBar
                        value={redScore}
                        peak={peak}
                        alliance="red"
                        rp={qual ? match.red.rankingPoints : null}
                      />
                      <ScoreBar
                        value={blueScore}
                        peak={peak}
                        alliance="blue"
                        rp={qual ? match.blue.rankingPoints : null}
                      />
                      {/* Подпись, а не догадка: иначе по одному счёту никак
                          не понять, что он открывает разбор матча. */}
                      <span className="flex items-center justify-center gap-1 pt-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-dim transition group-hover:text-crimsonText">
                        {t.event.colResult}
                        <span aria-hidden>{'›'}</span>
                      </span>
                    </MatchScoreDialog>
                    )}
                  </td>

                  <td className="px-3 py-2">
                    <AllianceBlock teams={red} alliance="red" won={redWon} cards={matchCards} labels={t.admin} season={season} />
                    {/* Below `sm` the two alliances stack inside one cell
                        rather than forcing the table sideways. */}
                    <div className="mt-1.5 sm:hidden">
                      <AllianceBlock teams={blue} alliance="blue" won={blueWon} cards={matchCards} labels={t.admin} season={season} />
                    </div>
                  </td>

                  <td className="hidden px-3 py-2 sm:table-cell">
                    <AllianceBlock teams={blue} alliance="blue" won={blueWon} cards={matchCards} labels={t.admin} season={season} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/**
 * Ссылка на прогноз этого матча.
 *
 * Ведёт не просто во вкладку прогнозов, а на карточку именно этого матча:
 * во вкладке их столько же, сколько несыгранных матчей на турнире.
 */
function ForecastLink({
  season,
  code,
  matchKey,
  className,
  t,
}: {
  season: number;
  code: string;
  matchKey: string;
  className?: string;
  t: Dict;
}) {
  return (
    <LocaleLink
      // Якорь должен совпасть с `id` карточки буква в букву; ключ матча --
      // «уровень-серия-номер», в нём нечего экранировать.
      href={`/${season}/events/${code}?tab=predictions#match-${matchKey}`}
      prefetch={false}
      className={cx(
        'flex items-center justify-center gap-1 rounded-lg border border-hairline bg-panel2/60 px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText',
        className,
      )}
    >
      {t.predict.openForecast}
      <span aria-hidden>{'›'}</span>
    </LocaleLink>
  );
}

function ScoreBar({
  value,
  peak,
  alliance,
  rp,
}: {
  value: number | null;
  peak: number;
  alliance: 'red' | 'blue';
  /**
   * Очки рейтинга, заработанные в этом матче.
   *
   * Счёт говорит, кто сильнее сыграл, а RP -- что это дало в таблице, а
   * именно по ней рассаживают команды перед выбором альянсов. В плей-офф RP нет,
   * и там этого поля просто не будет.
   */
  rp?: number | null;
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
          'nums relative px-2 text-[13px] font-bold',
          alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
        )}
      >
        {value ?? '--'}
      </span>

      {typeof rp === 'number' && (
        <span className="nums relative ml-auto pr-1.5 text-[11px] font-bold text-ink/80">+{rp} RP</span>
      )}
    </span>
  );
}

/**
 * Один альянс на телефоне: счёт полосой во всю ширину, под ним две команды.
 *
 * Команды стояли в потоке с переносом, и форму строки задавала длина названий:
 * у одного альянса обе команды влезали в ряд, у соседнего съезжали на две
 * строки, и два одинаковых по смыслу блока выглядели по-разному в каждом матче.
 * Теперь это сетка в две равные колонки: место каждой команды одно и то же во всех
 * матчах, а длинное название подрезается -- номер команды всегда целый.
 */
function PhoneAlliance({
  teams,
  alliance,
  score,
  peak,
  won,
  pending,
  rp,
  cards,
  labels,
  season,
}: {
  teams: MatchParticipant[];
  alliance: 'red' | 'blue';
  score: number | null;
  peak: number;
  won: boolean;
  rp?: number | null;
  /** Матч ещё не сыгран: полосы счёта нет, а не пустая. */
  pending?: boolean;
  cards?: MatchCard[];
  labels: Dict['admin'];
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
          : pending
            ? // Без полосы счёта два блока были бы одинаково серыми, и кто здесь
              // красный, а кто синий, читалось бы только по цвету номеров.
              alliance === 'red'
              ? 'border-allianceRed/30 bg-allianceRed/[0.07]'
              : 'border-allianceBlue/30 bg-allianceBlue/[0.07]'
            : 'border-hairline bg-panel2/40',
      )}
    >
      {!pending && <ScoreBar value={score} peak={peak} alliance={alliance} rp={rp} />}

      <div className={cx('grid grid-cols-2 gap-1', !pending && 'mt-1')}>
        {teams.map((entry) => (
          <LocaleLink
            key={entry.teamNumber}
            href={`/${season}/teams/${entry.teamNumber}`}
            prefetch={false}
            className="flex min-w-0 items-center gap-1 rounded bg-void/40 py-0.5 pl-0.5 pr-1.5"
          >
            <TeamAvatar teamNumber={entry.teamNumber} season={season} size={20} />
            <span
              className={cx(
                'nums shrink-0 text-[13px] font-bold',
                alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
              )}
            >
              {entry.teamNumber}
            </span>
            <CardMark kind={cardFor(cards, entry.teamNumber)} labels={labels} />
            {entry.teamName && (
              <span className="min-w-0 truncate text-[12.5px] text-muted">{entry.teamName}</span>
            )}
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

function AllianceBlock({
  teams,
  alliance,
  won,
  cards,
  labels,
  season,
}: {
  teams: MatchParticipant[];
  alliance: 'red' | 'blue';
  won: boolean;
  cards?: MatchCard[];
  labels: Dict['admin'];
  season: number;
}) {
  return (
    <div
      className={cx('flex flex-wrap gap-1.5 rounded-lg border p-1.5', allianceBlockClass(alliance, won))}
    >
      {teams.length === 0 ? (
        <span className={cx('px-1 text-[13px]', allianceNameClass(won))}>--</span>
      ) : (
        teams.map((team) => (
          <LocaleLink
            key={`${team.teamNumber}-${team.station}`}
            href={`/${season}/teams/${team.teamNumber}`}
            className={cx(
              'flex min-w-0 flex-1 items-center gap-1.5 rounded px-1.5 py-0.5 transition',
              allianceHoverClass(won),
            )}
          >
            <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
            <span className="min-w-0">
            <span
              className={cx(
                'nums flex items-center gap-1 text-[13.5px] font-bold',
                allianceNumberClass(alliance, won),
              )}
            >
              {countryCode(team.country) && (
                <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
              )}
              {team.teamNumber}
              {team.surrogate && <span className="ml-1 text-[11.5px] font-normal text-dim">S</span>}
              <CardMark kind={cardFor(cards, team.teamNumber)} labels={labels} />
            </span>
            <span className={cx('block truncate text-[13px]', allianceNameClass(won))}>
              {team.teamName ?? ''}
            </span>
            </span>
          </LocaleLink>
        ))
      )}
    </div>
  );
}

/**
 * Значок карточки рядом с номером команды.
 *
 * Прямоугольник в цвет карточки -- это то, что судья держит в руке, и
 * читается без подписи. Подпись всё равно есть -- для тех, кто читает
 * страницу голосом, и для наведения мышью.
 */
function CardMark({ kind, labels }: { kind: CardKind | null; labels: Dict['admin'] }) {
  if (!kind) return null;

  const title = kind === 'red' ? labels.cardRedTitle : labels.cardYellowTitle;

  return (
    <span
      title={title}
      className={cx(
        'ml-1 inline-block h-3.5 w-2.5 shrink-0 rounded-[2px] border align-[-1px]',
        kind === 'red' ? 'border-crimson/70 bg-crimson' : 'border-gold/70 bg-gold',
      )}
    >
      <span className="sr-only">{title}</span>
    </span>
  );
}

function markLabel(kind: RecordMarkKind, t: Dict): string {
  if (kind === 'np') return t.event.worldRecordMark;
  if (kind === 'scoreboard') return t.event.worldRecordPenaltyMark;
  if (kind === 'auto') return t.event.autoRecordMark;
  if (kind === 'tele') return t.event.teleRecordMark;
  if (kind === 'event') return t.event.eventRecordMark;
  return t.event.endgameRecordMark;
}

/**
 * Цвет пометки.
 *
 * Рекорд сезона и лучший счёт турнира -- разные вещи, и одинаковыми
 * значками их путали бы: первое бывает раз в год на весь мир, второе есть на
 * каждом турнире.
 */
function markClass(kind: RecordMarkKind): string {
  return kind === 'event'
    ? 'border-gold/50 bg-gold/15 text-gold'
    : 'border-flare/50 bg-flare/15 text-flare';
}
