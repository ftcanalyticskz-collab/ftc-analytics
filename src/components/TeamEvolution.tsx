'use client';

import { useMemo, useState } from 'react';
import type { EvolutionInsight, SeasonEvolution } from '@/lib/evolution';
import { seasonInfo } from '@/lib/seasons';
import { Empty, Panel, cx, fmt, pct } from './ui';

/**
 * A team's history as a dashboard: where it has ranked, what it has scored,
 * what it has won, and how that has moved.
 *
 * The charts are hand-drawn SVG rather than a charting library: they are five
 * simple shapes, they inherit the site's own colours instead of fighting a
 * library's theme, and they add nothing to the bundle. Each is a plain element
 * with a title, so a hover gives the detail without any of it being required
 * to read the chart.
 *
 * A season the team did not compete in is absent from the charts and marked
 * "no data" in the table. Nothing is interpolated to make a line continuous.
 */

export interface EvolutionLabels {
  title: string;
  yoyTitle: string;
  yoySub: string;
  oprTitle: string;
  rankTitle: string;
  rankSub: string;
  awardsTitle: string;
  tableTitle: string;
  summaryTitle: string;
  noData: string;
  noHistory: string;
  columns: {
    season: string;
    world: string;
    country: string;
    region: string;
    opr: string;
    winRate: string;
    events: string;
    awards: string;
    record: string;
  };
  insights: Record<EvolutionInsight['key'], string>;
}

type SortKey = 'season' | 'world' | 'opr' | 'winRate' | 'events' | 'awards';

