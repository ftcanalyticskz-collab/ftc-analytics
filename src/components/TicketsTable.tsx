import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { TicketRow } from '@/lib/tickets';
import { eventShortCode } from '@/lib/eventTypes';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { TeamAvatar } from './TeamAvatar';
import { Empty, Panel, cx, fmt } from './ui';

/**
 * Места на следующий этап, турнир за турниром.
 *
 * Турнир -- заголовок группы, а не колонка.
 *
 * Колонкой он не помещался: на телефоне дата, название и область съедали
 * строку целиком, и «Команда» -- единственное, ради чего страницу открывают,
 * -- уезжала за правый край. Турнир один на четыре строки, его место над
 * ними, а не в каждой; тогда строке остаются номер места и команда, и они
 * помещаются на любом экране без горизонтальной прокрутки.
 *
 * Строка без команды -- не пустая строка, а незанятое место: квота объявлена,
 * турнир ещё не сыгран. Поэтому она остаётся и выглядит как место, а не как
 * сбой.
 */
export function TicketsTable({
  rows,
  season,
  locale,
  t,
}: {
  rows: TicketRow[];
  season: number;
  locale: string;
  t: Dict;
}) {
  if (rows.length === 0) {
    return (
      <Panel>
        <Empty>{t.tickets.empty}</Empty>
      </Panel>
    );
  }

  const dateOf = (value: string | null): string =>
    value ? new Date(`${value}T00:00:00Z`).toLocaleDateString(locale, { month: 'short', day: 'numeric' }) : '--';

  /** Строки одного турнира идут подряд -- группируем, не пересортировывая. */
  const groups: { head: TicketRow; rows: TicketRow[] }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.head.eventCode === row.eventCode) last.rows.push(row);
    else groups.push({ head: row, rows: [row] });
  }

  return (
    <div className="space-y-2.5">
      {groups.map(({ head, rows: slots }) => {
        const taken = slots.filter((row) => row.teamNumber !== null).length;

        return (
          <Panel key={head.eventCode} bodyClassName="p-0">
            {/* Шапка группы: когда, что, где и сколько мест уже занято.
                Последнее -- ответ на вопрос группы одной строкой, до того
                как читать сами места. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-hairline px-3 py-2">
              <span className="nums shrink-0 text-[12px] font-semibold text-dim">{dateOf(head.date)}</span>

              {/* Флаг -- для общемирового списка: по названию «Newfoundland
                  and Labrador Championship» страну знают не все. */}
              {countryCode(head.country) && (
                <Flag code={countryCode(head.country)!} title={head.country!} size="sm" />
              )}

              <LocaleLink
                href={`/${season}/events/${head.eventCode}`}
                className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink transition hover:text-crimsonText"
              >
                {head.eventName}
              </LocaleLink>

              {head.eventType && (
                <span className="shrink-0 rounded border border-hairline px-1 text-[10.5px] font-bold uppercase text-muted">
                  {eventShortCode(head.eventType)}
                </span>
              )}

              {/* Только у турнира, чья квота и правда угадана -- не у всей
                  страницы: соседний турнир с настоящим числом от FIRST не
                  должен выглядеть такой же догадкой. */}
              {head.assumed && (
                <span
                  className="shrink-0 rounded border border-flare/40 px-1 text-[10.5px] font-bold uppercase text-flare"
                  title={t.tickets.assumed}
                >
                  ~
                </span>
              )}

              {head.state && (
                <span className="shrink-0 text-[12px] font-semibold text-muted">{head.state}</span>
              )}

              {/* Идущий турнир подписан словами, а не одним цветным значком:
                  «мест ноль» у февральского чемпионата и у турнира, который
                  играют прямо сейчас, значит разное. */}
              {head.activity === 'live' && (
                <span className="flex shrink-0 items-center gap-1 text-[11.5px] font-bold uppercase tracking-wide text-emerald">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald" aria-hidden />
                  {t.tickets.live}
                </span>
              )}

              <span className="nums shrink-0 text-[12px] font-semibold text-dim">
                {taken}/{slots.length}
              </span>
            </div>

            {/*
              Турнир, который ещё не играли, -- одна строка, а не восемь
              одинаковых.
              Восемь раз «Not played yet» подряд не добавляют к первому разу
              ничего, а на телефоне занимают весь экран и отодвигают турниры,
              где места уже разыграны.
            */}
            {taken === 0 && head.activity !== 'completed' ? (
              <p className="px-3 py-2.5 text-[12.5px] text-muted">
                {slots.length} {slots.length === 1 ? t.tickets.seat : t.tickets.seats} &middot;{' '}
                <span className="italic">{t.tickets.tbd}</span>
              </p>
            ) : (
            <ul className="divide-y divide-hairline">
              {slots.map((row) => {
                const open = row.teamNumber === null;

                return (
                  <li
                    key={row.slot}
                    className={cx(
                      'flex items-center gap-2.5 px-3 py-2 transition',
                      !open && 'hover:bg-panel2/60',
                    )}
                  >
                    {/* Номер места -- рядом с командой, а не в своей колонке
                        на другом краю строки: это одно утверждение. */}
                    <span
                      className={cx(
                        'nums flex size-6 shrink-0 items-center justify-center rounded-md border text-[12px] font-bold',
                        open
                          ? 'border-hairline text-muted'
                          : 'border-crimson/45 bg-crimson/12 text-crimsonText',
                      )}
                      aria-label={`${t.tickets.colSlot} ${row.slot}`}
                    >
                      {row.slot}
                    </span>

                    {open ? (
                      <span className="min-w-0 flex-1 truncate text-[12.5px] italic text-muted">
                        {t.tickets.tbd}
                      </span>
                    ) : (
                      <LocaleLink
                        href={`/${season}/teams/${row.teamNumber}`}
                        className="flex min-w-0 flex-1 items-center gap-1.5 transition hover:text-crimsonText"
                      >
                        <TeamAvatar teamNumber={row.teamNumber as number} size={20} />
                        <span className="nums shrink-0 text-[13px] font-bold text-ink">{row.teamNumber}</span>
                        <span className="min-w-0 truncate text-[13px] text-muted">{row.teamName}</span>
                      </LocaleLink>
                    )}

                    {/* Награда -- то, за что команда реально запомнится с
                        этого турнира, а не только номер места в очках. */}
                    {row.award && (
                      <span
                        className="hidden max-w-[9rem] shrink-0 truncate rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[10.5px] font-bold text-gold sm:inline"
                        title={row.award}
                      >
                        {row.award}
                      </span>
                    )}

                    {row.opr !== null && (
                      <span className="nums hidden shrink-0 text-[12px] font-semibold text-crimsonText sm:inline">
                        {fmt(row.opr, 1)} {t.tickets.oprShort}
                      </span>
                    )}

                    {/* Очки -- подпись к месту, а не колонка: на телефоне они
                        уходят, на широком экране стоят у правого края. */}
                    {row.points !== null && (
                      <span
                        className="nums hidden shrink-0 text-[12.5px] font-semibold text-dim sm:inline"
                        title={t.tickets.colPointsHint}
                      >
                        {fmt(row.points, 0)} {t.tickets.pointsShort}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            )}
          </Panel>
        );
      })}
    </div>
  );
}
