'use client';

import { useMemo, useState } from 'react';
import { LocaleLink } from './LocaleLink';
import { TeamAvatar } from './TeamAvatar';
import type { EventTeamRow } from '@/lib/event';
import type { Dict } from '@/lib/i18n';
import { cx, fmt, recordText } from './ui';

/**
 * The event's own rankings table, with a way to find your team in it.
 *
 * At a two-hundred-team regional the only question that matters at the venue
 * is "where am I", and scrolling a sorted-by-rank table to find one number is
 * exactly the kind of thing a phone in a gym should not require. Highlight
 * keeps the whole table (so a team sees its neighbours too); Filter narrows it
 * to just that number, for a quick check from across the room.
 */
export function RankingsTable({ teams, season, t }: { teams: EventTeamRow[]; season: number; t: Dict }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'highlight' | 'filter' | null>(null);

  const digits = query.trim();
  const matches = (team: EventTeamRow) => digits.length > 0 && String(team.teamNumber).includes(digits);

  const rows = useMemo(
    () => (mode === 'filter' && digits.length > 0 ? teams.filter(matches) : teams),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teams, mode, digits],
  );

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline p-2 sm:p-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder={t.event.findTeam}
          className="w-28 min-w-0 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[13.5px] text-ink outline-none placeholder:text-dim focus:border-crimson/50"
        />
        <button
          type="button"
          onClick={() => setMode('highlight')}
          disabled={digits.length === 0}
          className={cx(
            'rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-40',
            mode === 'highlight' && digits.length > 0
              ? 'bg-emerald text-void'
              : 'border border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
          )}
        >
          {t.event.findTeamHighlight}
        </button>
        <button
          type="button"
          onClick={() => setMode('filter')}
          disabled={digits.length === 0}
          className={cx(
            'rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-40',
            mode === 'filter' && digits.length > 0
              ? 'bg-allianceBlue text-white'
              : 'border border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
          )}
        >
          {t.event.findTeamFilter}
        </button>
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setMode(null);
          }}
          className="rounded-lg border border-hairline px-2.5 py-1.5 text-[13px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
        >
          {t.event.findTeamReset}
        </button>
      </div>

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
            {rows.map((row) => {
              const found = mode === 'highlight' && matches(row);
              return (
                <tr
                  key={row.teamNumber}
                  className={cx('transition-colors hover:bg-panel2', found && 'bg-emerald/15')}
                >
                  <td
                    className={cx(
                      'px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2',
                      (row.rank ?? 99) <= 4 ? 'text-blush' : 'text-dim',
                    )}
                  >
                    {row.rank ?? '--'}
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
                  <td className="hidden px-1.5 py-1.5 text-right text-muted sm:table-cell sm:px-3 sm:py-2">
                    {fmt(row.avgScore, 0)}
                  </td>
                  <td className="px-1.5 py-1.5 text-right text-crimsonText sm:px-3 sm:py-2">{fmt(row.opr, 1)}</td>
                  <td className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                    {fmt(row.autoOpr, 1)}
                  </td>
                  <td className="hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                    {fmt(row.teleOpr, 1)}
                  </td>
                  <td className="hidden px-1.5 py-1.5 text-right text-muted lg:table-cell sm:px-3 sm:py-2">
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
