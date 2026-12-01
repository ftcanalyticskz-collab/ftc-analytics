'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useState } from 'react';
import { cx } from './ui';

export interface PickerEvent {
  code: string;
  name: string;
  country: string | null;
  countryCode: string | null;
  date: string | null;
  activity: 'live' | 'upcoming' | 'completed';
  hasMatches: boolean;
}

/**
 * The event list beside the forecasts.
 *
 * Collapsed to a handful by default: a dozen rows of qualifiers pushed the
 * forecasts themselves below the fold, and the list is a way to change event,
 * not the thing you came to read. Every row carries its date, because "which
 * of these is this weekend" is the first question asked of such a list.
 */
export function EventPicker({
  events,
  active,
  season,
  statusLabels,
  showAll,
  hideLabel,
  hint,
  collapsedCount = 5,
}: {
  events: PickerEvent[];
  active: string | null;
  season: number;
  statusLabels: { live: string; upcoming: string; completed: string };
  showAll: string;
  hideLabel: string;
  /** Says what the list is for, above it. */
  hint?: string;
  collapsedCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const shown = open ? events : events.slice(0, collapsedCount);

  return (
    <div>
      {/* The list looked like a summary of what is on, and people read it
          rather than used it. It is the control that chooses what the rest of
          the page forecasts, so it now says so before the first row. */}
      {hint && (
        <p className="border-b border-hairline px-3 py-2 text-[13px] leading-snug text-dim">{hint}</p>
      )}

      {/* Список прокручивается сам, а не растягивает страницу.
          В разгар сезона турниров под сотню, и колонка выезжала на два
          экрана вниз -- прогноз, ради которого сюда пришли, оказывался
          где-то за краем. Высота -- примерно восемь строк: видно, что список
          длинный, и при этом он помещается рядом с прогнозом. */}
      <ul className="scroll-thin max-h-[32rem] divide-y divide-hairline overflow-y-auto">
        {shown.map((event) => {
          const current = event.code === active;

          return (
            <li key={event.code}>
              <LocaleLink
                href={`/${season}/predictions?event=${event.code}`}
                aria-current={current ? 'true' : undefined}
                className={cx(
                  'group flex items-center gap-2 border-l-2 py-2.5 pl-2.5 pr-3 text-[13.5px] transition',
                  current
                    ? 'border-crimson bg-panel2 text-ink'
                    : 'border-transparent text-muted hover:border-crimson/50 hover:bg-panel2/60 hover:text-ink',
                )}
              >
                <span
                  className={cx(
                    'shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-bold uppercase tracking-[0.08em]',
                    event.activity === 'live'
                      ? 'bg-flare/15 text-flare'
                      : event.activity === 'upcoming'
                        ? 'bg-panel2 text-dim'
                        : 'bg-panel2 text-dim',
                  )}
                >
                  {statusLabels[event.activity]}
                </span>

                {event.countryCode && (
                  <img
                    src={`/flags/${event.countryCode.toLowerCase()}-40.png`}
                    width={14}
                    height={11}
                    alt=""
                    loading="lazy"
                    className="shrink-0 rounded-[2px] ring-1 ring-hairline"
                  />
                )}

                <span className="min-w-0 flex-1">
                  <span className="block truncate">{event.name}</span>
                  {/* The date is what tells two qualifiers apart. */}
                  {event.date && <span className="nums block text-[12.5px] text-dim">{event.date}</span>}
                </span>

                {/* A dot marks an event whose schedule is out. */}
                {event.hasMatches && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-crimson" aria-hidden />}

                {/* An arrow, so a row reads as somewhere to go rather than as
                    a line of a report. It is solid on the open event and
                    appears on the others under the cursor. */}
                <span
                  aria-hidden
                  className={cx(
                    'shrink-0 text-[14px] transition',
                    current ? 'text-crimsonText' : 'text-dim opacity-0 group-hover:opacity-100',
                  )}
                >
                  {'›'}
                </span>
              </LocaleLink>
            </li>
          );
        })}
      </ul>

      {events.length > collapsedCount && (
        <button
          type="button"
          onClick={() => setOpen((state) => !state)}
          className="w-full border-t border-hairline px-3 py-2 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:text-crimsonText"
        >
          {open ? hideLabel : `${showAll} (${events.length})`}
        </button>
      )}
    </div>
  );
}
