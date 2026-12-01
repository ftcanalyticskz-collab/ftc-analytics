'use client';

import { useRouter } from 'next/navigation';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { useState, useTransition } from 'react';
import { motion } from 'framer-motion';

/**
 * Input method 1 (team number) and 2 (a FIRST team URL) share one box: the server
 * accepts either, so the box does not make the user classify their own input.
 */
export function SearchForm({ defaultTeam }: { defaultTeam: number }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function resolve(raw: string): number | null {
    const trimmed = raw.trim();
    const direct = /^#?(\d{1,6})$/.exec(trimmed);
    if (direct) return Number.parseInt(direct[1], 10);
    const fromUrl = /(?:teams?|team)\/(\d{1,6})/i.exec(trimmed);
    if (fromUrl) return Number.parseInt(fromUrl[1], 10);
    const any = /(\d{3,6})/.exec(trimmed);
    return any ? Number.parseInt(any[1], 10) : null;
  }

  function submit(raw: string) {
    const team = resolve(raw);
    if (team === null) {
      setError('Enter a team number, for example 32728, or a link to a team profile.');
      return;
    }
    setError(null);
    startTransition(() => router.push(`/team/${team}`));
  }

  return (
    <div className="w-full">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(value);
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <label htmlFor="team-input" className="sr-only">
            Team number, team name or profile link
          </label>
          <SearchWrap className="flex-1">
            <SearchIcon size="lg" />
            <input
              id="team-input"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder={`Team number, e.g. ${defaultTeam}`}
              className={searchFieldClass('lg')}
              aria-describedby={error ? 'team-input-error' : undefined}
              aria-invalid={error ? true : undefined}
            />
          </SearchWrap>
          {pending && (
            <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs text-cyan">
              loading...
            </span>
          )}
        </div>

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={pending}
          className="h-14 shrink-0 rounded-xl bg-cyan px-7 text-sm font-bold uppercase tracking-[0.14em] text-void transition hover:brightness-110 disabled:opacity-60"
        >
          Open command center
        </motion.button>
      </form>

      {error && (
        <p id="team-input-error" className="mt-2 text-sm text-magma">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="label">Try</span>
        <button
          type="button"
          onClick={() => submit(String(defaultTeam))}
          className="chip transition hover:border-cyan/50 hover:text-cyan"
        >
          {defaultTeam}
        </button>
        <button
          type="button"
          onClick={() => submit('19163')}
          className="chip transition hover:border-cyan/50 hover:text-cyan"
        >
          19163
        </button>
      </div>
    </div>
  );
}
