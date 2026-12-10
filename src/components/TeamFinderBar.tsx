'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { Dict } from '@/lib/i18n';
import { cx } from './ui';

/**
 * Find-your-team control, shared by every event tab with a team list
 * (rankings, qual/playoff matches, bracket, awards, scouting).
 *
 * Lives beside Saved/Analysis in the header, not buried under the tab bar
 * inside each panel -- it is a venue tool, reached for before any table is
 * even in view. State rides in the URL (`?find=`, `?mode=`) rather than
 * component state, so this bar and the tables that read it -- siblings far
 * apart in the tree -- agree without threading props between them, and the
 * find stays put when switching tabs.
 */
export function TeamFinderBar({ t }: { t: Dict }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const query = params.get('find') ?? '';
  const mode = params.get('mode') === 'filter' ? 'filter' : params.get('mode') === 'highlight' ? 'highlight' : null;
  const active = query.length > 0 || mode !== null;

  function set(next: { find?: string; mode?: 'highlight' | 'filter' | null }) {
    const search = new URLSearchParams(params.toString());
    const find = next.find ?? query;
    if (find) search.set('find', find);
    else search.delete('find');

    const nextMode = 'mode' in next ? next.mode : mode;
    if (nextMode) search.set('mode', nextMode);
    else search.delete('mode');

    router.replace(`${pathname}?${search.toString()}`, { scroll: false });
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <input
        value={query}
        onChange={(event) => set({ find: event.target.value.replace(/\D/g, '') })}
        inputMode="numeric"
        placeholder={t.event.findTeam}
        className="w-28 min-w-0 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[13.5px] text-ink outline-none placeholder:text-dim focus:border-crimson/50"
      />
      {active && (
        <>
          <button
            type="button"
            onClick={() => set({ mode: 'highlight' })}
            className={cx(
              'rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition',
              mode === 'highlight'
                ? 'bg-emerald text-void'
                : 'border border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
            )}
          >
            {t.event.findTeamHighlight}
          </button>
          <button
            type="button"
            onClick={() => set({ mode: 'filter' })}
            className={cx(
              'rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition',
              mode === 'filter'
                ? 'bg-allianceBlue text-white'
                : 'border border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
            )}
          >
            {t.event.findTeamFilter}
          </button>
          <button
            type="button"
            onClick={() => set({ find: '', mode: null })}
            className="rounded-lg border border-hairline px-2.5 py-1.5 text-[13px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
          >
            {t.event.findTeamReset}
          </button>
        </>
      )}
    </div>
  );
}
