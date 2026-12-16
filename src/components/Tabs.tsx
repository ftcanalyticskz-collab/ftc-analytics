'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition, type ReactNode } from 'react';
import type { TabIconName, TabSpec } from '@/lib/tabs';
import { cx } from './ui';

/**
 * Page-level tabs.
 *
 * State lives in the URL (`?tab=`), not in component state, for three reasons:
 * a tab is shareable, the browser back button works through it, and a server
 * component can render only the panel that is open instead of shipping all of
 * them. Switching is a shallow navigation, so the data already fetched for the
 * page is reused.
 */

export function Tabs({
  tabs,
  active,
  accent = 'crimson',
  size = 'sm',
  after,
}: {
  tabs: TabSpec[];
  active: string;
  accent?: 'crimson' | 'plasma' | 'scarlet' | 'blush';
  /**
   * `lg` -- icon beside the label instead of above it, bigger type.
   *
   * Для рядов из двух-трёх вкладок, где это главный выбор на странице, а не
   * один из многих: вертикальная иконка-над-подписью читалась мелко и терялась
   * рядом с фильтром над ней.
   */
  size?: 'sm' | 'lg';
  /**
   * Что-то в конце того же ряда, прижатое вправо -- ссылка на соседнюю
   * страницу, которая не вкладка (не меняет `?tab=`, уводит с этой страницы).
   */
  after?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const visible = tabs.filter((tab) => tab.available !== false);

  const accentClass = {
    crimson: 'border-crimson text-crimsonText',
    plasma: 'border-plasma text-plasma',
    scarlet: 'border-scarlet text-scarlet',
    blush: 'border-blush text-blush',
  }[accent];

  function go(id: string) {
    const query = new URLSearchParams(params.toString());
    query.set('tab', id);
    startTransition(() => router.push(`${pathname}?${query.toString()}`, { scroll: false }));
  }

  return (
    <div className={cx('mb-2.5 border-b border-hairline sm:mb-4', pending && 'opacity-70')} role="tablist">
      {/* Значок над подписью. На телефоне ряд переносится на вторую строку,
          на широком экране идёт одной и прокручивается вбок.
          Боковая прокрутка на телефоне прятала половину вкладок за краем:
          о том, что за «Наградами» есть ещё четыре, нельзя было догадаться,
          не подвинув ряд пальцем. Двух строк хватает на все девять. */}
      <div className="scroll-thin -mb-px flex flex-wrap items-end gap-x-2 gap-y-0.5 sm:flex-nowrap sm:gap-x-2 sm:gap-y-0 sm:overflow-x-auto">
        {after && <span className="order-last ml-auto flex shrink-0 items-end pb-1.5 sm:pb-2">{after}</span>}
        {visible.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => go(tab.id)}
              className={cx(
                'flex shrink-0 items-center whitespace-nowrap border-b-2 font-bold transition-colors',
                size === 'lg'
                  ? 'gap-2 px-1 pb-2.5 pt-1 text-[15px] sm:gap-2.5 sm:px-3 sm:text-[18px]'
                  : 'flex-col gap-0.5 px-1 pb-1.5 pt-1 text-[10px] sm:px-2.5 sm:pb-2 sm:text-[14px]',
                tab.wideOnly && 'hidden sm:flex',
                isActive ? accentClass : 'border-transparent text-dim hover:text-ink',
              )}
            >
              <span
                className={cx(
                  'flex items-center',
                  size === 'lg' ? 'h-[20px] sm:h-[22px]' : 'h-[17px]',
                  !isActive && 'text-crimsonText/70',
                )}
              >
                {tab.signal ? (
                  <span aria-hidden className={tab.signal === 'on' ? 'live-dot' : 'idle-dot'} />
                ) : (
                  tab.icon && <TabIcon name={tab.icon} size={size === 'lg' ? 20 : 16} />
                )}
              </span>

              <span className="flex items-center gap-0.5 sm:gap-1">
                <span className={cx(tab.signal === 'off' && 'line-through decoration-from-font')}>
                  {tab.label}
                </span>
                {/* Счёт -- обычным числом. Плашкой он весил столько же,
                    сколько сама подпись, и ряд читался вдвое длиннее. */}
                {tab.count !== null && tab.count !== undefined && (
                  <span className={cx('nums text-[10.5px] font-bold sm:text-[11.5px]', isActive ? 'text-ink/70' : 'text-dim/70')}>
                    {tab.count}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Wrapper that labels a tab's content region for assistive technology. */
export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" aria-labelledby={id} className="animate-riseIn">
      {children}
    </div>
  );
}

/**
 * The tab icons, drawn in one colour.
 *
 * `currentColor` is the whole point: the icon is the same red as the label
 * when the tab is active and the same grey when it is not, so the row reads as
 * one thing rather than as text with pictures stuck beside it.
 */
const TAB_ICON_PATHS: Record<TabIconName, string> = {
  calendar: 'M4 6.5h16v14H4zM8 3v5M16 3v5M4 11h16',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3.2 1.9',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M9 20h6M12 14v6',
  calendarDays: 'M4 6.5h16v14H4zM8 3v5M16 3v5M4 11h16M8 15h1.5M14.5 15h1.5M8 18h1.5M14.5 18h1.5',
  /** Квалификация -- флаг: с него турнир начинается. */
  flag: 'M6 21V4M6 4h11l-2 3.5L17 11H6',
  /** Рейтинг -- столбцы разной высоты. */
  bars: 'M5 20V12M10 20V6M15 20V9M20 20V4',
  /** Сетка -- две ветки, сходящиеся в одну. */
  bracket: 'M4 7h4v10H4M8 12h4M12 5v14M12 12h4M16 9h4v6h-4',
  /** Прогноз -- стрелка, уходящая в пунктир. */
  crystal: 'M4 17l5-5 3 3 4-4M17 11h3v3M20 17.5h.01M20 20.5h.01',
  /** Симулятор -- ползунки. */
  sliders: 'M5 5v14M12 5v14M19 5v14M3 9h4M10 14h4M17 8h4',
  /** Сравнение -- весы. */
  scales: 'M12 4v16M6 20h12M4 9h16M7 9l-3 5h6zM17 9l-3 5h6z',
  /** Разбор -- лампа. */
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z',
  /** Скаутинг -- лупа. */
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  /** Проход дальше -- стрелка вверх. */
  rise: 'M4 17l6-6 3.5 3.5L20 7M20 7h-5M20 7v5',
  /** Лучший счёт -- молния, не кубок: здесь про результат матча, не про место. */
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6z',
};

function TabIcon({ name, size = 16 }: { name: TabIconName; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className="shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={TAB_ICON_PATHS[name]} />
    </svg>
  );
}
