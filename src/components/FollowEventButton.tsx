'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cx } from './ui';

/**
 * Отметить турнир, прямо с его страницы или из списка.
 *
 * Решение следить за турниром приходит, когда на него смотришь, -- как и с
 * командой. Состояние держится и здесь, и на сервере: звезда отзывается сразу,
 * а не после круга до сервера и обратно.
 *
 * `compact` -- вид для строки списка: одна звезда без подписи.
 */
export function FollowEventButton({
  code,
  following,
  followLabel,
  followingLabel,
  failedLabel,
  compact = false,
}: {
  code: string;
  following: boolean;
  followLabel: string;
  followingLabel: string;
  failedLabel: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  async function toggle() {
    const next = !on;
    setOn(next);
    setFailed(false);

    const response = await fetch('/api/watchlist/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, action: next ? 'add' : 'remove' }),
    });

    if (!response.ok) {
      // Вернуть звезду на место, а не делать вид, что отметка сохранилась.
      setOn(!next);
      setFailed(true);
      return;
    }

    startTransition(() => router.refresh());
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={(event) => {
          // Строка списка -- ссылка на турнир; звезда не должна по ней уводить.
          event.preventDefault();
          event.stopPropagation();
          void toggle();
        }}
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? followingLabel : followLabel}
        title={on ? followingLabel : followLabel}
        className={cx(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[14px] leading-none transition disabled:opacity-50',
          on
            ? 'border-flare/50 bg-flare/15 text-flare'
            : 'border-hairline bg-panel2 text-dim hover:border-flare/40 hover:text-flare',
        )}
      >
        <span aria-hidden>{on ? '★' : '☆'}</span>
      </button>
    );
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? followingLabel : followLabel}
        className={
          on
            ? 'inline-flex items-center gap-1.5 rounded-lg border border-flare/50 bg-flare/15 px-2.5 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-flare transition hover:bg-flare/25 disabled:opacity-50 sm:px-3'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-flare/40 hover:text-flare disabled:opacity-50 sm:px-3'
        }
      >
        <span aria-hidden>{on ? '★' : '☆'}</span>
        {/* Wrapped -- основное действие турнира; Save рядом с ним
            на телефоне идёт без подписи, чтобы не спорить с ним весом. */}
        <span className="hidden sm:inline">{on ? followingLabel : followLabel}</span>
      </button>
      {failed && <span className="text-[12.5px] text-magma">{failedLabel}</span>}
    </span>
  );
}
