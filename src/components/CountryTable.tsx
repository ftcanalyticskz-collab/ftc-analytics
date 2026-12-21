import { LocaleLink } from '@/components/LocaleLink';
import type { CountryRow, CountrySort } from '@/lib/countryRank';
import type { Dict } from '@/lib/i18n';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { Empty, Panel, cx, fmt, pct } from './ui';

/**
 * Страны по силе их поля.
 *
 * Рейтинг команд отвечает «кто лучший в мире», и страна с одной сильной
 * командой выглядит в нём так же, как страна с сотней крепких. Здесь видно
 * второе: сколько команд, какая доля мира, сколько их в верхнем проценте и
 * какова обычная команда страны.
 *
 * Столбик за числом команд -- доля от самой большой страны: порядок величин
 * читается раньше, чем само число.
 */
export function CountryTable({
  rows,
  sort,
  desc,
  season,
  locale,
  t,
}: {
  rows: CountryRow[];
  sort: CountrySort;
  desc: boolean;
  season: number;
  locale: string;
  t: Dict;
}) {
  if (rows.length === 0) {
    return (
      <Panel title={t.countries.title}>
        <Empty>{t.tabs.noDataYet}</Empty>
      </Panel>
    );
  }

  const peak = Math.max(...rows.map((row) => row.ranked), 1);

  function href(next: { sort?: CountrySort; desc?: boolean }): string {
    const params = new URLSearchParams();
    const nextSort = next.sort ?? sort;
    if (nextSort !== 'ranked') params.set('sort', nextSort);
    const nextDesc = next.desc ?? desc;
    if (!nextDesc) params.set('dir', 'asc');
    const query = params.toString();
    return `/${season}/countries${query ? `?${query}` : ''}`;
  }

  return (
    <Panel bodyClassName="p-0">
      <div className="scroll-thin overflow-auto">
        <table className="w-full text-left text-[13px] sm:text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="w-7 px-1.5 py-1 font-semibold sm:px-3 sm:py-2">{t.teams.colPlace}</th>
              <th className="px-1.5 py-1 font-semibold sm:px-3 sm:py-2">{t.countries.colCountry}</th>
              <Head column="ranked" label={t.countries.colRanked} sort={sort} desc={desc} href={href} />
              <Head column="share" label={t.countries.colShare} sort={sort} desc={desc} href={href} hide="sm" />
              {/* На телефоне «Top 1%» уступает место лучшей команде: из-за
                  него таблица вылезала на 17px, и номер команды обрезало
                  посреди цифр, без всякого намёка, что строка едет вбок. */}
              <Head
                column="elite"
                label={t.countries.colElite}
                hint={t.countries.colEliteHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="sm"
              />
              <Head
                column="worlds"
                label={t.countries.colWorlds}
                hint={t.countries.colWorldsHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="md"
              />
              <Head
                column="nationals"
                label={t.countries.colNationals}
                hint={t.countries.colNationalsHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="md"
              />
              <Head
                column="events"
                label={t.countries.colEvents}
                hint={t.countries.colEventsHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="md"
              />
              <Head
                column="median"
                label={t.countries.colMedian}
                hint={t.countries.colMedianHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="sm"
              />
              <Head column="best" label={t.countries.colBest} sort={sort} desc={desc} href={href} align="left" />
              <Head
                column="quota"
                label={t.countries.colQuota}
                hint={t.countries.colQuotaHint}
                sort={sort}
                desc={desc}
                href={href}
                hide="md"
              />
            </tr>
          </thead>

          <tbody className="divide-y divide-hairline">
            {rows.map((row, index) => {
              const code = countryCode(row.country);

              return (
                <tr key={row.country} className="transition hover:-translate-y-px hover:bg-panel2/60">
                  <td className="nums px-1.5 py-1.5 font-bold text-dim sm:px-3 sm:py-2">{index + 1}</td>

                  <td className="px-1.5 py-1.5 sm:px-3 sm:py-2">
                    {/* Страна ведёт в рейтинг своих команд.
                        Таблица отвечает «где поле глубже», и следующий вопрос
                        всегда «а кто там» -- раньше на него нельзя было
                        нажать, и страница кончалась сама собой.

                        Кроме США: там у FIRST не одна область, а сорок с
                        лишним, и единого кода, по которому можно отобрать
                        команды, просто нет. Ссылка в заведомо пустую таблицу
                        хуже, чем её отсутствие. */}
                    {code && code !== 'US' ? (
                      <LocaleLink
                        href={`/${season}/teams?region=${code}`}
                        className="flex min-w-0 items-center gap-1.5 transition hover:text-crimsonText"
                      >
                        <Flag code={code} title={row.country} />
                        <span className="min-w-0 truncate font-semibold text-ink">{row.country}</span>
                      </LocaleLink>
                    ) : (
                      <span className="flex min-w-0 items-center gap-1.5">
                        {code && <Flag code={code} title={row.country} />}
                        <span className="min-w-0 truncate font-semibold text-ink">{row.country}</span>
                      </span>
                    )}
                  </td>

                  <td className="px-1.5 py-1.5 text-right sm:px-3 sm:py-2">
                    {/* Полоса за числом -- доля от самой большой страны. */}
                    <span className="relative flex items-center justify-end">
                      <span
                        aria-hidden
                        className="absolute inset-y-0 right-0 rounded bg-crimson/15"
                        style={{ width: `${Math.max(6, (row.ranked / peak) * 100)}%` }}
                      />
                      <span className="nums relative px-1.5 font-bold text-ink">
                        {row.ranked.toLocaleString(locale)}
                      </span>
                    </span>
                  </td>

                  <td className="nums hidden px-1.5 py-1.5 text-right text-muted sm:table-cell sm:px-3 sm:py-2">
                    {pct(row.share, 1)}
                  </td>

                  <td
                    className={cx(
                      'nums hidden px-1.5 py-1.5 text-right font-bold sm:table-cell sm:px-3 sm:py-2',
                      row.elite > 0 ? 'text-crimsonText' : 'text-dim',
                    )}
                  >
                    {row.elite || '--'}
                  </td>

                  <td className="nums hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                    {row.worlds || '--'}
                  </td>

                  <td className="nums hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                    {row.nationals || '--'}
                  </td>

                  <td className="nums hidden px-1.5 py-1.5 text-right text-muted md:table-cell sm:px-3 sm:py-2">
                    {row.events || '--'}
                  </td>

                  <td className="nums hidden px-1.5 py-1.5 text-right text-ink sm:table-cell sm:px-3 sm:py-2">
                    {fmt(row.medianOpr, 1)}
                  </td>

                  <td className="px-1.5 py-1.5 sm:px-3 sm:py-2">
                    {row.best ? (
                      <LocaleLink
                        href={`/${season}/teams/${row.best.teamNumber}`}
                        className="flex min-w-0 items-center gap-1.5 transition hover:text-crimsonText"
                      >
                        <TeamAvatar teamNumber={row.best.teamNumber} season={season} size={20} />
                        <span className="nums font-bold text-ink">{row.best.teamNumber}</span>
                        <span className="hidden min-w-0 max-w-[11rem] truncate text-muted sm:inline">
                          {row.best.name ?? ''}
                        </span>
                        <span className="nums shrink-0 font-semibold text-crimsonText">{fmt(row.best.npOpr, 1)}</span>
                      </LocaleLink>
                    ) : (
                      <span className="text-dim">--</span>
                    )}
                  </td>

                  <td className="nums hidden py-1.5 pl-1.5 pr-1 text-right md:table-cell sm:py-2 sm:pl-3 sm:pr-2">
                    {row.worldsQuota ? (
                      <span
                        className="font-bold text-ink"
                        title={`${row.worldsQuota.total} slots total, Houston and Premier Events combined`}
                      >
                        {row.worldsQuota.houston}
                        {!!row.worldsQuota.change && (
                          <span className={cx('ml-1 font-semibold', row.worldsQuota.change > 0 ? 'text-emerald' : 'text-blush')}>
                            {row.worldsQuota.change > 0 ? '▲' : '▼'}
                            {Math.abs(row.worldsQuota.change)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-dim">--</span>
                    )}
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

function Head({
  column,
  label,
  hint,
  sort,
  desc,
  href,
  align,
  hide,
}: {
  column: CountrySort;
  label: string;
  hint?: string;
  sort: CountrySort;
  desc: boolean;
  href: (next: { sort?: CountrySort; desc?: boolean }) => string;
  align?: 'left';
  hide?: 'sm' | 'md';
}) {
  const active = sort === column;

  return (
    <th
      title={hint}
      className={cx(
        column === 'quota' ? 'pl-1.5 pr-1 sm:pl-3 sm:pr-2' : 'px-1.5 sm:px-3',
        // Одной строкой: «Share of world» и «Median npOPR» переносились на
        // три строки, и шапка выходила втрое выше любой строки под ней.
        // Полная формулировка осталась в подсказке (`title`).
        'whitespace-nowrap py-1 font-semibold sm:py-2',
        align === 'left' ? 'text-left' : 'text-right',
        hide === 'sm' && 'hidden sm:table-cell',
        hide === 'md' && 'hidden md:table-cell',
        active && 'text-crimsonText',
      )}
    >
      {/* Клик по уже выбранной колонке переворачивает порядок -- как во всех
          таблицах сайта. */}
      <LocaleLink
        href={href({ sort: column, desc: active ? !desc : true })}
        className="inline-flex items-center gap-1 transition hover:text-crimsonText"
      >
        {label}
        <span aria-hidden className={cx('text-[11.5px]', !active && 'opacity-40')}>
          {active ? (desc ? '▼' : '▲') : '⇅'}
        </span>
      </LocaleLink>
    </th>
  );
}