export function TeamEvolution({
  seasons,
  insights,
  currentSeason,
  labels,
  locale,
}: {
  seasons: SeasonEvolution[];
  insights: EvolutionInsight[];
  currentSeason: number;
  labels: EvolutionLabels;
  locale: string;
}) {
  const played = useMemo(() => seasons.filter((row) => row.competed), [seasons]);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'season', desc: true });

  const sorted = useMemo(() => {
    const value = (row: SeasonEvolution): number => {
      switch (sort.key) {
        case 'world':
          // An absent rank sorts last whichever way the column is turned.
          return row.worldRank ?? Number.POSITIVE_INFINITY;
        case 'opr':
          return row.opr ?? -1;
        case 'winRate':
          return row.winRate ?? -1;
        case 'events':
          return row.events;
        case 'awards':
          return row.awards.length;
        default:
          return row.season;
      }
    };

    return [...played].sort((a, b) => (sort.desc ? value(b) - value(a) : value(a) - value(b)));
  }, [played, sort]);

  if (played.length === 0) {
    return (
      <Panel title={labels.title}>
        <Empty>{labels.noHistory}</Empty>
      </Panel>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="text-[14px] font-bold uppercase tracking-[0.14em] text-ink">{labels.title}</h2>

      <Panel title={labels.yoyTitle} bodyClassName="space-y-3">
        <p className="text-[13.5px] leading-relaxed text-muted">{labels.yoySub}</p>
        <YoyChart seasons={played} currentSeason={currentSeason} labels={labels} locale={locale} />
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title={labels.oprTitle}>
          <LineChart
            points={played.map((row) => ({ season: row.season, value: row.opr }))}
            format={(value) => fmt(value, 0)}
            labels={labels}
          />
        </Panel>

        <Panel title={labels.rankTitle} bodyClassName="space-y-2">
          <p className="text-[13px] leading-relaxed text-dim">{labels.rankSub}</p>
          <LineChart
            points={played.map((row) => ({ season: row.season, value: row.worldRank }))}
            format={(value) => (value === null ? labels.noData : `#${Math.round(value)}`)}
            invert
            labels={labels}
          />
        </Panel>
      </div>

      <Panel title={labels.awardsTitle}>
        <AwardsChart seasons={played} labels={labels} />
      </Panel>

      <Panel title={labels.tableTitle} bodyClassName="p-0">
        <div className="scroll-thin overflow-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-panel2 text-dim">
              <tr>
                <Header column="season" label={labels.columns.season} sort={sort} onSort={setSort} />
                <Header column="world" label={labels.columns.world} sort={sort} onSort={setSort} />
                <th className="px-3 py-2 font-semibold">{labels.columns.country}</th>
                <th className="px-3 py-2 font-semibold">{labels.columns.region}</th>
                <Header column="opr" label={labels.columns.opr} sort={sort} onSort={setSort} />
                <Header column="winRate" label={labels.columns.winRate} sort={sort} onSort={setSort} />
                <Header column="events" label={labels.columns.events} sort={sort} onSort={setSort} />
                <Header column="awards" label={labels.columns.awards} sort={sort} onSort={setSort} />
                <th className="px-3 py-2 font-semibold">{labels.columns.record}</th>
              </tr>
            </thead>
            <tbody className="nums divide-y divide-hairline">
              {sorted.map((row) => (
                <tr
                  key={row.season}
                  className={cx('transition-colors hover:bg-panel2/60', row.season === currentSeason && 'bg-crimson/5')}
                >
                  <td className="px-3 py-2 font-bold text-ink">{row.season}</td>
                  <td className="px-3 py-2">
                    <Rank rank={row.worldRank} total={row.worldTotal} percentile={row.percentile} empty={labels.noData} />
                  </td>
                  <td className="px-3 py-2">
                    <Rank rank={row.countryRank} total={row.countryTotal} empty={labels.noData} />
                  </td>
                  <td className="px-3 py-2">
                    <Rank rank={row.regionRank} total={row.regionTotal} empty={labels.noData} />
                  </td>
                  <td className="px-3 py-2 text-ink">{row.opr === null ? labels.noData : fmt(row.opr, 1)}</td>
                  <td className="px-3 py-2 text-muted">
                    {row.winRate === null ? labels.noData : pct(row.winRate, 0)}
                  </td>
                  <td className="px-3 py-2 text-muted">{row.events}</td>
                  <td className="px-3 py-2 text-muted">{row.awards.length}</td>
                  <td className="px-3 py-2 text-muted">
                    {row.wins}-{row.losses}-{row.ties}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {insights.length > 0 && (
        <Panel title={labels.summaryTitle}>
          <ul className="space-y-1.5">
            {insights.map((insight) => (
              <li key={insight.key} className="flex gap-2 text-[13.5px] leading-relaxed text-muted">
                <span aria-hidden className="text-crimsonText">
                  •
                </span>
                <span>{phrase(labels.insights[insight.key], insight.values)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </section>
  );
}

/** `{season}` and friends, filled from the insight's own numbers. */
function phrase(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

function Rank({
  rank,
  total,
  percentile,
  empty,
}: {
  rank: number | null;
  total: number | null;
  percentile?: number | null;
  empty: string;
}) {
  if (!rank) return <span className="text-dim">{empty}</span>;

  return (
    <span className="whitespace-nowrap">
      <span className="font-bold text-ink">#{rank}</span>
      {total ? <span className="text-dim"> / {total.toLocaleString('en-US')}</span> : null}
      {percentile ? <span className="ml-1 text-scarlet">({Math.round(percentile * 100)}%)</span> : null}
    </span>
  );
}

function Header({
  column,
  label,
  sort,
  onSort,
}: {
  column: SortKey;
  label: string;
  sort: { key: SortKey; desc: boolean };
  onSort: (next: { key: SortKey; desc: boolean }) => void;
}) {
  const active = sort.key === column;

  return (
    <th className={cx('px-3 py-2 font-semibold', active && 'text-crimsonText')}>
      <button
        type="button"
        onClick={() => onSort({ key: column, desc: active ? !sort.desc : true })}
        className="inline-flex items-center gap-1 transition hover:text-crimsonText"
      >
        {label}
        <span aria-hidden className={cx('text-[11.5px]', !active && 'opacity-40')}>
          {active ? (sort.desc ? '▼' : '▲') : '⇅'}
        </span>
      </button>
    </th>
  );
}

/**
 * The headline chart: one bar per season, taller for a better placing.
 *
 * The bar is drawn from the percentile rather than the rank, because the field
 * grows every year -- #200 of 8,000 is a better season than #150 of 1,200, and
 * a chart built on the raw number would say the opposite.
 *
 * The axis is the percentile itself, running from the team's best season at the
 * top to its worst at the bottom, so the height of a bar can be read off it
 * instead of only compared with its neighbours.
 */
function YoyChart({
  seasons,
  currentSeason,
  labels,
  locale,
}: {
  seasons: SeasonEvolution[];
  currentSeason: number;
  labels: EvolutionLabels;
  locale: string;
}) {
  const ranked = seasons.filter((row) => row.percentile !== null);

  // The axis spans what this team has actually done, with a little air above
  // the best season so its bar does not touch the top line.
  const best = ranked.length > 0 ? Math.min(...ranked.map((row) => row.percentile!)) : 0;
  const worst = ranked.length > 0 ? Math.max(...ranked.map((row) => row.percentile!)) : 1;
  const top = Math.max(0.005, best - (worst - best) * 0.08);
  const bottom = Math.min(1, worst + (worst - best) * 0.02 || worst + 0.02);
  const span = bottom - top || 1;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((share) => top + share * span);

  return (
    <div className="scroll-thin overflow-auto">
      <div className="flex min-w-fit gap-4 pt-6">
        {/* The axis: percentiles, best at the top. */}
        <div className="relative h-44 w-10 shrink-0">
          {ticks.map((value, index) => (
            <span
              key={value}
              className="nums absolute right-0 -translate-y-1/2 text-[12.5px] text-dim"
              style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
            >
              {Math.round(value * 100)}%
            </span>
          ))}
        </div>

        <div className="relative flex min-w-fit items-end gap-3">
          {/* Grid lines behind the bars, aligned with the axis labels. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44">
            {ticks.map((value, index) => (
              <span
                key={value}
                className="absolute inset-x-0 border-t border-hairline"
                style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
              />
            ))}
          </div>

          {seasons.map((row) => {
            const info = seasonInfo(row.season);
            const current = row.season === currentSeason;
            // Height from the axis bottom up to this season's percentile.
            const share =
              row.percentile === null ? 0 : Math.max(0.03, (bottom - row.percentile) / span);

            return (
              <div key={row.season} className="flex w-[4.75rem] shrink-0 flex-col items-center">
                <div className="relative flex h-44 w-full items-end">
                  <div
                    title={tooltip(row, labels, locale)}
                    style={{ height: `${(share * 100).toFixed(1)}%` }}
                    className={cx(
                      'relative w-full rounded-t transition-all duration-700 ease-out',
                      current ? 'bg-crimson hover:bg-blush' : 'bg-panel2 hover:bg-blush/60',
                    )}
                  >
                    {/* The rank sits on top of its own bar, as on a scoreboard. */}
                    <span className="nums absolute inset-x-0 -top-5 whitespace-nowrap text-center text-[12.5px] font-bold text-ink">
                      {row.worldRank ? `#${row.worldRank}` : labels.noData}
                      {row.percentile !== null && (
                        <span className="font-normal text-scarlet"> ({Math.round(row.percentile * 100)}%)</span>
                      )}
                    </span>
                  </div>
                </div>

                <span className="nums mt-2 text-[13.5px] font-bold text-ink">{row.season}</span>
                {/* The season's artwork, the way the picker shows it. */}
                <img
                  src={info.logo}
                  alt=""
                  title={info.game}
                  width={24}
                  height={24}
                  loading="lazy"
                  className="mt-1 h-6 w-6 object-contain"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Everything the provider published for that season, on hover. */
function tooltip(row: SeasonEvolution, labels: EvolutionLabels, locale: string): string {
  const parts = [
    `${labels.columns.season} ${row.season}`,
    `${labels.columns.world} ${row.worldRank ? `#${row.worldRank}` : labels.noData}${
      row.worldTotal ? ` / ${row.worldTotal.toLocaleString(locale)}` : ''
    }`,
    `${labels.columns.country} ${row.countryRank ? `#${row.countryRank}` : labels.noData}`,
    `${labels.columns.region} ${row.regionRank ? `#${row.regionRank}` : labels.noData}`,
    `${labels.columns.opr} ${row.opr === null ? labels.noData : Math.round(row.opr)}`,
    `${labels.columns.winRate} ${row.winRate === null ? labels.noData : `${Math.round(row.winRate * 100)}%`}`,
    `${labels.columns.awards} ${row.awards.length}`,
    `${labels.columns.events} ${row.events}`,
    `${labels.columns.record} ${row.wins}-${row.losses}-${row.ties}`,
  ];
  return parts.join('\n');
}

/** A line across the seasons, optionally drawn upside down for ranks. */
function LineChart({
  points,
  format,
  invert,
  labels,
}: {
  points: { season: number; value: number | null }[];
  format: (value: number | null) => string;
  invert?: boolean;
  labels: EvolutionLabels;
}) {
  const usable = points.filter((point) => point.value !== null) as { season: number; value: number }[];
  if (usable.length === 0) return <Empty>{labels.noData}</Empty>;

  const width = 520;
  const height = 180;
  const padX = 34;
  const padY = 22;

  const values = usable.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const x = (index: number) =>
    usable.length === 1 ? width / 2 : padX + (index * (width - padX * 2)) / (usable.length - 1);

  const y = (value: number) => {
    const share = (value - min) / span;
    // For a rank, a smaller number is better, so the scale is flipped.
    const placed = invert ? share : 1 - share;
    return padY + placed * (height - padY * 2);
  };

  const line = usable.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index)} ${y(point.value)}`).join(' ');

  return (
    <div className="scroll-thin overflow-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full min-w-[20rem]" role="img">
        {[0, 0.5, 1].map((ring) => (
          <line
            key={ring}
            x1={padX}
            x2={width - padX}
            y1={padY + ring * (height - padY * 2)}
            y2={padY + ring * (height - padY * 2)}
            stroke="currentColor"
            className="text-hairline"
            strokeWidth="1"
          />
        ))}

        <path d={line} fill="none" stroke="currentColor" className="text-crimsonText" strokeWidth="2" />

        {usable.map((point, index) => (
          <g key={point.season}>
            <circle cx={x(index)} cy={y(point.value)} r="4" className="fill-crimson" />
            <title>{`${point.season}: ${format(point.value)}`}</title>
            <text
              x={x(index)}
              y={y(point.value) - 10}
              textAnchor="middle"
              className="fill-current text-ink"
              style={{ fontSize: 10, fontWeight: 700 }}
            >
              {format(point.value)}
            </text>
            <text
              x={x(index)}
              y={height - 4}
              textAnchor="middle"
              className="fill-current text-dim"
              style={{ fontSize: 10 }}
            >
              {point.season}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Awards per season, with the breakdown behind a hover. */
function AwardsChart({ seasons, labels }: { seasons: SeasonEvolution[]; labels: EvolutionLabels }) {
  const peak = Math.max(...seasons.map((row) => row.awards.length), 1);

  return (
    <div className="scroll-thin overflow-auto">
      <div className="flex min-w-fit items-end gap-3">
        {seasons.map((row) => {
          const counts = new Map<string, number>();
          for (const award of row.awards) {
            const key = award.type.replace(/([a-z])([A-Z])/g, '$1 $2');
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }

          const breakdown =
            counts.size > 0
              ? [...counts.entries()].map(([name, count]) => `${name}: ${count}`).join('\n')
              : labels.noData;

          return (
            <div key={row.season} className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5">
              <span className="nums text-[13px] font-bold text-ink">{row.awards.length}</span>
              <div className="flex h-24 w-full items-end rounded bg-panel2/60">
                <div
                  title={breakdown}
                  style={{ height: `${((row.awards.length / peak) * 100).toFixed(1)}%` }}
                  className="w-full rounded bg-flare/70 transition-all duration-700 ease-out hover:bg-flare"
                />
              </div>
              <span className="nums text-[13px] text-muted">{row.season}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
