import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { AllianceSelectionRow, AwardRow, MatchRecord } from '@/lib/types';
import { advancePoints, type AdvancePointsRow } from '@/lib/advancePoints';
import { TeamAvatar } from './TeamAvatar';
import { Empty, Panel, cx, teamTag } from './ui';

/**
 * Кто выходит дальше.
 *
 * Раздел 4 мануала: команды турнира выстраиваются по очкам продвижения, и
 * верхние занимают места, выделенные турниру. Поэтому здесь одна таблица, и
 * она же ответ -- подсвеченные строки и есть те, кто проходит.
 *
 * Раньше вкладка показывала очередь «Inspire 1, капитан альянса-победителя,
 * Inspire 2...». Эта очередь из старых редакций мануала, и в BIOBUZZ она не
 * действует: на KZBUQ она выводила четвёртым SWB, тогда как по очкам выходит
 * OZGE. Показывать её рядом с таблицей значило бы предлагать выбрать, какому
 * из двух ответов верить, поэтому она убрана целиком.
 *
 * Полосы под числами -- доля от наибольшего в колонке: по ним видно, на чём
 * команда набрала, не читая самих чисел.
 */
export function EventAdvancement({
  awards,
  rankedTeams,
  alliances,
  matches,
  names,
  slots,
  alreadyAdvanced,
  destination,
  season,
  unavailable,
  t,
}: {
  awards: AwardRow[];
  /** Команды турнира с местом в квалификации и средним счётом. */
  rankedTeams: { teamNumber: number; rank: number | null; avgScore?: number | null }[];
  alliances: AllianceSelectionRow[];
  matches: MatchRecord[];
  names: Map<number, string | null>;
  slots: number;
  /**
   * Кто в этом сезоне уже взял место на прошлых турнирах. Квота даётся
   * команде, а не турниру, поэтому такие строки место здесь не занимают.
   */
  alreadyAdvanced?: Set<number>;
  /** Куда ведёт продвижение с этого турнира -- null, если он сам никуда не ведёт. */
  destination?: string | null;
  season: number;
  /** Квота на Хьюстон неизвестна (чемпионат без опубликованного отчёта FIRST) -- таблица скрыта. */
  unavailable?: boolean;
  t: Dict;
}) {
  if (unavailable) {
    return (
      <Panel title={t.advance.title}>
        <Empty>{t.advance.unavailable}</Empty>
      </Panel>
    );
  }

  const points = advancePoints({ awards, alliances, matches, ranking: rankedTeams });

  if (points.length === 0) {
    return (
      <Panel title={t.advance.title}>
        <Empty>{t.advance.empty}</Empty>
      </Panel>
    );
  }

  /** Наибольшее в каждой колонке -- длина полосы считается от него. */
  const max = {
    qual: Math.max(1, ...points.map((row) => row.qual)),
    alliance: Math.max(1, ...points.map((row) => row.alliance ?? 0)),
    playoff: Math.max(1, ...points.map((row) => row.playoff)),
    award: Math.max(1, ...points.map((row) => row.award)),
    total: Math.max(1, ...points.map((row) => row.total)),
  };

  /**
   * Места раздаются сверху вниз, но команда, прошедшая раньше, слот не
   * занимает -- он достаётся следующей за ней.
   */
  const taking = new Set<number>();
  for (const row of points) {
    if (taking.size >= slots) break;
    if (alreadyAdvanced?.has(row.teamNumber)) continue;
    taking.add(row.teamNumber);
  }

  const advancing = taking.size;

  return (
    <Panel title={t.advance.title} bodyClassName="p-0">
      <div className="border-b border-hairline px-3 py-2">
        <p className="text-[13px] text-muted">
          {t.advance.teamsInQual.replace('{count}', String(points.length))}
          {' · '}
          <span className="text-emerald">
            {t.advance.highlighted.replace('{count}', String(advancing))}
          </span>
          {destination && (
            <>
              {' · '}
              <span className="text-dim">{t.advance.advancesTo.replace('{dest}', destination)}</span>
            </>
          )}
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-dim">{t.advance.note}</p>
      </div>

      <div className="scroll-thin overflow-auto">
        <table className="w-full text-left text-[12.5px] sm:text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="px-1.5 py-2 font-semibold sm:px-3">#</th>
              {/* На телефоне у колонки команды только аватар и три буквы --
                  заголовок над ними шире содержимого и сдвигает всю таблицу,
                  поэтому там он пустой. */}
              <th className="px-1 py-2 font-semibold sm:px-3">
                <span className="hidden sm:inline">{t.scoutTab.team}</span>
              </th>
              {/* Место в квалификации -- только на широком экране: на телефоне
                  колонок и так шесть, а очки за него стоят рядом. */}
              <th className="hidden px-2 py-2 text-center font-semibold sm:table-cell">
                {t.scoutTab.rpRank}
              </th>
              <Head full={t.advance.colQual} short={t.advance.shortQual} />
              <Head full={t.advance.colAlliance} short={t.advance.shortAlliance} />
              <Head full={t.advance.colPlayoff} short={t.advance.shortPlayoff} />
              <Head full={t.advance.colAward} short={t.advance.shortAward} />
              <Head full={t.advance.colTotal} short={t.advance.shortTotal} last />
            </tr>
          </thead>

          <tbody className="divide-y divide-hairline">
            {points.map((row, index) => (
              <Row
                key={row.teamNumber}
                row={row}
                place={index + 1}
                advancing={taking.has(row.teamNumber)}
                already={alreadyAdvanced?.has(row.teamNumber) ?? false}
                name={names.get(row.teamNumber) ?? null}
                max={max}
                season={season}
                t={t}
              />
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-hairline px-3 py-2 text-[12.5px] leading-relaxed text-dim">
        {t.advance.scale}
      </p>
    </Panel>
  );
}

/** Заголовок колонки: полный на широком экране, короткий на телефоне. */
function Head({ full, short, last }: { full: string; short: string; last?: boolean }) {
  return (
    <th className={cx('px-1 py-2 text-center font-semibold', last && 'sm:px-3')}>
      <span className="sm:hidden">{short}</span>
      <span className="hidden sm:inline">{full}</span>
    </th>
  );
}

function Row({
  row,
  place,
  advancing,
  already,
  name,
  max,
  season,
  t,
}: {
  row: AdvancePointsRow;
  place: number;
  advancing: boolean;
  /** Команда уже прошла раньше: строка приглушена и помечена. */
  already: boolean;
  t: Dict;
  name: string | null;
  max: { qual: number; alliance: number; playoff: number; award: number; total: number };
  season: number;
}) {
  return (
    <tr
      className={cx(
        'transition-colors',
        advancing ? 'bg-emerald/[0.09]' : already ? 'opacity-55' : 'hover:bg-panel2/50',
      )}
    >
      <td className={cx('nums px-1.5 py-1.5 font-bold sm:px-3', advancing ? 'text-emerald' : 'text-dim')}>
        {place}
      </td>

      <td className="px-1 py-1.5 sm:px-3">
        <LocaleLink
          href={`/${season}/teams/${row.teamNumber}`}
          className="flex flex-col items-center gap-0.5 transition hover:opacity-80 sm:flex-row sm:items-center sm:gap-1.5"
          title={name ?? String(row.teamNumber)}
        >
          <TeamAvatar teamNumber={row.teamNumber} season={season} size={24} />
          {/* Телефон: трёхбуквенный код под аватаром -- полное название
              съедало бы половину строки, а номер в пять цифр опознаётся
              хуже букв. На широком экране -- номер и название. */}
          <span className="text-[10px] font-extrabold tracking-wide text-dim sm:hidden">
            {teamTag(name, row.teamNumber)}
          </span>
          <span className="nums hidden font-bold text-ink sm:inline">{row.teamNumber}</span>
          <span className="hidden max-w-[11rem] truncate text-muted sm:inline">{name ?? ''}</span>
        </LocaleLink>
        {already && (
          <span className="mt-0.5 block text-center text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim sm:text-left">
            {t.advance.alreadyAdvanced}
          </span>
        )}
      </td>

      <td className="nums hidden px-2 py-1.5 text-center text-dim sm:table-cell">
        {row.qualRank !== null ? `#${row.qualRank}` : '--'}
      </td>

      <td className="px-1 py-1.5">
        <Bar value={row.qual} max={max.qual} />
      </td>
      <td className="px-1 py-1.5">
        <Bar value={row.alliance} max={max.alliance} />
      </td>
      <td className="px-1 py-1.5">
        <Bar value={row.playoff} max={max.playoff} />
      </td>
      <td className="px-1 py-1.5">
        <Bar value={row.award} max={max.award} />
      </td>
      <td className="px-1 py-1.5 sm:px-3">
        <Bar value={row.total} max={max.total} strong />
      </td>
    </tr>
  );
}

/**
 * Число с полосой под ним.
 *
 * Полоса длиной в долю от наибольшего в колонке: по ней видно, откуда взялась
 * сумма, не читая самих чисел -- у кого турнир сложился на наградах, у кого
 * на плей-офф. Само число всегда поверх и читается независимо от полосы.
 */
function Bar({ value, max, strong }: { value: number | null; max: number; strong?: boolean }) {
  if (value === null) {
    return (
      <span className="flex h-7 items-center justify-center rounded-md bg-panel2/50 text-dim">
        {'—'}
      </span>
    );
  }

  const share = max > 0 ? Math.min(1, Math.max(0, value) / max) : 0;

  return (
    <span className="relative flex h-7 items-center justify-center overflow-hidden rounded-md bg-panel2/70">
      <span
        aria-hidden
        className={cx('absolute inset-y-0 left-0', strong ? 'bg-crimson/40' : 'bg-crimson/25')}
        style={{ width: `${(share * 100).toFixed(1)}%` }}
      />
      <span className={cx('nums relative', strong ? 'font-extrabold text-ink' : 'font-semibold text-muted')}>
        {value}
      </span>
    </span>
  );
}
