import { LocaleLink } from '@/components/LocaleLink';
import type { SortDir, TopMatchPage, TopMatchSort } from '@/lib/topMatches';
import { fill, type Dict } from '@/lib/i18n';
import { TeamAvatar } from './TeamAvatar';
import { MatchScoreDialog } from './MatchScoreDialog';
import { matchDialogLabels } from '@/lib/matchDialog';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { Empty, Panel, cx, fmt } from './ui';

/**
 * The season's highest-scoring alliances.
 *
 * Each points column carries a bar scaled to the best value on the page, so a
 * row's shape says how it compares before any number is read. Sorting is the
 * provider's, not a re-sort of this page, so changing the column changes the
 * whole ranking rather than reordering twenty-five rows.
 */
export function TopMatches({
  data,
  season,
  sort,
  dir,
  region,
  locale,
  t,
  keepQuery,
  basePath = '/records',
}: {
  data: TopMatchPage;
  season: number;
  sort: TopMatchSort;
  dir: SortDir;
  region: string;
  locale: string;
  t: Dict;
  /** Параметры адреса, которые ссылки обязаны сохранить, например вкладку. */
  keepQuery?: Record<string, string>;
  /** Куда ведут ссылки сортировки и страниц -- своя страница по умолчанию, или вкладка на чужой. */
  basePath?: string;
}) {
  if (data.rows.length === 0) {
    return (
      <Panel title={t.records.topMatches}>
        <Empty>{t.tabs.noDataYet}</Empty>
      </Panel>
    );
  }

  const peak = {
    np: Math.max(...data.rows.map((row) => row.npPoints ?? 0), 1),
    total: Math.max(...data.rows.map((row) => row.totalPoints ?? 0), 1),
    auto: Math.max(...data.rows.map((row) => row.autoPoints ?? 0), 1),
    tele: Math.max(...data.rows.map((row) => row.telePoints ?? 0), 1),
  };

  function href(next: { sort?: TopMatchSort; dir?: SortDir; page?: number }): string {
    const params = new URLSearchParams({ season: String(season) });
    if (region !== 'All') params.set('region', region);
    for (const [key, value] of Object.entries(keepQuery ?? {})) params.set(key, value);
    const nextSort = next.sort ?? sort;
    if (nextSort !== 'np') params.set('sort', nextSort);
    const nextDir = next.dir ?? dir;
    if (nextDir !== 'desc') params.set('dir', nextDir);
    const page = next.page ?? data.page;
    if (page > 1) params.set('page', String(page));
    return `${basePath}?${params.toString()}`;
  }

  return (
    <Panel
      title={t.records.topMatches}
      action={
        <span className="flex flex-wrap items-center gap-3">
          {/* Which end of the ranking: the provider sorts the whole season
              either way, so "worst" is the real bottom of it. */}
          <span className="flex overflow-hidden rounded-lg border border-hairline">
            <DirLink label={t.records.best} active={dir === 'desc'} href={href({ dir: 'desc', page: 1 })} />
            <DirLink label={t.records.worst} active={dir === 'asc'} href={href({ dir: 'asc', page: 1 })} />
          </span>
          <span className="nums text-[13px] text-dim">
            {fill(t.teams.showing, {
              from: (data.page - 1) * data.pageSize + 1,
              to: (data.page - 1) * data.pageSize + data.rows.length,
              total: data.total.toLocaleString(locale),
            })}
          </span>
        </span>
      }
      bodyClassName="p-0"
    >
      <div className="scroll-thin overflow-auto">
        {/* На телефоне ширины колонок -- от разметки: иначе четыре номера
            альянса со названиями растягивали колонку по содержимому, и
            таблица уезжала вбок внутри карточки. */}
        <table className="w-full table-fixed text-left text-[13px] sm:table-auto sm:text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="w-7 px-1 py-1 font-semibold sm:w-auto sm:px-3 sm:py-2">{t.teams.colPlace}</th>
              <th className="px-1.5 py-1 sm:px-3 sm:py-2 font-semibold">{t.landing.colAlliance}</th>
              <SortHead column="np" label="npPts" sort={sort} dir={dir} href={href} width="w-[4.3rem] sm:w-auto" />
              <SortHead column="total" label="TotalPts" sort={sort} dir={dir} href={href} hide />
              <SortHead column="auto" label="AutoPts" sort={sort} dir={dir} href={href} hide />
              <SortHead column="tele" label="TelePts" sort={sort} dir={dir} href={href} hide />
              <th className="hidden px-1.5 py-1 sm:px-3 sm:py-2 font-semibold lg:table-cell">{t.events.dateColumn}</th>
              <th className="hidden px-1.5 py-1 sm:px-3 sm:py-2 font-semibold sm:table-cell">{t.teams.colEvent}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {data.rows.map((row, index) => (
              <tr
                /* Event, level, match number and alliance together still are
                   not unique: a double-elimination round repeats match numbers
                   across its series, and the provider exposes no series here.
                   The row's position in the ranking is what identifies it. */
                key={`${row.eventCode}-${row.matchNumber}-${row.alliance}-${index}`}
                className="transition-colors hover:bg-panel2/60"
              >
                <td className="nums px-1.5 py-1 sm:px-3 sm:py-2 font-bold text-dim">
                  {/* The rank doubles as the way into that match's score. */}
                  <MatchScoreDialog
                    season={season}
                    code={row.eventCode}
                    matchNumber={row.matchNumber}
                    series={row.series}
                    level={row.level}
                    labels={matchDialogLabels(t)}
                    className="nums font-bold text-dim underline-offset-4 transition hover:text-crimsonText hover:underline"
                  >
                    {row.place ?? '·'}
                  </MatchScoreDialog>
                </td>

                <td className="px-1.5 py-1 sm:px-3 sm:py-2">
                  <div className="flex flex-col gap-1">
                    {row.teams.map((team) => (
                      <LocaleLink
                        key={team.number}
                        href={`/${season}/teams/${team.number}`}
                        className="flex min-w-0 items-center gap-2 transition hover:text-crimsonText"
                      >
                        <TeamAvatar teamNumber={team.number} season={season} size={20} />
                        {countryCode(team.country) && (
                          <Flag code={countryCode(team.country)!} title={team.country ?? ''} />
                        )}
                        <span className="nums text-[13.5px] font-bold text-ink">{team.number}</span>
                        {team.name && <span className="min-w-0 truncate text-[13px] text-dim">{team.name}</span>}
                      </LocaleLink>
                    ))}
                  </div>
                  <div className="mt-1 truncate text-[13px] text-dim sm:hidden">{row.eventName ?? row.eventCode}</div>
                </td>

                <Points value={row.npPoints} peak={peak.np} />
                <Points value={row.totalPoints} peak={peak.total} hide />
                <Points value={row.autoPoints} peak={peak.auto} hide />
                <Points value={row.telePoints} peak={peak.tele} hide />

                <td className="nums hidden px-1.5 py-1 sm:px-3 sm:py-2 text-muted lg:table-cell">{row.date ?? '--'}</td>
                <td className="hidden max-w-[16rem] px-1.5 py-1 sm:px-3 sm:py-2 sm:table-cell">
                  <LocaleLink
                    href={`/${season}/events/${row.eventCode}`}
                    className="block truncate text-muted transition hover:text-crimsonText"
                    title={row.eventName ?? row.eventCode}
                  >
                    {row.eventName ?? row.eventCode}
                  </LocaleLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-center gap-3 border-t border-hairline px-3 py-3">
        <PageLink href={href({ page: 1 })} disabled={data.page <= 1} label={t.teams.firstPage}>
          «
        </PageLink>
        <PageLink href={href({ page: data.page - 1 })} disabled={data.page <= 1} label={t.teams.prev}>
          ←
        </PageLink>
        <span className="nums text-[13.5px] text-muted">
          {t.teams.page} <span className="font-bold text-ink">{data.page}</span> / {data.pages}
        </span>
        <PageLink href={href({ page: data.page + 1 })} disabled={data.page >= data.pages} label={t.teams.next}>
          →
        </PageLink>
        <PageLink href={href({ page: data.pages })} disabled={data.page >= data.pages} label={t.teams.lastPage}>
          »
        </PageLink>
      </div>
    </Panel>
  );
}

function Points({ value, peak, hide }: { value: number | null; peak: number; hide?: boolean }) {
  const share = value && value > 0 ? Math.min(1, value / peak) : 0;

  return (
    <td className={cx('px-1.5 py-1 sm:px-3 sm:py-2', hide && 'hidden md:table-cell')}>
      <span className="relative flex h-6 w-[3.4rem] items-center justify-center overflow-hidden rounded bg-panel2 sm:w-20">
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 bg-crimson/25"
          style={{ width: `${(share * 100).toFixed(1)}%` }}
        />
        <span className="nums relative font-semibold text-ink">{fmt(value, 0)}</span>
      </span>
    </td>
  );
}

function SortHead({
  column,
  label,
  sort,
  dir,
  href,
  hide,
  width,
}: {
  column: TopMatchSort;
  label: string;
  sort: TopMatchSort;
  dir: SortDir;
  href: (next: { sort?: TopMatchSort; dir?: SortDir; page?: number }) => string;
  hide?: boolean;
  /** Ширина колонки на телефоне -- при `table-fixed` её задаёт разметка. */
  width?: string;
}) {
  /**
   * Plain labels, not sort controls.
   *
   * This table can only be ordered one way. The provider's match records take a
   * sortBy argument and ignore it -- every key returns the same rows, and an
   * invented key raises no error -- so these headers offered four orderings and
   * delivered one. Clicking "AutoPts" left the list ranked by total points with
   * an arrow claiming otherwise, which is how a 63 came to sit above a 162.
   *
   * Best and worst still work, because direction is honoured. The real "best
   * autonomous" lives in the record card above, which is built from the team
   * records the provider does sort.
   */
  return (
    <th className={cx('px-1.5 py-1 sm:px-3 sm:py-2 font-semibold', width, hide && 'hidden md:table-cell')}>
      {label}
    </th>
  );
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

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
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
      className="rounded-lg border border-hairline px-3 py-1.5 text-[14px] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
    >
      {children}
    </LocaleLink>
  );
}
