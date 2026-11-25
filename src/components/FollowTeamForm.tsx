'use client';

import { useRouter } from 'next/navigation';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { useState, useTransition } from 'react';

/** Sets which team the Hub shows, stored against the anonymous session. */
export function FollowTeamForm({
  current,
  label,
  placeholder,
}: {
  current: number;
  label: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(current));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const team = Number.parseInt(value.trim(), 10);
    if (!Number.isFinite(team) || team < 1) {
      setError('Enter a valid team number.');
      return;
    }

    setError(null);
    const response = await fetch('/api/prefs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team }),
    });

    if (!response.ok) {
      setError('Could not save that team.');
      return;
    }
    startTransition(() => router.refresh());
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <SearchWrap className="flex-1">
        <SearchIcon size="sm" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          inputMode="numeric"
          placeholder={placeholder}
          aria-label={label}
          className={searchFieldClass('sm')}
        />
      </SearchWrap>
      <button
        type="submit"
        disabled={pending}
        className="shrink-0 rounded-lg border border-blush/40 bg-blush/10 px-3 text-[13px] font-bold uppercase tracking-[0.12em] text-blush transition hover:bg-blush/20 disabled:opacity-50"
      >
        {label}
      </button>
      {error && <p className="w-full text-[13px] text-magma">{error}</p>}
    </form>
  );
}
