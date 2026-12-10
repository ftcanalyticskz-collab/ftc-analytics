'use client';

import { useSearchParams } from 'next/navigation';
import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import { fill } from '@/lib/i18n';
import type { Bracket, BracketMatch, BracketSlot, BracketRound } from '@/lib/bracket';
import { TeamAvatar } from './TeamAvatar';
import { Panel, cx } from './ui';

/**
 * Сетка плей-офф.
 *
 * Список матчей плей-офф уже есть во вкладке рядом, и ещё один такой же
 * список был бы бесполезен. Здесь отвечают на другой вопрос: кто с кем и
 * откуда пришёл. Поэтому матчи разложены по трём колонкам -- верхняя сетка,
 * нижняя, финал, -- а у каждого альянса подписано, из какого матча он сюда
 * попал и чем тот кончился.
 *
 * Колонка не показывается, если в ней нет матчей: на незаконченном турнире
 * нижней сетки может ещё не быть.
 */
/**
 * Круг матча: на сколько шагов он отстоит от начала сетки.
 *
 * Считается по подающим матчам, а не по номеру: 0 -- в матч никто не подаёт,
 * иначе на единицу больше самого позднего из тех, кто подаёт. Так колонка
 * всегда стоит правее всего, что в неё ведёт, даже если турнир не доигран.
 */
function depths(matches: BracketMatch[]): Map<string, number> {
  const bySeries = new Map<number, BracketMatch>();
  for (const match of matches) bySeries.set(match.series, match);

  const known = new Map<string, number>();

  /** `seen` ловит ссылку по кругу: данные провайдера -- не наша гарантия. */
  function depthOf(match: BracketMatch, seen: Set<string>): number {
    const cached = known.get(match.key);
    if (cached !== undefined) return cached;
    if (seen.has(match.key)) return 0;
    seen.add(match.key);

    const feeders = [match.red.from, match.blue.from]
      .map((from) => (from ? bySeries.get(from.series) : null))
      .filter((feeder): feeder is BracketMatch => Boolean(feeder) && feeder!.key !== match.key);

    const depth =
      feeders.length === 0 ? 0 : Math.max(...feeders.map((feeder) => depthOf(feeder, seen))) + 1;

    known.set(match.key, depth);
    return depth;
  }

  for (const match of matches) depthOf(match, new Set());
  return known;
}

