import { LocaleLink } from '@/components/LocaleLink';
import type { RecordSort, TeamRecordRow, TeamRecordsPage } from '@/lib/leaderboard';
import { fill, type Dict } from '@/lib/i18n';
import { regionName, subdivisionName } from '@/lib/regions';
import { countryCode, stateCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { CsvExportButton } from './CsvExportButton';
import { Empty, Panel, cx, fmt, topShare } from './ui';
import { eliteGlow, isEliteRank, type EliteHistory } from '@/lib/eliteTeams';
import { NationalsMark, WorldsMark } from './TeamMarks';

interface Props {
  data: TeamRecordsPage;
  season: number;
  region: string;
  sort: RecordSort;
  desc: boolean;
  t: Dict;
  locale: string;
  /** Who reached the World Championship and the premier events this season. */
  elite: EliteHistory;
  /**
   * Куда ведут сортировка и страницы. По умолчанию рейтинг команд, но эту же
   * таблицу показывает страница рекордов -- и оттуда ссылки обязаны вести
   * обратно к ней, иначе первый же клик по колонке уносит со страницы.
   */
  basePath?: string;
  /** Параметры адреса, которые ссылки обязаны сохранить, например вкладку. */
  keepQuery?: Record<string, string>;
}

/**
 * Every team's best event of the season, one page at a time.
 *
 * The columns are the provider's own measures -- OPR split by phase, average
 * score, the rank and record the team actually finished that event with -- so
 * nothing here is computed or guessed on our side.
 */
/** Подписи показателей, в том же виде, что на кнопках над таблицей. */
const METRIC_LABEL: Record<string, string> = {
  npOpr: 'np OPR',
  epa: 'EPA',
  autoOpr: 'Auto OPR',
  dcOpr: 'DC OPR',
  ccwm: 'CCWM',
  dpr: 'DPR',
  npAvg: 'np AVG',
};

export function TeamRecordsTable({
  data,
  season,
  region,
  sort,
  desc,
  t,
  locale,
  elite,
  basePath = '/teams',
  keepQuery,
}: Props) {
  function href(next: Partial<{ sort: RecordSort; desc: boolean; page: number }>): string {
    const query = new URLSearchParams();
    query.set('season', String(season));
    if (region !== 'All') query.set('region', region);
    for (const [key, value] of Object.entries(keepQuery ?? {})) query.set(key, value);

    const sortNext = next.sort ?? sort;
    const descNext = next.desc ?? (next.sort && next.sort !== sort ? true : desc);
    if (sortNext !== 'npOpr') query.set('sort', sortNext);
    if (!descNext) query.set('dir', 'asc');

    const page = next.page ?? data.page;
    if (page > 1) query.set('page', String(page));

    return `${basePath}?${query.toString()}`;
  }

  if (data.rows.length === 0) {
    return (
      <Panel title={t.teams.topTitle}>
        <Empty>{t.tabs.noDataYet}</Empty>
      </Panel>
    );
  }

  /**
   * One row per team.
   *
   * The provider returns a row per team-event, so a team with three events
   * appeared three times -- once ranked, and twice more with no position at
   * all, wedged between other teams' ranks. In a table called Team Rating that
   * reads as a bug. Only the row the ranking actually counts is shown.
   */
  /** Сортировка по чему-то, кроме показателя, оставляет колонку npOPR. */
  const metric = METRIC_LABEL[sort] ? sort : 'npOpr';

  /**
   * В колонке стоит тот показатель, которым она подписана.
   *
   * Раньше заголовок менялся вслед за выбором, а число под ним всегда
   * оставалось npOPR: таблица, отсортированная по auOPR, шла не по порядку и
   * в столбце «Auto OPR» показывала чужие цифры. Сам порядок строк был верен
   * -- врал только столбец.
   */
  const valueOf = (row: TeamRecordRow): number | null => {
    switch (metric) {
      case 'autoOpr':
        return row.autoOpr;
      case 'dcOpr':
        return row.dcOpr;
      case 'ccwm':
        return row.ccwm;
      case 'epa':
        return row.epa;
      case 'dpr':
        return row.dpr;
      case 'npAvg':
        return row.npAvg;
      default:
        return row.npOpr;
    }
  };

  const rows = data.rows.filter((row) => row.place !== null);

  // The bar is relative to the best row on this page, so a page deep in the
  // ranking still shows contrast instead of twenty slivers.
  /**
   * Шкала столбика -- по этому же показателю. У DPR и CCWM бывают
   * отрицательные значения, поэтому длина берётся от нуля вверх: отрицательное
   * рисуется пустым, а не уходит за край.
   */
  const values = rows.map((row) => valueOf(row)).filter((value): value is number => value !== null);
  const maxOpr = values.length ? Math.max(...values) : 1;
  const minOpr = values.length ? Math.min(...values) : 0;
  const from = (data.page - 1) * data.pageSize + 1;
  const to = from + data.rows.length - 1;

  return (
    <Panel
      title={region === 'All' ? t.teams.topTitle : fill(t.teams.regionTitle, { region: regionName(region) })}
      action={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="nums text-[13px] text-dim">
            {fill(t.teams.showing, { from, to, total: data.total.toLocaleString(locale) })}
          </span>
          <CsvExportButton
            filename={`team-rating-${season}-page${data.page}.csv`}
            label={t.compare.exportCsv}
            rows={[
              ['Rank', 'Team', 'Name', 'Country', 'State', METRIC_LABEL[metric], 'Event', 'Record'],
              ...rows.map((row) => [
                row.place,
                row.teamNumber,
                row.name,
                row.country,
                row.state,
                valueOf(row),
                row.eventName,
                `${row.wins}-${row.losses}-${row.ties}`,
              ]),
            ]}
          />
        </span>
      }
      bodyClassName="p-0"
    >
      <div className="scroll-thin overflow-auto">
        {/* На телефоне ширины колонок -- от разметки, не от содержимого:
            иначе самое длинное название команды растягивало колонку, и
            таблица уезжала вбок внутри карточки. */}
        <table className="w-full table-fixed text-left text-[13px] sm:table-auto sm:text-[13px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="w-9 px-1.5 py-1 font-semibold sm:w-12 sm:px-2.5 sm:py-1.5">{t.teams.colPlace}</th>
              <th className="px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold">{t.nav.teams}</th>
              <th className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold lg:table-cell">{t.teams.colRegion}</th>
              <th className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold sm:table-cell">{t.teams.colCountry}</th>
              {/* Один показатель -- тот, по которому отсортировано.
                  Четыре колонки с разновидностями одного и того же числа не
                  влезали в колонку страницы и уводили таблицу вбок. */}
              <SortHeader
                column={metric}
                label={METRIC_LABEL[metric]}
                sort={sort}
                desc={desc}
                href={href}
                align="right"
                hide="sm"
              />
              <th className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold lg:table-cell">{t.teams.colWorldRank}</th>
              <SortHeader column="rank" label={t.teams.colRank} sort={sort} desc={desc} href={href} hide="lg" />
              <th className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold sm:table-cell">{t.teams.colEvent}</th>
              <SortHeader column="record" label={t.common.record} sort={sort} desc={desc} href={href} hide="sm" />
            </tr>
          </thead>
          <tbody className="nums divide-y divide-hairline">
            {rows.map((row) => (
              <tr
                key={`${row.teamNumber}-${row.eventCode}`}
                className={cx(
                  'transition hover:-translate-y-px hover:bg-panel2',
                  row.place === null && 'bg-panel2/40',
                )}
              >
                {/* A team's further events stay in the list but carry no
                    position: the ranking counts each team once. */}
                <td className="w-9 py-1 pl-1.5 pr-1 font-bold text-dim sm:w-12 sm:py-1.5 sm:pl-2 sm:pr-2">
                  {/* Top one percent of the ranked field, marked on the row
                      itself so it reads down the column. */}
                  <span className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={cx(
                        'block h-3.5 w-[3px] shrink-0 rounded-[1px]',
                        isEliteRank(row.worldRank, row.rankedTeams) ? 'bg-crimson' : 'bg-transparent',
                      )}
                    />
                  {row.place ?? (
                    <span className="text-dim/60" title={t.teams.repeatRow}>
                      ·
                    </span>
                  )}
                  </span>
                </td>
                <td className="px-1.5 py-1 sm:px-2.5 sm:py-1.5">
                  {/* Знак, номер и название -- одна ссылка.
                      Ссылкой был только номер: попасть в четыре цифры с
                      телефона трудно, а по названию, которое читают первым,
                      нажать было нельзя вовсе. */}
                  <LocaleLink
                    href={`/${season}/teams/${row.teamNumber}`}
                    className="block transition hover:opacity-90"
                  >
                    <span className="flex items-center gap-2">
                      <TeamAvatar teamNumber={row.teamNumber} season={season} />
                      <span
                        className={cx(
                          'font-bold',
                          // The top of the world is lit: gold for first, white
                          // for the rest of the top twenty. Everyone else is
                          // plain ink -- when the whole column was crimson, the
                          // colour stopped meaning "high" and meant "a team".
                          eliteGlow(row.worldRank) || 'text-ink',
                        )}
                      >
                      {row.teamNumber}
                      {elite.now.worlds.has(row.teamNumber) ? (
                        <WorldsMark title={t.nav.qualWorlds} size={11} />
                      ) : elite.previous.worlds.has(row.teamNumber) ? (
                        <WorldsMark
                          tone="past"
                          size={11}
                          title={t.nav.qualWorldsLast.replace(
                            '{season}',
                            String(elite.previousSeason),
                          )}
                        />
                      ) : elite.now.nationals.has(row.teamNumber) ? (
                        <NationalsMark title={t.nav.qualNationals} size={11} />
                      ) : (
                        elite.previous.nationals.has(row.teamNumber) && (
                          <NationalsMark
                            tone="past"
                            size={11}
                            title={t.nav.qualNationalsLast.replace(
                              '{season}',
                              String(elite.previousSeason),
                            )}
                          />
                        )
                      )}
                      </span>
                    </span>
                    <span className="block truncate text-[13.5px] text-ink">{row.name}</span>
                  </LocaleLink>
                  {/* A phone only has room for two columns, so the numbers
                      worth reading come inline rather than off the right edge
                      of a table nobody realises can be swiped. */}
                  <div className="truncate text-[13px] text-dim sm:hidden">{row.eventName}</div>
                  <div className="nums flex flex-wrap items-center gap-x-2 text-[13px] text-muted sm:hidden">
                    {countryCode(row.country) && <Flag code={countryCode(row.country)!} title={row.country ?? ''} />}
                    <span>
                      <span className="text-dim">OPR</span> {fmt(row.npOpr, 1)}
                    </span>
                    {row.worldRank ? (
                      <span>
                        <span className="text-dim">{t.teams.colWorldRank}</span> {row.worldRank}
                      </span>
                    ) : null}
                    <span>
                      <span className="text-dim">{t.teams.colRank}</span> {row.rank ?? '--'}
                    </span>
                    {/* Без поражений -- зелёным. Было розовым, то есть из
                        красного семейства: лучший результат в таблице красился
                        цветом, которым на сайте помечают проигрыш. */}
                    <span className={cx(row.losses === 0 ? 'text-emerald' : 'text-muted')}>
                      {row.wins === null ? '--' : `${row.wins}-${row.losses}-${row.ties}`}
                    </span>
                  </div>
                </td>
                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 lg:table-cell">
                  {/* Only US subdivisions have flags in this set; every other
                      region shows its code, which is what it is known by --
                      except where that code is a bare number, which is known
                      by nobody, and is spelled out instead. */}
                  <span className="flex items-center gap-2 text-muted">
                    {stateCode(row.country, row.state) && (
                      <Flag code={stateCode(row.country, row.state)!} title={row.state ?? ''} />
                    )}
                    <span className="block max-w-[7rem] truncate font-semibold" title={subdivisionName(row.country, row.state) ?? undefined}>
                      {subdivisionName(row.country, row.state) ?? '--'}
                    </span>
                  </span>
                </td>
                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 sm:table-cell">
                  {countryCode(row.country) ? (
                    <Flag code={countryCode(row.country)!} title={row.country ?? ''} />
                  ) : (
                    <span className="text-dim">{row.country ?? '--'}</span>
                  )}
                </td>
                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 sm:table-cell">
                  <OprBar value={valueOf(row)} min={minOpr} max={maxOpr} />
                </td>

                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 lg:table-cell">
                  {row.worldRank ? (
                    <span className="text-muted">
                      <span className="font-semibold text-ink">{row.worldRank}</span>
                      {row.rankedTeams ? (
                        <span className="ml-1 text-dim">(top {topShare(row.worldRank, row.rankedTeams)})</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-dim">--</span>
                  )}
                </td>
                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 lg:table-cell">
                  <span className={cx('font-semibold', row.rank === 1 ? 'text-ink' : 'text-muted')}>
                    {row.rank ?? '--'}
                  </span>
                </td>
                <td className="hidden max-w-[12rem] px-1.5 py-1 sm:px-2.5 sm:py-1.5 sm:table-cell">
                  <LocaleLink
                    href={`/${season}/events/${row.eventCode}`}
                    className="block truncate text-ink transition hover:text-crimsonText"
                  >
                    {row.eventName}
                  </LocaleLink>
                  <span className="text-[13px] text-dim">{dateRange(row.eventStart, row.eventEnd, locale)}</span>
                </td>
                <td className="hidden px-1.5 py-1 sm:px-2.5 sm:py-1.5 sm:table-cell">
                  <span className={cx('font-semibold', row.losses === 0 ? 'text-emerald' : 'text-ink')}>
                    {row.wins === null ? '--' : `${row.wins}-${row.losses}-${row.ties}`}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-center gap-3 border-t border-hairline px-3 py-3">
        <PageLink href={href({ page: 1 })} label={t.teams.firstPage} disabled={data.page <= 1}>
          «
        </PageLink>
        <PageLink href={href({ page: data.page - 1 })} label={t.teams.prev} disabled={data.page <= 1}>
          ←
        </PageLink>
        <span className="nums text-[13.5px] text-muted">
          {t.teams.page} <span className="font-bold text-ink">{data.page}</span> / {data.pages}
        </span>
        <PageLink href={href({ page: data.page + 1 })} label={t.teams.next} disabled={data.page >= data.pages}>
          →
        </PageLink>
        <PageLink href={href({ page: data.pages })} label={t.teams.lastPage} disabled={data.page >= data.pages}>
          »
        </PageLink>
      </div>

      {/**
       * Легенда переехала под таблицу.
       *
       * Она стояла над ней, в шапке панели: семь пояснений одной строкой --
       * самый плотный текст на странице, и лежал он между заголовком и первой
       * командой. Пометки объясняют строки, а не предваряют их, так что место
       * им там же, где примечание: под данными, куда смотрят, уже увидев
       * саму пометку.
       */}
      <div className="flex flex-col gap-2 border-t border-hairline px-3 py-2.5">
          {/* What the marks in the rows mean, said once where they are used
            rather than left for people to work out. */}
        {/* Hidden on a phone: the marks are beside the rows they describe,
            and on a narrow screen this key took more room than the first
            two teams it was explaining. */}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Key>
            <WorldsMark title={t.nav.qualWorlds} size={11} />
            {t.nav.atWorld}
          </Key>
          {/* The grey one, so a reader is not left guessing why some globes
              are dim. It only appears while last season's roster is the one
              with anybody on it. */}
          <Key>
            {/* Год подставляется и в подсказку: иначе она читается вслух
                как «Была на Worlds в {season}». */}
            <WorldsMark
              tone="past"
              title={t.nav.atWorldLast.replace('{season}', String(elite.previousSeason))}
              size={11}
            />
            {t.nav.atWorldLast.replace('{season}', String(elite.previousSeason))}
          </Key>
          <Key>
            <NationalsMark title={t.nav.qualNationals} size={11} />
            {t.nav.atNational}
          </Key>
          <Key>
            <span aria-hidden className="block h-3 w-[3px] rounded-[1px] bg-crimson" />
            {t.nav.eliteTeams}
          </Key>
          {/* The number's own colour says where a team stands. */}
          <Key>
            <span aria-hidden className="nums rank-first text-[13px] font-bold">
              1
            </span>
            {t.nav.glowFirst}
          </Key>
          <Key>
            <span aria-hidden className="nums rank-top5 text-[13px] font-bold">
              5
            </span>
            {t.nav.glowTop5}
          </Key>
          <Key>
            <span aria-hidden className="nums rank-top10 text-[13px] font-bold">
              10
            </span>
            {t.nav.glowTop10}
          </Key>
        </span>
        <p className="text-[13px] leading-relaxed text-dim">{t.teams.topNote}</p>
      </div>
    </Panel>
  );
}

/**
 * The value with a proportional rule under it.
 *
 * It used to be a fill behind the number, scaled from zero, and on a page of
 * teams within a few points of each other every row came out a full box: the
 * thing meant to show the gap showed none. The rule spans the page's own
 * range instead, from the weakest row on screen to the strongest, so the
 * fifty rows a reader is actually comparing spread across its whole width.
 */
function OprBar({ value, min, max }: { value: number | null; min: number; max: number }) {
  const span = max - min;
  // A floor, so the last row on the page is still a mark rather than nothing.
  const share = value === null ? 0 : span > 0 ? 0.06 + 0.94 * Math.min(1, Math.max(0, (value - min) / span)) : 1;

  return (
    <span className="flex w-24 flex-col items-end gap-1">
      <span className="nums font-semibold text-ink">{fmt(value, 1)}</span>
      <span className="h-[3px] w-full overflow-hidden rounded-full bg-panel2" aria-hidden>
        <span
          className="block h-full rounded-full bg-crimson/70"
          style={{ width: `${(share * 100).toFixed(1)}%` }}
        />
      </span>
    </span>
  );
}

function SortHeader({
  column,
  label,
  sort,
  desc,
  href,
  align,
  hide,
}: {
  column: RecordSort;
  label: string;
  sort: RecordSort;
  desc: boolean;
  href: (next: Partial<{ sort: RecordSort; desc: boolean; page: number }>) => string;
  align?: 'right';
  hide?: 'sm' | 'md' | 'lg';
}) {
  const active = sort === column;

  return (
    <th
      className={cx(
        'px-1.5 py-1 sm:px-2.5 sm:py-1.5 font-semibold',
        align === 'right' && 'text-right',
        hide === 'sm' && 'hidden sm:table-cell',
        hide === 'md' && 'hidden md:table-cell',
        hide === 'lg' && 'hidden lg:table-cell',
        // Колонка, по которой сортируют, выделена насыщенностью и стрелкой.
        // Красным она спорила с акцентом, который на странице значит действие.
        active && 'text-ink',
      )}
    >
      {/* Clicking the column already sorted on flips the direction, which is
          what every table of this shape does. */}
      <LocaleLink
        href={href({ sort: column, desc: active ? !desc : true, page: 1 })}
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

function PageLink({
  href,
  label,
  disabled,
  children,
}: {
  href: string;
  label: string;
  disabled: boolean;
  children: string;
}) {
  if (disabled) {
    return (
      <span aria-disabled className="rounded-lg border border-hairline px-3 py-1.5 text-[14px] text-dim opacity-40">
        {children}
      </span>
    );
  }

  return (
    <LocaleLink
      href={href}
      aria-label={label}
      className="rounded-lg border border-hairline px-3 py-1.5 text-[14px] text-muted transition hover:border-crimson/50 hover:text-crimsonText active:scale-95"
    >
      {children}
    </LocaleLink>
  );
}

function dateRange(start: string | null, end: string | null, locale: string): string {
  if (!start) return '';
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  const first = new Date(`${start}T00:00:00Z`).toLocaleDateString(locale, options);
  if (!end || end === start) return first;
  return `${first} – ${new Date(`${end}T00:00:00Z`).toLocaleDateString(locale, options)}`;
}

function DirLink({ label, active, href }: { label: string; active: boolean; href: string }) {
  return (
    <LocaleLink
      href={href}
      aria-current={active ? 'true' : undefined}
      className={cx(
        'px-2.5 py-1 text-[12.5px] font-bold uppercase tracking-[0.1em] transition',
        active ? 'bg-crimson/15 text-crimsonText' : 'text-dim hover:text-crimsonText',
      )}
    >
      {label}
    </LocaleLink>
  );
}

/** One entry in the key above the ranking. */
function Key({ children }: { children: React.ReactNode }) {
  return <span className="flex items-center gap-1.5 text-[12.5px] text-dim">{children}</span>;
}
