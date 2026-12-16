/**
 * Line icons for the sidebar.
 *
 * Drawn as inline SVG rather than emoji: emoji render differently on every
 * platform -- Windows had no glyph at all for several of them -- and they
 * cannot take the colour of the row they sit in. These inherit `currentColor`
 * and line up at a single stroke weight.
 */
export type NavIconName =
  | 'home'
  | 'calendar'
  | 'users'
  | 'trophy'
  | 'code'
  | 'star'
  | 'chart'
  | 'info'
  | 'book'
  | 'compare'
  | 'news'
  | 'story'
  | 'timer'
  | 'globe'
  | 'pin'
  | 'sliders'
  | 'flag'
  | 'wrench';

const PATHS: Record<NavIconName, { d: string; fill?: boolean }[]> = {
  timer: [{ d: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 2.5M9 2.5h6' }],
  globe: [{ d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.5 3.8 5.7 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.7-3.8-9S9.5 5.5 12 3Z' }],
  pin: [{ d: 'M12 21s7-6.3 7-11.5A7 7 0 0 0 5 9.5C5 14.7 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z' }],
  sliders: [{ d: 'M4 6h9M17 6h3M4 12h3M9 12h11M4 18h13M19 18h1M9 4v4M17 10v4M4 16v4' }],
  /** Лента -- газетный лист: шапка и строки. */
  news: [{ d: 'M4 5.5h16v13a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18.5zM7 9h6M7 12.5h10M7 16h10M16 9h1' }],
  /** Разбор -- столбцы с линией поверх: число и то, что из него следует. */
  story: [{ d: 'M4 20h16M6.5 20v-5M11 20v-9M15.5 20v-6M20 20V8M4.5 10.5 9 6l4 3 6.5-5' }],
  compare: [
    { d: 'M4 20V9' },
    { d: 'M10 20V4' },
    { d: 'M16 20v-7' },
    { d: 'M3 20h18' },
  ],
  home: [{ d: 'M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5' }],
  calendar: [{ d: 'M4 6.5h16v14H4zM8 3v5M16 3v5M4 11h16' }],
  users: [{ d: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 6.2a3 3 0 0 1 0 5.6M18 15c2 .7 3.5 2.4 3.5 5' }],
  trophy: [{ d: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M9 20h6M12 14v6' }],
  code: [{ d: 'm9 7-5 5 5 5M15 7l5 5-5 5' }],
  chart: [{ d: 'M4 19V5M4 19h16M8 16v-4M12 16V8M16 16v-6' }],
  info: [{ d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 7.6v.5' }],
  book: [{ d: 'M4 4.5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H4zM20 4.5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H20z' }],
  star: [{ d: 'M12 3.5 14.6 9l6 .9-4.3 4.2 1 6-5.3-2.8L6.7 20l1-6L3.4 9.9l6-.9z', fill: true }],
  /** Флаг страны -- не столбцы, чтобы не путаться с Tools рядом. */
  flag: [
    { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z' },
    { d: 'M4 22V15' },
  ],
  /** Гаечный ключ -- Tools остаётся инструментами, а не ещё одним графиком. */
  wrench: [
    {
      d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
    },
  ],
};

export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      aria-hidden
      className="shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name].map((path) => (
        <path key={path.d} d={path.d} fill={path.fill ? 'currentColor' : 'none'} />
      ))}
    </svg>
  );
}
