'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { SearchResults, TeamHit } from '@/lib/search';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { Empty, Panel } from './ui';

/**
 * Team directory. There is no "list every team" endpoint -- the providers index
 * ~4,000 teams per season and expose only substring search -- so this is a
 * search surface rather than a paginated list, which is also how anyone
 * actually looks for a team.
 */
export function TeamFinder({ t, season, initialQuery }: { t: Dict; season: number; initialQuery: string }) {
  const [value, setValue] = useState(initialQuery);
  const [teams, setTeams] = useState<TeamHit[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) {
      setTeams([]);
      return;
    }

    setBusy(true);

    /**
     * Ответ принимается только на ту строку, которая в поле сейчас.
     *
     * Без этого ответ на «cel» мог прийти после ответа на «celestial» и
     * затереть его: в поле одно, в списке другое.
     */
    const abort = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&season=${season}`,
          { signal: abort.signal },
        );
        if (!response.ok) return;
        const data = (await response.json()) as SearchResults;
        setTeams(data.teams);
      } catch {
        // Отменённый запрос -- не ошибка; прежние строки остаются на месте.
      } finally {
        if (!abort.signal.aborted) setBusy(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [value, season]);

  return (
    <div className="space-y-4">
      <SearchWrap className="flex-1">
        <SearchIcon size="md" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          type="search"
          autoFocus
          placeholder={t.teams.searchPlaceholder}
          className={searchFieldClass('md')}
        />
      </SearchWrap>

      {/* No results panel until something is typed: an empty box sitting above
          the rankings was the clutter this page is meant to avoid. */}
      {value.trim().length >= 2 && (
        <Panel title={`${t.nav.teams}${teams.length ? ` (${teams.length})` : ''}`} bodyClassName="p-0">
          {teams.length === 0 ? (
            <Empty>{busy ? t.nav.searching : t.nav.noResults}</Empty>
          ) : (
            <ul className="divide-y divide-hairline">
              {teams.map((team) => (
                <li key={team.number}>
                  <LocaleLink
                    href={`/${season}/teams/${team.number}`}
                    className="row-link flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2.5"
                  >
                    <TeamAvatar teamNumber={team.number} season={season} />
                    <span className="nums w-14 shrink-0 text-[15px] font-bold text-crimson">{team.number}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-2 text-[14px] font-semibold text-ink">
                      {countryCode(team.country) && <Flag code={countryCode(team.country)!} title={team.country ?? ''} />}
                      <span className="truncate">{team.name}</span>
                    </span>
                    <span className="mr-4 truncate text-[13px] text-dim">
                      {[team.city, team.state, team.country].filter(Boolean).join(', ')}
                    </span>
                  </LocaleLink>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
