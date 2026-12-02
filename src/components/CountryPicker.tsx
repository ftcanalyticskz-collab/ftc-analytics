'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { cx } from './ui';
import { NavIcon, type NavIconName } from './shell/NavIcon';

/**
 * Country chooser with flags.
 *
 * A native `<select>` cannot hold an image, and the emoji fallback renders as
 * two bare letters on Windows -- so this is a listbox with the same flag images
 * used everywhere else. It also has a filter field, because the list runs to
 * fifty-odd countries and typing beats scrolling.
 *
 * The list is rendered into `document.body` rather than next to the button.
 * Panels on this site use `backdrop-blur`, and a backdrop filter starts a new
 * stacking context: inside one, no z-index can lift the list above the panels
 * that follow it, so the open list was painted over by the page below it. A
 * portal is the only placement that escapes every ancestor.
 */
export function CountryPicker({
  countries,
  value,
  label,
  allLabel,
  onPick,
  pending,
  counts,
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
  locale?: string;
  icon?: NavIconName;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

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
    return needle ? countries.filter((country) => country.toLowerCase().includes(needle)) : countries;
  }, [countries, filter]);

  function choose(country: string) {
    setOpen(false);
    setFilter('');
    onPick(country);
  }

  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial sm:gap-2">
      {/* Подпись слева, как на табло: фильтры встают одной строкой, а не
          лесенкой из подписей и полей разной высоты. */}
      {/* Подпись страны -- только на широком экране: на телефоне в одной
          строке с регионом ей места нет, а сама кнопка уже называет выбор. */}
      <span className="hidden shrink-0 items-center gap-1.5 text-[13px] text-dim sm:flex">
        {icon && <NavIcon name={icon} />}
        {label}
      </span>

      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((state) => !state)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cx(
          'flex h-10 w-full items-center gap-2 rounded-lg border border-hairline bg-panel2 px-2.5 text-left text-[14px] text-ink transition sm:w-[12rem]',
          'hover:border-crimson/40',
          pending && 'opacity-60',
        )}
      >
        {value && countryCode(value) && <Flag code={countryCode(value)!} title={value} />}
        {/* Пока страна не выбрана, на телефоне кнопка называется просто
            «Country»: «All countries» туда не помещалось и обрезалось до
            «All cou...», что не говорит ничего. На широком экране остаётся
            полная надпись, а подпись слева там и так есть. */}
        <span className="min-w-0 flex-1 truncate">
          {value || (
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
                  <span className="h-[15px] w-5 shrink-0" aria-hidden />
                  {allLabel}
                </Option>
              </li>
              {shown.map((country) => (
                <li key={country}>
                  <Option active={country === value} onPick={() => choose(country)}>
                    {countryCode(country) ? (
                      <Flag code={countryCode(country)!} title={country} />
                    ) : (
                      <span className="h-[15px] w-5 shrink-0" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 truncate">{country}</span>
                    {counts?.[country] ? (
                      <span className="nums shrink-0 text-[13px] text-dim">
                        {counts[country].toLocaleString(locale ?? 'en-US')}
                      </span>
                    ) : null}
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
