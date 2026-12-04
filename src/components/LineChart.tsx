import { Empty } from './ui';

/**
 * A line across a row of points, optionally drawn upside down for ranks.
 *
 * Hand-drawn SVG rather than a charting library: it is a few simple shapes,
 * it inherits the site's own colours instead of fighting a library's theme,
 * and it adds nothing to the bundle. Each point is a plain element with a
 * title, so a hover gives the detail without any of it being required to
 * read the chart. Lifted out of `TeamEvolution` so a second trend -- OPR
 * across one season's events, rather than across seasons -- can draw the
 * same way instead of a second hand-rolled chart.
 */
export interface LinePoint {
  /** Unique per point, for the SVG key. */
  key: string | number;
  /** Printed under the point. */
  label: string;
  value: number | null;
  /** Full detail for the hover title, if longer than `label`. */
  title?: string;
}

export function LineChart({
  points,
  format,
  invert,
  noData,
}: {
  points: LinePoint[];
  format: (value: number | null) => string;
  invert?: boolean;
  noData: string;
}) {
  const usable = points.filter((point) => point.value !== null) as (LinePoint & { value: number })[];
  if (usable.length === 0) return <Empty>{noData}</Empty>;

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
          <g key={point.key}>
            <circle cx={x(index)} cy={y(point.value)} r="4" className="fill-crimson" />
            <title>{`${point.title ?? point.label}: ${format(point.value)}`}</title>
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
              {point.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
