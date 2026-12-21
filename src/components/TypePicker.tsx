'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GROUP_ORDER, eventTypeLabel, groupEventTypes, type EventGroupId } from '@/lib/eventTypes';
import { EventTypeBadge } from './EventTypeBadge';
import { cx } from './ui';
import { NavIcon } from './shell/NavIcon';

/**
 * Event-type filter: grouped, named, and more than one at a time.
 *
 * The provider's own values are raw enum names and a flat list of them makes
 * the common choices impossible to express -- "official events only" is six
 * types, not one. Here they are grouped the way FTC separates them, with a
 * checkbox per type and one per group that takes the whole group with it.
 *
 * Rendered into `document.body`: panels on this site use `backdrop-blur`, which
 * starts a stacking context no z-index can escape from the inside.
 */
export function TypePicker({
  types,
  value,
  label,
  allLabel,
  groupLabels,
  onPick,
  pending,
}: {
  /** The raw values present this season. */
  types: string[];
  /** The chosen raw values; empty means every type. */
  value: string[];
  label: string;
  allLabel: string;
  groupLabels: Record<EventGroupId, string>;
  onPick: (values: string[]) => void;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => groupEventTypes(types), [types]);
  const chosen = new Set(value);

  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    function place() {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(300, window.innerWidth - 16);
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

  function toggle(type: string) {
    onPick(chosen.has(type) ? value.filter((entry) => entry !== type) : [...value, type]);
  }

  function toggleGroup(options: { value: string }[]) {
    const values = options.map((option) => option.value);
    const allOn = values.every((entry) => chosen.has(entry));
    onPick(allOn ? value.filter((entry) => !values.includes(entry)) : [...new Set([...value, ...values])]);
  }

  // What the closed button says: one type by name, several as a count.
  const summary =
    value.length === 0 ? allLabel : value.length === 1 ? eventTypeLabel(value[0]) : `${value.length} × ${label}`;

  return (
    <div
      ref={box}
      className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-initial sm:flex-row sm:items-center sm:gap-2"
    >
      {/* Подпись -- только на телефоне: там текст самой кнопки обрезается до
          «All ty...», и узнать фильтр больше не по чему. На широком экране
          кнопка называет себя сама, а подпись была лишней. */}
      <span className="label sm:hidden">{label}</span>

      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((state) => !state)}
        aria-haspopup="listbox"
        aria-label={label}
        aria-expanded={open}
        className={cx(
          'flex h-10 w-full items-center gap-2 rounded-lg border border-hairline bg-panel2 px-2.5 text-left text-[14px] text-ink transition sm:w-[12rem]',
          'hover:border-crimson/40',
          pending && 'opacity-60',
        )}
      >
        <NavIcon name="sliders" />
        <span className="min-w-0 flex-1 truncate">{summary}</span>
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
            className="scroll-thin fixed z-[80] max-h-[22rem] overflow-auto rounded-xl border border-hairline bg-carbon p-1 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => onPick([])}
              className={cx(
                'mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[14px] transition',
                value.length === 0
                  ? 'bg-crimson/15 font-semibold text-crimsonText'
                  : 'text-muted hover:bg-panel2 hover:text-ink',
              )}
            >
              {allLabel}
            </button>

            {groups.map((group) => {
              const values = group.options.map((option) => option.value);
              const allOn = values.every((entry) => chosen.has(entry));
              const someOn = !allOn && values.some((entry) => chosen.has(entry));

              return (
                <div key={group.group} className="border-t border-hairline pt-1 first:border-0">
                  <Row
                    checked={allOn}
                    mixed={someOn}
                    onToggle={() => toggleGroup(group.options)}
                    className="font-bold text-ink"
                  >
                    {groupLabels[group.group] ?? group.group}
                  </Row>

                  {group.options.map((option) => (
                    <Row
                      key={option.value}
                      checked={chosen.has(option.value)}
                      onToggle={() => toggle(option.value)}
                      className="pl-7 text-muted"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate">{option.label}</span>
                        <EventTypeBadge type={option.value} />
                      </span>
                    </Row>
                  ))}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

function Row({
  checked,
  mixed,
  onToggle,
  className,
  children,
}: {
  checked: boolean;
  mixed?: boolean;
  onToggle: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? 'mixed' : checked}
      onClick={onToggle}
      className={cx(
        'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13.5px] transition hover:bg-panel2',
        className,
      )}
    >
      <span
        aria-hidden
        className={cx(
          'flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[12.5px] font-bold',
          checked || mixed ? 'border-crimson bg-crimson/20 text-crimsonText' : 'border-hairline bg-panel',
        )}
      >
        {checked ? '✓' : mixed ? '–' : ''}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}

export { GROUP_ORDER };