export function EventBracket({
  bracket,
  names,
  season,
  code,
  t,
}: {
  bracket: Bracket;
  names: Map<number, string | null>;
  season: number;
  code: string;
  t: Dict;
}) {
  const title: Record<BracketRound, string> = {
    winners: t.bracket.winners,
    losers: t.bracket.losers,
    final: t.bracket.final,
  };

  const params = useSearchParams();
  const digits = params.get('find') ?? '';
  const highlight = params.get('mode') === 'highlight' ? digits : '';

  const depth = depths(bracket.matches);
  const rounds = [...new Set(bracket.matches.map((match) => depth.get(match.key) ?? 0))].sort(
    (a, b) => a - b,
  );

  /** Внутри круга -- в порядке матчей, чтобы верхняя сетка шла над нижней. */
  const columns = rounds.map((round) => ({
    round,
    matches: bracket.matches
      .filter((match) => (depth.get(match.key) ?? 0) === round)
      .sort((a, b) => a.series - b.series),
  }));

  return (
    <Panel title={t.bracket.title} bodyClassName="space-y-3">
      <p className="text-[13px] leading-relaxed text-dim">
        {fill(t.bracket.alliances, { count: bracket.allianceCount })} {'\u00b7'} {t.bracket.note}
      </p>

      {/* Дерево шире экрана на телефоне -- и должно быть: ужать его в ширину
          телефона значит либо обрезать названия команд, либо сложить круги
          друг под друга, то есть снова получить списки. */}
      <div className="thin-scroll -mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex min-w-max items-stretch gap-0">
          {columns.map((column, index) => (
            <div key={column.round} className="flex items-stretch">
              <div className="flex w-[17rem] flex-col justify-around gap-3 sm:w-[19rem]">
                <h3 className="label">
                  {fill(t.bracket.round, { round: column.round + 1 })}
                </h3>

                {column.matches.map((match) => (
                  <BracketCard
                    key={match.key}
                    match={match}
                    round={title[match.round]}
                    names={names}
                    season={season}
                    code={code}
                    highlight={highlight}
                    t={t}
                  />
                ))}
              </div>

              {/* Переход к следующему кругу. Линия говорит только направление:
                  кто именно с кем сошёлся, написано на самих альянсах
                  («из матча 3»), и дорисовывать это ломаными значило бы
                  обещать геометрию, которой в двойном выбывании нет. */}
              {index < columns.length - 1 && (
                <div className="flex w-7 shrink-0 items-center sm:w-9" aria-hidden>
                  <span className="h-px w-full bg-hairline" />
                  <span className="-ml-1 h-1.5 w-1.5 shrink-0 rotate-45 border-r border-t border-hairline" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function BracketCard({
  match,
  round,
  names,
  season,
  code,
  highlight,
  t,
}: {
  match: BracketMatch;
  /** Верхняя сетка, нижняя или финал -- раньше это был заголовок колонки. */
  round: string;
  names: Map<number, string | null>;
  season: number;
  code: string;
  highlight: string;
  t: Dict;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-panel2/50">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
        <LocaleLink
          href={`/${season}/events/${code}/matches/${encodeURIComponent(match.key)}`}
          prefetch={false}
          className="text-[13px] font-semibold text-dim transition hover:text-crimsonText"
        >
          {match.label}
        </LocaleLink>
        <span className="truncate text-[11.5px] font-bold uppercase tracking-[0.1em] text-dim">
          {round}
        </span>
      </div>

      <Side slot={match.red} alliance="red" names={names} season={season} highlight={highlight} t={t} />
      <Side slot={match.blue} alliance="blue" names={names} season={season} highlight={highlight} t={t} />
    </div>
  );
}

function Side({
  slot,
  alliance,
  names,
  season,
  highlight,
  t,
}: {
  slot: BracketSlot;
  alliance: 'red' | 'blue';
  names: Map<number, string | null>;
  season: number;
  highlight: string;
  t: Dict;
}) {
  const from = slot.from
    ? fill(slot.from.won ? t.bracket.fromWon : t.bracket.fromLost, { series: slot.from.series })
    : null;
  const found = highlight.length > 0 && slot.teams.some((team) => String(team).includes(highlight));

  return (
    <div
      className={cx(
        'flex items-center gap-2 border-t border-hairline px-2.5 py-2',
        // Победителя видно по заливке, а не по мелкой галочке: сетку читают
        // сверху вниз, и путь альянса должен прослеживаться с одного взгляда.
        slot.won && (alliance === 'red' ? 'bg-allianceRed/15' : 'bg-allianceBlue/15'),
        found && 'bg-emerald/15',
      )}
    >
      <span
        className={cx(
          'nums grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[13px] font-extrabold',
          alliance === 'red' ? 'bg-allianceRed/25 text-allianceRed' : 'bg-allianceBlue/25 text-allianceBlue',
        )}
        title={slot.alliance === null ? undefined : `${t.bracket.seed} ${slot.alliance}`}
      >
        {slot.alliance ?? '?'}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {slot.teams.map((team) => (
            <LocaleLink
              key={team}
              href={`/${season}/teams/${team}`}
              className="flex min-w-0 items-center gap-1 transition hover:text-crimsonText"
            >
              <TeamAvatar teamNumber={team} season={season} size={20} />
              <span className="nums text-[13.5px] font-bold text-ink">{team}</span>
              <span className="min-w-0 max-w-[7rem] truncate text-[12.5px] text-dim">
                {names.get(team) ?? ''}
              </span>
            </LocaleLink>
          ))}
        </span>
        {from && <span className="mt-0.5 block text-[12.5px] text-dim">{from}</span>}
      </span>

      <span className={cx('nums shrink-0 text-[15px] font-bold', slot.won ? 'text-ink' : 'text-dim')}>
        {slot.score ?? '--'}
      </span>
    </div>
  );
}
