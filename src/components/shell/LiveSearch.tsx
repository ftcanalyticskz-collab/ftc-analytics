'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { SearchResults } from '@/lib/search';
import { clearRecent, readRecent, rememberSearch, type RecentSearch } from '@/lib/recentSearch';
import { TeamAvatar } from '../TeamAvatar';
import { cx } from '../ui';
import { placeLine } from '@/lib/regions';

/**
 * Answers already received, kept for the life of the page.
 *
 * Typing a team number asks four questions as the digits arrive, and deleting
 * a digit asks one that was already answered. The server caches too, but the
 * fastest request is the one never sent: with this, going back a character is
 * instant and costs nothing.
 */
const memo = new Map<string, SearchResults>();


/**
 * Live search over teams and events.
 *
 * Results appear while typing: each keystroke is debounced, and an in-flight
 * request is aborted when the next one starts so a slow reply can never
 * overwrite a newer one. Keyboard navigation is wired because this is the
 * primary way anyone moves around the platform.
 */
/**
 * `bar` is the compact field in the top bar. `hero` is the same search drawn
 * large, with a magnifier and a standing red ring, for the home page -- which
 * used to carry a second, separate search component of its own. Two of them
 * meant two histories under two different storage keys, so what you had looked
 * at on the home page was not what the top bar offered.
 */
