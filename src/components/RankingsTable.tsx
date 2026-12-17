'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { LocaleLink } from './LocaleLink';
import { TeamAvatar } from './TeamAvatar';
import type { EventTeamRow } from '@/lib/event';
import type { Dict } from '@/lib/i18n';
import { cx, fmt, recordText } from './ui';

/**
 * The event's own rankings table, following the find-your-team state that
 * `TeamFinderBar` (up by Saved/Analysis) keeps in the URL.
 *
 * At a two-hundred-team regional the only question that matters at the venue
 * is "where am I", and scrolling a sorted-by-rank table to find one number is
 * exactly the kind of thing a phone in a gym should not require. Highlight
 * keeps the whole table (so a team sees its neighbours too); Filter narrows it
 * to just that number, for a quick check from across the room.
 */
export function RankingsTable({ teams, season, t }: { teams: EventTeamRow[]; season: number; t: Dict }) {
  const params = useSearchParams();
  const digits = params.get('find') ?? '';
  const mode = params.get('mode') === 'filter' ? 'filter' : params.get('mode') === 'highlight' ? 'highlight' : null;

  const matches = (team: EventTeamRow) => digits.length > 0 && String(team.teamNumber).includes(digits);

  const rows = useMemo(
    () => (mode === 'filter' && digits.length > 0 ? teams.filter(matches) : teams),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teams, mode, digits],
  );

  return (
    <div className="min-w-0">
      <div className="scroll-thin overflow-auto">
        {/* На телефоне ширины колонок задаёт разметка, а не самое
            длинное название: шесть колонок по содержимому давали 428
            точек на 326 доступных, и таблица уезжала вбок. Средний
            счёт за матч здесь же -- единственное, без чего список
            рангов читается, поэтому на узком экране он скрыт. */}
        <table className="w-full table-fixed text-left text-[12.5px] sm:table-auto sm:text-[13.5px]">
          <thead className="sticky top-0 z-10 bg-panel2 text-dim">
            <tr>
              <th className="w-8 px-1.5 py-1.5 font-semibold sm:w-auto sm:px-3 sm:py-2">#</th>
              <th className="px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2">{t.nav.teams}</th>
              <th className="w-12 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">RP</th>
              <th className="w-14 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">
                {t.competitions.colRecord}
              </th>
              <th className="hidden px-1.5 py-1.5 text-right font-semibold sm:table-cell sm:px-3 sm:py-2">
                {t.landing.colEarned}
              </th>
              <th className="w-12 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">OPR</th>
              {/* Общий OPR говорит, сколько команда добавляет альянсу;
                  эти три -- откуда она это берёт. Робот с автономкой и
                  робот, который всё добирает руками, в одной цифре
                  выглядят одинаково. На телефоне скрыты: там и шести
                  колонок хватало впритык. */}
              <th className="hidden px-1.5 py-1.5 text-right font-semibold md:table-cell sm:px-3 sm:py-2">auOPR</th>
              <th className="hidden px-1.5 py-1.5 text-right font-semibold md:table-cell sm:px-3 sm:py-2">teOPR</th>
              <th className="hidden px-1.5 py-1.5 text-right font-semibold lg:table-cell sm:px-3 sm:py-2">egOPR</th>
              <th className="hidden px-1.5 py-1.5 text-right font-semibold lg:table-cell sm:px-3 sm:py-2">MAX</th>
            </tr>
          </thead>
          <tbody className="nums divide-y divide-hairline">
            {rows.map((row, index) => {
              const found = mode === 'highlight' && matches(row);
              /**
               * A team FIRST's own feed hasn't ranked yet (`rank: null`,
               * see `getEventPage`'s orphan handling) still has a real row
               * here, slotted in by its OPR -- showing "--" for its
               * position read as the table being broken (it visibly wasn't
               * "in order" by any number at all). The row's place in this
               * already-correctly-ordered list is itself a position, same
               * as every other row's.
               */
              const position = mode === 'filter' ? (row.rank ?? index + 1) : index + 1;
              /**
               * FTC Events publishes a team's ranking record faster than its
               * match-by-match scores for an event still fresh -- real data,
               * just not all of it yet, not a broken row.
               */
              const oprPending = row.opr == null && row.matchesPlayed > 0;
              return (
                <tr
                  key={row.teamNumber}
                  className={cx('transition-colors hover:bg-panel2', found && 'bg-emerald/15')}
                >
                  <td
                    className={cx(
                      'px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2',
                      position <= 4 ? 'text-blush' : 'text-dim',
                    )}
                  >
                    {position}
                  </td>
                  <td className="px-1.5 py-1.5 sm:px-3 sm:py-2">
                    {/* Номер и название -- одной ссылкой: по названию
                        тоже переходят на команду, и оно обрезается, а не
                        растягивает колонку. */}
                    <LocaleLink
                      href={`/${season}/teams/${row.teamNumber}`}
                      className="flex min-w-0 items-center gap-1.5 font-semibold text-ink transition hover:text-crimsonText sm:gap-2"
                    >
                      <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                      <span className="shrink-0">{row.teamNumber}</span>
                      <span className="min-w-0 truncate font-normal text-muted">{row.name ?? ''}</span>
                    </LocaleLink>
                  </td>
                  <td className="px-1.5 py-1.5 text-right text-ink sm:px-3 sm:py-2">{fmt(row.rankingPoints, 2)}</td>
                  <td className="whitespace-nowrap px-1.5 py-1.5 text-right text-muted sm:px-3 sm:py-2">
                    {recordText({ wins: row.wins, losses: row.losses, ties: row.ties })}
                  </td>
                  <td
                    className="hidden px-1.5 py-1.5 text-right text-muted sm:table-cell sm:px-3 sm:py-2"
                    title={oprPending ? t.landing.oprPending : undefined}
                  >
                    {fmt(row.avgScore, 0)}
                  </td>
                  <td
                    className="px-1.5 py-1.5 text-right text-crimsonText sm:px-3 sm:py-2"
                    title={oprPending ? t.landing.oprPending : undefined}
                  >
                    {fmt(row.opr, 1)}
                  </td>
                  <td
                    className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2"
                    title={oprPending ? t.landing.oprPending : undefined}
                  >
                    {fmt(row.autoOpr, 1)}
                  </td>
                  <td
                    className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2"
                    title={oprPending ? t.landing.oprPending : undefined}
                  >
                    {fmt(row.teleOpr, 1)}
                  </td>
                  <td
                    className="hidden px-1.5 py-1.5 text-right text-muted lg:table-cell sm:px-3 sm:py-2"
                    title={oprPending ? t.landing.oprPending : undefined}
                  >
                    {fmt(row.endgameOpr, 1)}
                  </td>
                  <td className="hidden px-1.5 py-1.5 text-right text-ink lg:table-cell sm:px-3 sm:py-2">
                    {fmt(row.maxScore, 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
