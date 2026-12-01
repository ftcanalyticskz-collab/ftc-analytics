'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { CardKind, MatchCard } from '@/lib/adminStore';
import { Panel, cx } from '../ui';

/** Матч в том виде, в каком его правит админ: подпись и кто на поле. */
export interface AdminMatch {
  key: string;
  label: string;
  teams: { teamNumber: number; name: string | null; alliance: 'red' | 'blue' }[];
}

/**
 * Рабочая страница человека, который ведёт турнир.
 *
 * Два поля: ссылка на трансляцию и карточки. Больше здесь ничего нет и быть
 * не должно -- всё остальное на сайте приходит от провайдеров, и править его
 * руками значит расходиться с официальным протоколом.
 *
 * Сохраняется весь турнир целиком, одной кнопкой: правок за раз немного, а
 * отдельная кнопка у каждой строки превратила бы страницу в минное поле.
 */
export function AdminPanel({
  code,
  season,
  matches,
  initialStream,
  initialSlots,
  initialCards,
  t,
}: {
  code: string;
  season: number;
  matches: AdminMatch[];
  initialStream: string;
  /** Сколько мест на следующий этап у этого турнира; пусто -- как обычно. */
  initialSlots: string;
  initialCards: Record<string, MatchCard[]>;
  t: Dict;
}) {
  const router = useRouter();
  const [stream, setStream] = useState(initialStream);
  const [slots, setSlots] = useState(initialSlots);
  const [cards, setCards] = useState<Record<string, MatchCard[]>>(initialCards);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  /** Карточка одной команды в одном матче: «нет» убирает запись. */
  function setCard(matchKey: string, team: number, card: CardKind | null) {
    setState('idle');
    setCards((current) => {
      const rest = (current[matchKey] ?? []).filter((entry) => entry.team !== team);
      const next = card ? [...rest, { team, card }] : rest;
      const out = { ...current };
      if (next.length > 0) out[matchKey] = next;
      else delete out[matchKey];
      return out;
    });
  }

  function cardOf(matchKey: string, team: number): CardKind | null {
    return (cards[matchKey] ?? []).find((entry) => entry.team === team)?.card ?? null;
  }

  async function save() {
    setState('saving');
    const response = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save', code, stream, slots: slots === '' ? null : Number(slots), cards }),
    }).catch(() => null);

    if (response?.ok) {
      setState('saved');
      router.refresh();
    } else {
      setState('failed');
    }
  }

  async function logout() {
    await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    }).catch(() => null);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <Panel
        title={`${t.admin.title} · ${code}`}
        action={
          <button
            type="button"
            onClick={logout}
            className="text-[12px] font-bold uppercase tracking-[0.1em] text-dim transition hover:text-crimsonText"
          >
            {t.admin.logout}
          </button>
        }
        bodyClassName="space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <LocaleLink
            href={`/${season}/events/${code}`}
            className="rounded-lg border border-hairline px-3 py-1.5 text-[12.5px] font-bold uppercase tracking-[0.08em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
          >
            {t.admin.openEvent} {'→'}
          </LocaleLink>
        </div>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-dim">
            {t.admin.streamLabel}
          </span>
          <input
            type="url"
            value={stream}
            onChange={(event) => {
              setStream(event.target.value);
              setState('idle');
            }}
            placeholder="https://youtube.com/live/..."
            inputMode="url"
            className="w-full rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[14px] text-ink outline-none transition focus:border-crimson/60"
          />
          <span className="mt-1 block text-[12px] leading-snug text-dim">{t.admin.streamHint}</span>
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-dim">
            {t.admin.slotsLabel}
          </span>
          <input
            type="number"
            min={0}
            max={64}
            value={slots}
            onChange={(event) => {
              setSlots(event.target.value);
              setState('idle');
            }}
            placeholder="4"
            inputMode="numeric"
            className="w-32 rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[14px] text-ink outline-none transition focus:border-crimson/60"
          />
          <span className="mt-1 block text-[12px] leading-snug text-dim">{t.admin.slotsHint}</span>
        </label>
      </Panel>

      <Panel title={`${t.admin.cardsTitle} (${Object.keys(cards).length})`} bodyClassName="space-y-3">
        <p className="text-[13px] leading-relaxed text-muted">{t.admin.cardsHint}</p>

        {matches.length === 0 ? (
          <p className="text-[13.5px] text-dim">{t.admin.noMatches}</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {matches.map((match) => (
              <li key={match.key} className="py-2">
                <span className="nums block text-[13.5px] font-bold text-ink">{match.label}</span>

                <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {match.teams.map((team) => (
                    <div
                      key={team.teamNumber}
                      className={cx(
                        'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border p-1.5',
                        team.alliance === 'red'
                          ? 'border-allianceRed/30 bg-allianceRed/[0.07]'
                          : 'border-allianceBlue/30 bg-allianceBlue/[0.07]',
                      )}
                    >
                      <span
                        className={cx(
                          'nums shrink-0 text-[13px] font-bold',
                          team.alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
                        )}
                      >
                        {team.teamNumber}
                      </span>
                      {team.name && (
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">{team.name}</span>
                      )}

                      <span className="ml-auto flex shrink-0 gap-1">
                        <Choice
                          active={cardOf(match.key, team.teamNumber) === null}
                          onPick={() => setCard(match.key, team.teamNumber, null)}
                          tone="none"
                        >
                          {t.admin.none}
                        </Choice>
                        <Choice
                          active={cardOf(match.key, team.teamNumber) === 'yellow'}
                          onPick={() => setCard(match.key, team.teamNumber, 'yellow')}
                          tone="yellow"
                        >
                          {t.admin.yellow}
                        </Choice>
                        <Choice
                          active={cardOf(match.key, team.teamNumber) === 'red'}
                          onPick={() => setCard(match.key, team.teamNumber, 'red')}
                          tone="red"
                        >
                          {t.admin.red}
                        </Choice>
                      </span>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Кнопка держится у нижнего края: список матчей длинный, и возвращаться
          за сохранением наверх пришлось бы после каждой правки. */}
      <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-xl border border-hairline bg-panel/95 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={save}
          disabled={state === 'saving'}
          className="rounded-lg border border-crimson/50 bg-crimson/15 px-4 py-2 text-[13px] font-bold uppercase tracking-[0.08em] text-crimsonText transition hover:bg-crimson/25 disabled:opacity-40"
        >
          {state === 'saving' ? t.admin.saving : t.admin.save}
        </button>

        {state === 'saved' && <span className="text-[13px] font-semibold text-emerald">{t.admin.saved}</span>}
        {state === 'failed' && <span className="text-[13px] font-semibold text-magma">{t.admin.saveFailed}</span>}
      </div>
    </div>
  );
}

function Choice({
  active,
  onPick,
  tone,
  children,
}: {
  active: boolean;
  onPick: () => void;
  tone: 'none' | 'yellow' | 'red';
  children: React.ReactNode;
}) {
  const live =
    tone === 'yellow'
      ? 'border-gold/60 bg-gold/20 text-gold'
      : tone === 'red'
        ? 'border-crimson/60 bg-crimson/20 text-crimsonText'
        : 'border-hairline bg-panel2 text-ink';

  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={cx(
        'rounded border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] transition',
        active ? live : 'border-transparent text-dim hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