export function LiveSearch({
  t,
  season,
  variant = 'bar',
}: {
  t: Dict;
  season: number;
  variant?: 'bar' | 'hero';
}) {
  const hero = variant === 'hero';
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [value, setValue] = useState('');
  /**
   * Results are kept with the query that produced them.
   *
   * Without that pairing a reply for "327" stayed on screen under "32728", and
   * a request that failed left the previous empty answer showing -- which is
   * how a working search came to say "nothing found" about a team that exists.
   */
  const [answer, setAnswer] = useState<{ query: string; results: SearchResults } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [recent, setRecent] = useState<RecentSearch[]>([]);

  // The last few things opened from here, kept in this browser only.
  useEffect(() => {
    setRecent(readRecent());
  }, []);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) {
      setAnswer(null);
      setFailed(false);
      setBusy(false);
      return;
    }

    // Already answered on this page: show it without touching the network.
    const hit = memo.get(`${season}:${query}`);
    if (hit) {
      setAnswer({ query, results: hit });
      setFailed(false);
      setBusy(false);
      return;
    }

    setBusy(true);
    setFailed(false);

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}&season=${season}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          setFailed(true);
          return;
        }
        const results = (await response.json()) as SearchResults;
        memo.set(`${season}:${query}`, results);
        setAnswer({ query, results });
        setCursor(-1);
      } catch (error) {
        // An abort is the next keystroke taking over, not a failure.
        if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [value, season]);

  // Cmd/Ctrl+K focuses search from anywhere.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const query = value.trim();
  const current = answer && answer.query === query ? answer.results : null;
  /** True once this exact query has been answered, which is when "nothing
   *  found" may be said at all. */
  const answered = Boolean(current) && !busy;

  /**
   * Турниры -- выше команд.
   *
   * Команд десятки тысяч, и поиск по ним нечёткий: на «iqanat» провайдер
   * возвращает сотни команд, в которых этого слова нет вовсе. Турниров за
   * сезон сотни, и совпадение по названию там точное. Пока команды шли
   * первыми, восемь строк нечёткого мусора заслоняли единственный настоящий
   * ответ -- «IQanat FIRST Regional» -- и его не было видно без прокрутки.
   */
  const rows = [
    ...(current?.events ?? []).map((event) => ({
      key: `event-${event.season}-${event.code}`,
      href: `/${event.season}/events/${event.code}`,
      primary: event.name,
      secondary: [event.city, event.country, event.start].filter(Boolean).join(' · '),
      tag: t.nav.eventTag,
      tone: 'cyan' as const,
      /** Турниру плитки не положено -- она есть только у команды. */
      team: null as number | null,
    })),
    ...(current?.teams ?? []).map((team) => ({
      team: team.number as number | null,
      key: `team-${team.number}`,
      href: `/${season}/teams/${team.number}`,
      primary: `${team.number} — ${team.name}`,
      secondary: placeLine(team.city, team.state, team.country),
      tag: t.nav.teamTag,
      tone: 'crimson' as const,
    })),
  ];

  function go(index: number) {
    const row = rows[index];
    if (!row) return;

    setRecent(rememberSearch({ href: row.href, primary: row.primary, tag: row.tag, tone: row.tone }));
    setOpen(false);
    setValue('');
    setAnswer(null);
    router.push(row.href);
  }

  return (
    <div className="relative min-w-0 flex-1">
      {hero && (
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute left-4 top-1/2 z-50 h-5 w-5 -translate-y-1/2 text-dim sm:h-6 sm:w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.6-3.6" />
        </svg>
      )}
      <input
        ref={inputRef}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setCursor((index) => Math.min(index + 1, rows.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setCursor((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            if (cursor >= 0) go(cursor);
            else if (/^\d{1,6}$/.test(value.trim())) router.push(`/${season}/teams/${value.trim()}`);
            else if (rows.length > 0) go(0);
          }
        }}
        type="search"
        role="combobox"
        aria-expanded={open && rows.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={hero ? t.home.searchPlaceholder : t.nav.searchPlaceholder}
        className={cx(
          'relative z-40 w-full rounded-lg bg-panel text-ink outline-none transition',
          hero
            ? // Главное поле страницы: его выделяет размер, а не цвет. Красным
              // оно горело всегда -- и в покое тоже, -- и рядом с таким же
              // красным рейтингом страница читалась одним пятном.
              'h-9 rounded-xl border border-hairline pl-9 pr-2 text-[14px] placeholder:text-dim hover:border-muted focus:border-crimson sm:h-14 sm:pl-14 sm:pr-4 sm:text-base'
            : 'h-9 border border-hairline px-3 text-[14px] placeholder:text-dim focus:border-crimson/50',
        )}
      />

      {busy && (
        <span
          className={cx(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-dim',
            hero ? 'right-4 text-[13px]' : 'right-3 text-[12.5px]',
          )}
        >
          {'…'}
        </span>
      )}

      {/* The panel is open while searching, and also while the empty field
          has history to offer. */}
      {open && (query.length >= 2 || (query.length === 0 && recent.length > 0)) && (
        <div
          aria-hidden
          className="fixed inset-0 z-30 bg-void/80"
          onClick={() => setOpen(false)}
        />
      )}

      {open && (query.length >= 2 || (query.length === 0 && recent.length > 0)) && (
        <div
          id={listId}
          role="listbox"
          /* Kept to the width of the field rather than stretched across the
             bar, so it cannot reach under the season and language controls. */
          className="scroll-thin absolute left-0 top-11 z-50 max-h-[26rem] w-full max-w-[28rem] overflow-auto rounded-xl border border-hairline bg-carbon shadow-2xl ring-1 ring-black/40"
        >
          {/* An empty field offers where you have been rather than nothing. */}
          {query.length === 0 ? (
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2">
                <span className="label">{t.nav.recent}</span>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setRecent(clearRecent())}
                  className="text-[13px] font-semibold text-crimsonText transition hover:underline"
                >
                  {t.nav.clear}
                </button>
              </div>
              <ul>
                {recent.map((entry) => (
                  <li key={entry.href}>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setOpen(false);
                        setValue('');
                        router.push(entry.href);
                      }}
                      className="flex w-full items-center gap-2 border-b border-hairline px-3 py-2 text-left transition last:border-0 hover:bg-panel2"
                    >
                      {/* Filled rather than tinted: in a list of past searches
                          the kind is what you scan by, and a faint outline of
                          it disappeared among the names. */}
                      <span
                        className={cx(
                          'shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wider text-white',
                          entry.tone === 'crimson' ? 'bg-crimsonDeep' : 'bg-cyan/80',
                        )}
                      >
                        {entry.tag}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{entry.primary}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : failed ? (
            /* A request that failed is said so, instead of being reported as
               a team that does not exist. */
            <p className="px-3 py-4 text-center text-[13.5px] text-magma">{t.event.scoreFailed}</p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13.5px] text-dim">
              {answered ? t.nav.noResults : t.nav.searching}
            </p>
          ) : (
            <ul>
              {rows.map((row, index) => (
                <li key={row.key}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === cursor}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => go(index)}
                    onMouseEnter={() => setCursor(index)}
                    className={cx(
                      'flex w-full items-center gap-2 border-b border-hairline px-3 py-2 text-left last:border-0 transition',
                      index === cursor ? 'bg-panel2' : 'hover:bg-panel2/60',
                    )}
                  >
                    {row.team !== null && <TeamAvatar teamNumber={row.team} season={season} size={20} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-ink">{row.primary}</span>
                      {row.secondary && <span className="block truncate text-[13px] text-dim">{row.secondary}</span>}
                    </span>
                    <span
                      className={cx(
                        'shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-bold uppercase tracking-wider',
                        row.tone === 'crimson' ? 'bg-crimson/10 text-crimsonText' : 'bg-cyan/10 text-cyan',
                      )}
                    >
                      {row.tag}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
