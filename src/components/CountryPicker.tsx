'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { cx } from './ui';
import { NavIcon, type NavIconName } from './shell/NavIcon';

export interface ListPickerItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  /** Pre-formatted (locale, thousands separators) -- the picker renders it as-is. */
  count?: string;
}

/**
 * A searchable listbox: a button that opens a filterable list in a portal.
 *
 * A native `<select>` cannot hold an image (so no flags), and a long list
 * without a filter field means scrolling past fifty-odd options to find one.
 * `CountryPicker` below is this with flags; `RegionCascade`'s region list
 * uses it directly, with no icon, so both geography filters behave alike.
 *
 * The list is rendered into `document.body` rather than next to the button.
 * Panels on this site use `backdrop-blur`, and a backdrop filter starts a new
 * stacking context: inside one, no z-index can lift the list above the panels
 * that follow it, so the open list was painted over by the page below it. A
 * portal is the only placement that escapes every ancestor.
 */
export function ListPicker({
  items,
  value,
  valueIcon,
  label,
  allLabel,
  onPick,
  pending,
  disabled,
  icon,
}: {
  items: ListPickerItem[];
  value: string;
  /** Icon shown on the trigger button next to the selected value, if any. */
  valueIcon?: React.ReactNode;
  label: string;
  allLabel: string;
  onPick: (key: string) => void;
  pending?: boolean;
  disabled?: boolean;
  icon?: NavIconName;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hasIcons = items.some((item) => item.icon);

  /** Where to draw the list, in viewport coordinates. */
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);

  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      // The list is not inside this element any more, so both are checked.
      if (!box.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    function place() {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(320, window.innerWidth - 16);
      // Kept on screen when the button sits near the right edge.
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      setAt({ left, top: rect.bottom + 4, width });
    }

    place();
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return needle ? items.filter((item) => item.label.toLowerCase().includes(needle)) : items;
  }, [items, filter]);

  function choose(key: string) {
    setOpen(false);
    setFilter('');
    onPick(key);
  }

  const selected = items.find((item) => item.key === value);

  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial sm:gap-2">
      {/* Подписи рядом с кнопкой больше нет.
          Она стояла слева -- «Country» перед кнопкой «All countries», -- и
          называла то же самое второй раз, занимая при этом столько же места,
          сколько сам выбор. Иконка переехала внутрь кнопки: она и так
          говорит, о чём фильтр, а строка стала вдвое короче. Текст подписи
          остался там, где он работает: в aria-label, в поле поиска -- и на
          телефоне над кнопкой, где её собственный текст обрезается до
          «All coun...» и узнать фильтр больше не по чему. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-initial sm:gap-0">
      <span className="label sm:hidden">{label}</span>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((state) => !state)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-label={label}
        aria-expanded={open}
        className={cx(
          'flex h-10 w-full items-center gap-2 rounded-lg border border-hairline bg-panel2 px-2.5 text-left text-[14px] text-ink transition sm:w-[12rem]',
          'hover:border-crimson/40',
          (pending || disabled) && 'opacity-60',
        )}
      >
        {icon && !valueIcon && <NavIcon name={icon} />}
        {valueIcon}
        {/* Пока ничего не выбрано, на телефоне кнопка называется просто своим
            лейблом: полная надпись («All countries» и т.п.) туда не помещалась
            и обрезалась до нечитаемого обрывка. На широком экране остаётся
            полная надпись, а подпись слева там и так есть. */}
        <span className="min-w-0 flex-1 truncate">
          {selected?.label || (
            <>
              <span className="sm:hidden">{label}</span>
              <span className="hidden sm:inline">{allLabel}</span>
            </>
          )}
        </span>
        <span aria-hidden className="text-[11.5px] text-dim">
          ▼
        </span>
      </button>
      </div>

      {open &&
        at &&
        createPortal(
          <div
            ref={list}
            style={{ left: at.left, top: at.top, width: at.width }}
            className="fixed z-[80] rounded-xl border border-hairline bg-carbon p-1 shadow-2xl"
          >
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              autoFocus
              type="search"
              placeholder={label}
              className="mb-1 h-9 w-full rounded-lg border border-hairline bg-panel px-2.5 text-[14px] text-ink outline-none placeholder:text-dim focus:border-crimson/50"
            />

            <ul role="listbox" aria-label={label} className="scroll-thin max-h-[18rem] overflow-auto">
              <li>
                <Option active={!value} onPick={() => choose('')}>
                  {hasIcons && <span className="h-[15px] w-5 shrink-0" aria-hidden />}
                  {allLabel}
                </Option>
              </li>
              {shown.map((item) => (
                <li key={item.key}>
                  <Option active={item.key === value} onPick={() => choose(item.key)}>
                    {item.icon ?? (hasIcons && <span className="h-[15px] w-5 shrink-0" aria-hidden />)}
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.count && <span className="nums shrink-0 text-[13px] text-dim">{item.count}</span>}
                  </Option>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  );
}

function Option({
  active,
  onPick,
  children,
}: {
  active: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onPick}
      className={cx(
        'flex w-full items-center gap-2 truncate rounded-lg px-2 py-2 text-left text-[14px] transition',
        active ? 'bg-crimson/15 font-semibold text-crimsonText' : 'text-muted hover:bg-panel2 hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Country chooser with flags -- `ListPicker` with each item's icon set to its
 * flag. Kept as its own component because every caller already passes a flat
 * `countries` + `counts` shape, not `ListPickerItem[]`.
 */
export function CountryPicker({
  countries,
  value,
  label,
  allLabel,
  onPick,
  pending,
  counts,
  countUnit,
  locale,
  icon,
}: {
  countries: string[];
  value: string;
  label: string;
  allLabel: string;
  onPick: (country: string) => void;
  pending?: boolean;
  /** How much each country holds, shown beside its name. */
  counts?: Record<string, number>;
  /** What `counts` is counting -- "teams", "events" -- so the same flag and
   * number on two different pages don't read as the one fact disagreeing
   * with itself. */
  countUnit?: string;
  locale?: string;
  icon?: NavIconName;
}) {
  const items = useMemo(
    () =>
      countries.map((country) => {
        const code = countryCode(country);
        return {
          key: country,
          label: country,
          icon: code ? <Flag code={code} title={country} /> : undefined,
          count: counts?.[country]
            ? `${counts[country].toLocaleString(locale ?? 'en-US')}${
                countUnit ? ` ${counts[country] === 1 ? countUnit.replace(/s$/, '') : countUnit}` : ''
              }`
            : undefined,
        };
      }),
    [countries, counts, countUnit, locale],
  );

  const valueCode = value && countryCode(value);

  return (
    <ListPicker
      items={items}
      value={value}
      valueIcon={valueCode ? <Flag code={valueCode} title={value} /> : undefined}
      label={label}
      allLabel={allLabel}
      onPick={onPick}
      pending={pending}
      icon={icon}
    />
  );
}
