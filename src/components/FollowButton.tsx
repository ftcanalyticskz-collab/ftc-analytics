'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Follow this team, from its own page.
 *
 * The Hub could only be filled by typing a number into a form on the Hub
 * itself, which is the wrong place: you decide to follow a team while looking
 * at it. The state is held locally as well as refreshed, so the star reacts at
 * once instead of after the page round trip.
 */
export function FollowButton({
  team,
  following,
  followLabel,
  followingLabel,
  failedLabel,
}: {
  team: number;
  following: boolean;
  followLabel: string;
  followingLabel: string;
  failedLabel: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  async function toggle() {
    const next = !on;
    setOn(next);
    setFailed(false);

    const response = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, action: next ? 'add' : 'remove' }),
    });

    if (!response.ok) {
      // Put the button back rather than claim a follow that was not stored.
      setOn(!next);
      setFailed(true);
      return;
    }

    startTransition(() => router.refresh());
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        className={
          on
            ? 'inline-flex items-center gap-1.5 rounded-lg border border-flare/50 bg-flare/15 px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-flare transition hover:bg-flare/25 disabled:opacity-50'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-flare/40 hover:text-flare disabled:opacity-50'
        }
      >
        <span aria-hidden>{on ? '★' : '☆'}</span>
        {on ? followingLabel : followLabel}
      </button>
      {failed && <span className="text-[12.5px] text-magma">{failedLabel}</span>}
    </span>
  );
}
