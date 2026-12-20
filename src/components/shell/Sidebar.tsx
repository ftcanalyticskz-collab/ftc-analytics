'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dict, Lang } from '@/lib/i18n';
import { localeHref, seasonFromPath, sectionPath } from '@/lib/locale';
import { NAV_SECTIONS } from '@/lib/navigation';
import { cx } from '../ui';
import { NavIcon } from './NavIcon';
import { Mark } from './Mark';
import { SocialLinks } from './SocialLinks';

/**
 * Permanent left navigation.
 *
 * Which entry is active comes from the navigation model, not from an href
 * prefix: a public team profile at `/team/21229` must light up **Teams**, and
 * the watchlist at `/hub` must not be claimed by it.
 *
 * Deliberately plain: line icons at one weight, one grey for every row, and a
 * single quiet row for where you are, marked by a two-pixel red edge. Collapses
 * to a slide-over below `lg`, because the platform is used on phones at the
 * field as much as on a laptop at home.
 *
 * Ширина и свёрнутость -- настройки читателя, а не вёрстки.
 *
 * В рейтинге двенадцать колонок, и человеку с ноутбуком меню иногда мешает
 * больше, чем помогает; на большом мониторе наоборот хочется видеть подписи
 * целиком. Поэтому колонку можно тянуть за правый край и схлопывать в полоску
 * значков. Оба значения лежат в localStorage и восстанавливаются скриптом в
 * `<head>` до первой отрисовки -- ширина приходит переменной `--ftc-sidebar`,
 * на которую опирается и отступ страницы.
 */

/** Границы ширины: уже -- подписи рвутся, шире -- колонка ест таблицу. */
const MIN_WIDTH = 208;
const MAX_WIDTH = 340;
const DEFAULT_WIDTH = 240;
const WIDTH_KEY = 'ftc_sidebar_w';
const COLLAPSED_KEY = 'ftc_sidebar_collapsed';

/** Единственное место, где ширина попадает в разметку. */
function applyWidth(px: number) {
  document.documentElement.style.setProperty('--ftc-sidebar', `${px}px`);
}

/** Запись настройки: в приватном режиме она просто не переживёт перезагрузку. */
function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Хранилище закрыто -- настройка живёт до конца вкладки, и это нормально.
  }
}

