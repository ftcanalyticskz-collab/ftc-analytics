'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import type { SearchResults, TeamHit } from '@/lib/search';
import { TeamAvatar } from './TeamAvatar';
import { cx } from './ui';

/**
 * Набор команд для сравнения.
 *
 * Выбор пишется в адрес, а не в состояние: сравнение пересылают ссылкой, и
 * она должна открываться тем же набором. Отсюда же работает кнопка «назад» --
 * каждое добавление это обычный переход.
 */
export function ComparePicker({
  season,
  chosen,
  max,
  labels,
  eventTeams,
}: {
  season: number;
  chosen: { number: number; name: string }[];
  max: number;
  labels: { add: string; remove: string; placeholder: string; full: string };
  /**
   * Состав турнира, когда набор стоит на его странице.
   *
   * Задан -- подсказки ограничены им, и участники показаны под полем. Не
   * задан (отдельная страница сравнения) -- ищем по всем командам.
   */
  eventTeams?: { number: number; name: string | null }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState('');
  const [hits, setHits] = useState<TeamHit[]>([]);
  const full = chosen.length >= max;

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) {
      setHits([]);
      return;
    }

    /** Ответ принимается только на текущую строку -- см. TeamFinder. */
    const abort = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&season=${season}`,
          { signal: abort.signal },
        );
        if (!response.ok) return;
        const data = (await response.json()) as SearchResults;
        const found = eventTeams
          ? data.teams.filter((team) => eventTeams.some((entry) => entry.number === team.number))
          : data.teams;
        setHits(found.slice(0, 6));
      } catch {
        // Оставляем прежние строки: пустой список выглядел бы как «не найдено».
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [value, season, eventTeams]);

  function push(numbers: number[]) {
    const query = new URLSearchParams(params.toString());
    if (numbers.length > 0) query.set('teams', numbers.join(','));
    else query.delete('teams');

    /**
     * `replace` в переходе, а не `push`.
     *
     * Каждое добавление команды -- это новый запрос к серверу за её профилем.
     * Через `push` страница замирала на время ответа, поле теряло фокус, а в
     * истории копился шаг на каждую команду: «назад» после четырёх команд
     * нажималось четыре раза. Переход оставляет прежнюю разметку на экране,
     * пока готовится новая.
     */
    startTransition(() => router.replace(`${pathname}?${query.toString()}`, { scroll: false }));
  }

  function add(number: number) {
    if (full || chosen.some((team) => team.number === number)) return;
    setValue('');
    setHits([]);
    push([...chosen.map((team) => team.number), number]);
  }

  function remove(number: number) {
    push(chosen.filter((team) => team.number !== number).map((team) => team.number));
  }

  return (
    /* Пока готовится новый набор, прежний виден и приглушён -- вместо пустоты
       и потерянного фокуса. */
    <div className={cx('space-y-2 transition-opacity', pending && 'opacity-70')}>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((team) => (
            <li key={team.number}>
              <button
                type="button"
                onClick={() => remove(team.number)}
                title={labels.remove}
                className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 py-1 pl-1.5 pr-2 text-[13px] transition hover:border-crimson/50"
              >
                <TeamAvatar teamNumber={team.number} season={season} size={20} />
                <span className="nums font-bold text-crimson">{team.number}</span>
                <span className="max-w-[8rem] truncate text-muted">{team.name}</span>
                <span aria-hidden className="text-dim">
                  {'×'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        <SearchWrap>
          <SearchIcon />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={full}
            placeholder={full ? labels.full : labels.placeholder}
            className={cx(searchFieldClass('sm'), 'disabled:opacity-50')}
          />
        </SearchWrap>

        {hits.length > 0 && (
          <ul className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-xl border border-hairline bg-carbon shadow-2xl">
            {hits.map((hit) => (
              <li key={hit.number}>
                <button
                  type="button"
                  onClick={() => add(hit.number)}
                  className="flex w-full items-center gap-2 border-b border-hairline px-2.5 py-2 text-left transition last:border-0 hover:bg-panel2"
                >
                  <TeamAvatar teamNumber={hit.number} season={season} size={20} />
                  <span className="nums text-[13.5px] font-bold text-crimson">{hit.number}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{hit.name}</span>
                  <span className="text-[12.5px] uppercase tracking-[0.08em] text-dim">{labels.add}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Участники турнира -- под полем. На странице турнира выбор почти
          всегда из них, и набирать номер, чтобы найти команду, которая уже
          здесь, незачем. Список прокручивается: тридцать пять команд в
          развёрнутом виде заняли бы пол-экрана. */}
      {eventTeams && eventTeams.length > 0 && !full && (
        <div className="thin-scroll max-h-[17rem] overflow-y-auto overscroll-contain rounded-lg border border-hairline bg-panel2/40 p-1.5 sm:max-h-[21rem]">
          <ul className="flex flex-wrap gap-1.5">
            {eventTeams
              .filter((team) => !chosen.some((entry) => entry.number === team.number))
              .map((team) => (
                <li key={team.number}>
                  <button
                    type="button"
                    onClick={() => add(team.number)}
                    className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel py-1 pl-1.5 pr-2 text-[13px] transition hover:border-crimson/50 hover:text-crimson"
                  >
                    <TeamAvatar teamNumber={team.number} season={season} size={20} />
                    <span className="nums font-bold text-crimson">{team.number}</span>
                    <span className="max-w-[7rem] truncate text-muted">{team.name}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
