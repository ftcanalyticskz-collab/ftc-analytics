'use client';

import { useEffect, useState } from 'react';

/**
 * Follow this team, from its own page.
 *
 * The Hub could only be filled by typing a number into a form on the Hub
 * itself, which is the wrong place: you decide to follow a team while looking
 * at it.
 *
 * Состояние звезды кнопка узнаёт сама, после отрисовки. Его передавали
 * пропом, и это стоило дорого с двух сторон: профиль читал куку и ходил в
 * базу за списком на каждый показ, а каждое нажатие вызывало
 * `router.refresh()` -- полную пересборку страницы на сервере ради одного
 * символа. Теперь нажатие ждёт только сам запрос.
 */
export function FollowButton({
  team,
  followLabel,
  followingLabel,
  failedLabel,
}: {
  team: number;
  followLabel: string;
  followingLabel: string;
  failedLabel: string;
}) {
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/api/watchlist')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { teams?: number[] } | null) => {
        if (live && data?.teams) setOn(data.teams.includes(team));
      })
      .catch(() => {
        // Не смогли узнать -- звезда остаётся пустой: нажатие всё равно
        // работает, а врать про подписку хуже, чем её не показать.
      });
    return () => {
      live = false;
    };
  }, [team]);

  async function toggle() {
    const next = !on;
    setOn(next);
    setFailed(false);
    setPending(true);

    const response = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, action: next ? 'add' : 'remove' }),
    }).catch(() => null);

    setPending(false);

    if (!response?.ok) {
      // Put the button back rather than claim a follow that was not stored.
      setOn(!next);
      setFailed(true);
    }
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
