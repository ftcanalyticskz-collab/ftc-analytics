'use client';

import { useRouter } from 'next/navigation';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { useEffect, useState, useTransition } from 'react';
import type { Dict } from '@/lib/i18n';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { cx } from './ui';

interface TeamHit {
  number: number;
  name: string | null;
  country: string | null;
}

interface EventHit {
  code: string;
  name: string;
  city: string | null;
  country: string | null;
}

/**
 * Follow a team, by number or by name.
 *
 * It used to take a team number and nothing else, which assumes you already
 * know it -- and the number is exactly what someone looking for a team by name
 * does not have. This searches as you type and follows whichever result you
 * pick; a bare number still works on its own.
 */
export function AddTeamForm({ t, full, season }: { t: Dict; full: boolean; season: number }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [hits, setHits] = useState<TeamHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  // Search as the field changes, with a short pause so a quick typist does not
  // fire a request per keystroke.
  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) {
      setHits([]);
      return;
    }

    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}&season=${season}`)
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
        .then((data: { teams?: TeamHit[] }) => {
          if (!cancelled) setHits((data.teams ?? []).slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setBusy(false);
    };
  }, [value, season]);

  async function follow(team: number) {
    setError(null);

    const response = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, action: 'add' }),
    });

    if (!response.ok) {
      setError(t.hub.saveFailed);
      return;
    }

    setValue('');
    setHits([]);
    startTransition(() => router.refresh());
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const typed = Number.parseInt(value.trim(), 10);

    // A number typed in full is followed directly; otherwise the first result.
    if (Number.isInteger(typed) && typed > 0 && String(typed) === value.trim()) {
      void follow(typed);
      return;
    }
    if (hits.length > 0) {
      void follow(hits[0].number);
      return;
    }
    setError(t.hub.invalidTeam);
  }

  if (full) {
    return <p className="text-[13px] italic text-dim">{t.hub.listFull}</p>;
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <SearchWrap className="flex-1">
          <SearchIcon size="sm" />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t.hub.addPlaceholder}
            aria-label={t.hub.addButton}
            className={searchFieldClass('sm')}
          />
        </SearchWrap>
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-lg border border-blush/40 bg-blush/10 px-3 text-[13px] font-bold uppercase tracking-[0.1em] text-blush transition hover:bg-blush/20 disabled:opacity-50"
        >
          {t.hub.addButton}
        </button>
      </div>

      {error && <p className="text-[13px] text-magma">{error}</p>}

      {value.trim().length >= 2 && (
        <ul className="scroll-thin max-h-56 overflow-auto rounded-lg border border-hairline bg-panel2/60">
          {hits.length === 0 ? (
            <li className="px-2.5 py-2 text-[13px] text-dim">{busy ? t.nav.searching : t.nav.noResults}</li>
          ) : (
            hits.map((hit) => (
              <li key={hit.number}>
                <button
                  type="button"
                  onClick={() => follow(hit.number)}
                  className="flex w-full items-center gap-2 border-b border-hairline px-2.5 py-1.5 text-left transition last:border-0 hover:bg-panel2"
                >
                  <TeamAvatar teamNumber={hit.number} season={season} size={20} />
                  {countryCode(hit.country) && (
                    <Flag code={countryCode(hit.country)!} title={hit.country ?? ''} size="sm" />
                  )}
                  <span className="nums text-[13.5px] font-bold text-ink">{hit.number}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{hit.name ?? ''}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </form>
  );
}

/**
 * Save an event, by name or by code -- the same search-as-you-type shape as
 * `AddTeamForm`, so the two "you follow" panels on the Hub behave alike.
 */
export function AddEventForm({ t, season }: { t: Dict; season: number }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [hits, setHits] = useState<EventHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) {
      setHits([]);
      return;
    }

    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}&season=${season}`)
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
        .then((data: { events?: EventHit[] }) => {
          if (!cancelled) setHits((data.events ?? []).slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setBusy(false);
    };
  }, [value, season]);

  async function save(code: string) {
    setError(null);

    const response = await fetch('/api/watchlist/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, action: 'add' }),
    });

    if (!response.ok) {
      setError(t.hub.saveFailed);
      return;
    }

    setValue('');
    setHits([]);
    startTransition(() => router.refresh());
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (hits.length > 0) {
      void save(hits[0].code);
      return;
    }
    const typed = value.trim();
    if (typed.length >= 4) {
      void save(typed);
      return;
    }
    setError(t.hub.invalidEvent);
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <SearchWrap className="flex-1">
          <SearchIcon size="sm" />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t.hub.addEventPlaceholder}
            aria-label={t.hub.followEvent}
            className={searchFieldClass('sm')}
          />
        </SearchWrap>
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-lg border border-blush/40 bg-blush/10 px-3 text-[13px] font-bold uppercase tracking-[0.1em] text-blush transition hover:bg-blush/20 disabled:opacity-50"
        >
          {t.hub.followEvent}
        </button>
      </div>

      {error && <p className="text-[13px] text-magma">{error}</p>}

      {value.trim().length >= 2 && (
        <ul className="scroll-thin max-h-56 overflow-auto rounded-lg border border-hairline bg-panel2/60">
          {hits.length === 0 ? (
            <li className="px-2.5 py-2 text-[13px] text-dim">{busy ? t.nav.searching : t.nav.noResults}</li>
          ) : (
            hits.map((hit) => (
              <li key={hit.code}>
                <button
                  type="button"
                  onClick={() => save(hit.code)}
                  className="flex w-full items-center gap-2 border-b border-hairline px-2.5 py-1.5 text-left transition last:border-0 hover:bg-panel2"
                >
                  {countryCode(hit.country) && (
                    <Flag code={countryCode(hit.country)!} title={hit.country ?? ''} size="sm" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{hit.name}</span>
                  <span className="nums shrink-0 text-[12px] text-dim">{hit.code}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </form>
  );
}

/** Remove one team from the watchlist. */
export function RemoveTeamButton({ team, label }: { team: number; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function remove() {
    await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, action: 'remove' }),
    });
    startTransition(() => router.refresh());
  }

  return (
    <button
      type="button"
      onClick={remove}
      disabled={pending}
      aria-label={`${label} ${team}`}
      title={`${label} ${team}`}
      className={cx(
        'shrink-0 rounded-md border border-hairline px-1.5 py-0.5 text-[13px] text-dim transition',
        'hover:border-magma/40 hover:text-magma disabled:opacity-50',
      )}
    >
      {'✕'}
    </button>
  );
}