export function Sidebar({
  t,
  season,
  lang,
}: {
  t: Dict;
  season: number;
  lang: Lang;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  /**
   * Первая отрисовка всегда «развёрнуто», как у переключателя темы: на сервере
   * настройки нет, и разойтись с разметкой клиента нельзя. Видимую часть --
   * ширину и спрятанные подписи -- к этому моменту уже сделал скрипт в
   * `<head>`; здесь состояние нужно кнопке, подсказкам для чтения с экрана и
   * пересчёту при тяге.
   */
  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const stored = Number.parseInt(window.localStorage.getItem(WIDTH_KEY) ?? '', 10);
    if (stored >= MIN_WIDTH && stored <= MAX_WIDTH) setWidth(stored);
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === '1');
  }, []);

  // A navigation closes the drawer; leaving it open over the new page is the
  // single most annoying mobile-nav bug.
  useEffect(() => setOpen(false), [pathname]);

  // Esc закрывает ящик: промахнуться по затемнению мимо колонки легко, а на
  // планшете с клавиатурой это первое, что пробуют.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  /**
   * The top bar asks for the menu.
   *
   * A window event rather than a context provider: the opener and the drawer
   * are in different branches of the tree, and this is one listener against a
   * provider wrapped round the whole app for a single boolean.
   */
  useEffect(() => {
    const openMenu = () => setOpen(true);
    window.addEventListener('ftc:menu', openMenu);
    return () => window.removeEventListener('ftc:menu', openMenu);
  }, []);

  /**
   * Развернуть обратно, позванным из шапки.
   *
   * Свёрнутая колонка занимает нулевую ширину (см. `toggleCollapsed`), и её
   * собственная кнопка разворачивания пропадает вместе с ней -- без этого
   * свернуть сайдбар можно было бы, а вот развернуть обратно нечем.
   * `TopNavIcons.tsx` в шапке зовёт это тем же окном-событием, что и ящик на
   * телефоне.
   */
  useEffect(() => {
    const expand = () => {
      setCollapsed(false);
      document.documentElement.removeAttribute('data-sidebar-collapsed');
      applyWidth(width);
      remember(COLLAPSED_KEY, '0');
    };
    window.addEventListener('ftc:sidebar-expand', expand);
    return () => window.removeEventListener('ftc:sidebar-expand', expand);
  }, [width]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((was) => {
      const next = !was;
      document.documentElement.toggleAttribute('data-sidebar-collapsed', next);
      applyWidth(next ? 0 : width);
      remember(COLLAPSED_KEY, next ? '1' : '0');
      return next;
    });
  }, [width]);

  const resetWidth = () => {
    setWidth(DEFAULT_WIDTH);
    applyWidth(DEFAULT_WIDTH);
    remember(WIDTH_KEY, String(DEFAULT_WIDTH));
  };

  /**
   * Тяга за правый край.
   *
   * Указатель захватывается ручкой (`setPointerCapture`), поэтому движение
   * продолжает приходить, даже когда курсор убежал за край окна -- без захвата
   * колонка застревала на полпути, если тянуть рывком.
   */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (collapsed) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    document.documentElement.setAttribute('data-sidebar-resizing', '');
    setResizing(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizing) return;
    const left = asideRef.current?.getBoundingClientRect().left ?? 0;
    const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(e.clientX - left)));
    setWidth(next);
    applyWidth(next);
  };

  const endResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizing) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    document.documentElement.removeAttribute('data-sidebar-resizing');
    setResizing(false);
    remember(WIDTH_KEY, String(width));
  };

  /** Клавиатура вместо мыши: стрелки двигают край, Home возвращает исходную. */
  const onHandleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 24 : 8;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, width + (e.key === 'ArrowRight' ? step : -step)),
      );
      setWidth(next);
      applyWidth(next);
      remember(WIDTH_KEY, String(next));
    } else if (e.key === 'Home') {
      e.preventDefault();
      resetWidth();
    }
  };

  /**
   * Сезон из адреса главнее пропса: макет не перерисовывается при переходе
   * внутри него, и меню продолжало бы вести в тот год, из которого ушли.
   */
  const activeSeason = seasonFromPath(pathname ?? '/') || season;
  const withSeason = (href: string) =>
    href.startsWith('http') ? href : localeHref(lang, activeSeason, href);

  const sections = NAV_SECTIONS.filter(
    (section) => section.inSidebar !== false && !section.adminOnly,
  );

  const tools = NAV_SECTIONS.filter((section) => section.inTools && !section.adminOnly);

  const renderItem = (section: (typeof NAV_SECTIONS)[number]) => {
    const current = section.owns(sectionPath(pathname));

    return (
      <li key={section.id} className="relative">
        <Link
          href={withSeason(section.href)}
          aria-current={current ? 'page' : undefined}
          className={cx(
            'sb-row group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors',
            current
              ? 'bg-panel2 font-medium text-ink shadow-[inset_2px_0_0_0_rgb(var(--c-crimson))]'
              : 'text-muted hover:bg-panel2/70 hover:text-ink',
          )}
        >
          <NavIcon name={section.icon} />
          <span className="sb-label min-w-0 truncate">{t.nav[section.key]}</span>

          {/* Подсказка свёрнутого меню: на чистом CSS, без состояния --
              значок без подписи обязан называть себя, а задержка у
              системного `title` для этого слишком велика. */}
          <span
            aria-hidden
            className="sb-tip pointer-events-none absolute left-full top-1/2 z-10 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-hairline bg-panel px-2 py-1 text-[12px] text-ink opacity-0 [box-shadow:var(--shadow-lift)] transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            {t.nav[section.key]}
          </span>
        </Link>
      </li>
    );
  };

  const body = (
    <div className="flex h-full flex-col gap-1 px-2 py-3">
      {/* Голова: знак, название и кнопка сворачивания. В полоске они встают
          друг под друга -- рядом на шестидесяти пикселях знак сминался в
          ничто, а кнопка налезала на него. */}
      <div className="sb-head mb-1 flex items-center gap-2 px-1">
        <Link
          href={localeHref(lang, activeSeason, '/')}
          className="sb-brand flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-[13px] font-extrabold uppercase tracking-[0.06em] text-ink transition hover:text-crimsonText"
        >
          <span className="shrink-0 text-crimsonText">
            <Mark size={26} />
          </span>
          <span className="sb-label min-w-0 truncate">
            FTC <span className="text-crimsonText">Analytics</span>
          </span>
        </Link>

        {/* Только на широком экране: в выдвижном ящике сворачивать нечего. */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? t.nav.openMenu : t.nav.primary}
          aria-expanded={!collapsed}
          title={collapsed ? t.nav.openMenu : t.nav.primary}
          className="sb-collapse hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-dim transition hover:bg-panel2 hover:text-ink lg:flex"
        >
          <Chevron flipped={collapsed} />
        </button>
      </div>

      <nav aria-label={t.nav.primary} className="min-w-0">
        <ul className="space-y-0.5">{sections.map(renderItem)}</ul>
      </nav>

      {/* Вторая группа: то, за чем заходят реже основного списка. Избранное
          уже считалось сюда (`tools`), но список никогда не выводился --
          дойти можно было только прямой ссылкой на `/hub`. */}
      {tools.length > 0 && (
        <nav aria-label={t.nav.primary} className="min-w-0">
          <ul className="space-y-0.5 border-t border-hairline pt-1">{tools.map(renderItem)}</ul>
        </nav>
      )}

      {/* Пустая колонка под списком разделов -- и созвездие вместо голого
          чёрного поля: тот же холодный оттенок, что и у звёзд в recap-карточке
          (--c-starlight), и тот же мотив, что в знаке команды -- искра, не
          заливка цветом. `flex-1` занимает именно то место, что иначе стояло
          бы пустым до `mt-auto` подвала; минимальная высота, чтобы на низкой
          колонке (выдвижной ящик на телефоне) оно не схлопывалось в ничто. */}
      <div className="sb-constellation min-h-[120px] flex-1" aria-hidden>
        <Constellation />
      </div>

      {/* Ссылки на соцсети прижаты к низу колонки. В полоске значков им места
          нет: шесть кружков в один столбец -- это уже не подвал, а второй
          список. */}
      <div className="sb-foot border-t border-hairline pt-3">
        <SocialLinks t={t} />
      </div>
    </div>
  );

  return (
    <>
      {/* The opener lives in the top bar.
          A round button floating over the page covered the last rows of
          whatever was behind it, and on a phone that is a third of the screen
          width wasted on chrome. The bar already spans the top and had room.
          They talk through a window event rather than a context provider:
          one listener, no tree to rearrange.

          Затемнение не снимается из разметки, а гаснет: иначе ящик уезжал
          влево по-прежнему плавно, а фон под ним пропадал рывком. */}
      <div
        className={cx(
          'fixed inset-0 z-[55] bg-void/70 backdrop-blur-sm transition-opacity duration-200 lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setOpen(false)}
        role="presentation"
      />

      <aside
        ref={asideRef}
        className={cx(
          // Постоянная колонка на широком экране, выдвижная на узком. Разделы
          // стояли строкой таблеток в шапке: там они соревновались за место с
          // поиском и сезоном, и каждый новый раздел отнимал ширину у поля
          // поиска. В колонке их можно читать списком и добавлять не считая.
          'sb-aside fixed inset-y-0 left-0 z-[60] w-[17rem] border-r border-hairline bg-carbon/95 backdrop-blur',
          'lg:w-[var(--ftc-sidebar,240px)]',
          // Пока тянут за край, переход выключен: он превращал слежение за
          // курсором в запаздывание на полкадра.
          resizing ? 'transition-none' : 'transition-[transform,width] duration-200 ease-out',
          open ? 'translate-x-0' : '-translate-x-full',
          'lg:translate-x-0',
        )}
      >
        {body}

        {/* Ручка: сама полоса шириной в пиксель, попасть по ней можно с трёх. */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          onDoubleClick={resetWidth}
          onKeyDown={onHandleKey}
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={t.nav.primary}
          aria-valuenow={width}
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          className={cx(
            'absolute inset-y-0 -right-1 hidden w-2 cursor-col-resize touch-none outline-none lg:block',
            collapsed && 'lg:hidden',
          )}
        >
          <div
            className={cx(
              'mx-auto h-full w-px transition-colors',
              resizing ? 'bg-crimson' : 'bg-transparent hover:bg-crimson/60',
            )}
          />
        </div>
      </aside>
    </>
  );
}

/**
 * Созвездие вместо пустого поля под списком разделов.
 *
 * Первая попытка связала линией все точки подряд сверху вниз -- один зигзаг
 * через всю колонку, не похожий на небо. Настоящее созвездие -- это одна
 * небольшая узнаваемая фигура (здесь -- ковш, четыре звезды подряд) в
 * компактном пятне, а вокруг неё -- одиночные звёзды без единой линии:
 * большинству звёзд в небе не с кем соединяться. Координаты детерминированные,
 * не случайные, чтобы колонка не перерисовывалась иначе при каждой загрузке.
 */
function Constellation() {
  // Ковш: четыре звезды подряд, в своём углу, а не во всю высоту колонки.
  const dipper: [number, number, number][] = [
    [34, 108, 1.8],
    [58, 98, 2.8],
    [84, 112, 2.2],
    [70, 136, 1.6],
  ];
  const dipperPath = dipper.map(([x, y]) => `${x},${y}`).join(' ');

  // Одиночные звёзды, разбросанные по остальному полю -- без связей.
  const loose: [number, number, number][] = [
    [16, 18, 1.2],
    [92, 14, 1.4],
    [46, 36, 1],
    [100, 56, 1.1],
    [12, 68, 1.6],
    [28, 170, 1.2],
    [96, 178, 1.3],
    [52, 196, 1],
    [78, 214, 1.1],
    [20, 222, 1.3],
  ];

  return (
    <svg viewBox="0 0 120 240" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <polyline
        points={dipperPath}
        fill="none"
        stroke="rgb(var(--c-starlight) / 0.3)"
        strokeWidth={1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {dipper.map(([x, y, r], index) => (
        <circle key={`d${index}`} cx={x} cy={y} r={r} fill="rgb(var(--c-starlight) / 0.9)" />
      ))}
      {loose.map(([x, y, r], index) => (
        <circle key={`l${index}`} cx={x} cy={y} r={r} fill="rgb(255 255 255 / 0.35)" />
      ))}
    </svg>
  );
}

/** Шеврон сворачивания. Отдельный значок, а не NavIcon: тот про разделы. */
function Chevron({ flipped }: { flipped: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('transition-transform duration-200', flipped && 'rotate-180')}
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}
