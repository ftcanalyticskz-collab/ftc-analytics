import { LocaleLink } from '@/components/LocaleLink';
import { advancePoints } from '@/lib/advancePoints';
import { allianceRole, awardMeta } from '@/lib/awards';
import { seasonInfo } from '@/lib/seasons';
import type { Dict } from '@/lib/i18n';
import type { EventTeamRow, EventStatistics } from '@/lib/event';
import type { AllianceSelectionRow, AwardRow, EventSummary, MatchRecord } from '@/lib/types';
import { TeamAvatar } from './TeamAvatar';
import { Mark } from './shell/Mark';
import { cx, fmt, recordText } from './ui';

/**
 * Итоги турнира на самой странице турнира.
 *
 * Раньше кнопка «Анализ» сразу отдавала файл: чтобы прочитать итоги, нужно
 * было скачать картинку и открыть её в просмотрщике -- то есть уйти со
 * страницы ради того, что на ней же и считается. Теперь разбор открывается
 * сверху, над вкладками, а картинка осталась ссылкой внутри него, для тех,
 * кому нужно переслать.
 *
 * Содержимое то же, что в картинке, и собирается из того же: наград,
 * таблицы и статистики турнира. Расходиться им нельзя -- иначе присланный
 * в чат файл не совпадёт с тем, на что человек смотрел.
 *
 * Карточка светлая и в фирменном красном, нарочно отдельно от тёмной темы
 * сайта: по просьбе её сделали похожей на ту же нишу отчётов «по турниру»,
 * которую люди уже привыкли видеть светлой. Хекс-значения ниже, не токены
 * темы, -- ровно потому, что от переключателя сайта им меняться не должно.
 */
const L = {
  page: '#f4f5f7',
  card: '#ffffff',
  edge: '#e3e5e9',
  ink: '#15171c',
  muted: '#5b6372',
  faint: '#8b93a1',
  red: '#dc2626',
  redDeep: '#b91c1c',
  redTint: '#fde8e8',
  gold: '#b45309',
  goldTint: '#fef3c7',
} as const;

export function EventRecapPanel({
  event,
  teams,
  awards,
  statistics,
  matches,
  alliances,
  season,
  t,
}: {
  event: EventSummary;
  teams: EventTeamRow[];
  awards: AwardRow[];
  statistics: EventStatistics;
  /** Сыгранные матчи: из них считаются доли фаз и крайние матчи. */
  matches: MatchRecord[];
  /** Состав альянсов -- без него не посчитать очки за выбор и плей-офф. */
  alliances: AllianceSelectionRow[];
  season: number;
  t: Dict;
}) {
  const names = new Map(teams.map((row) => [row.teamNumber, row.name ?? null]));

  const winners = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('W'));
  const finalists = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('F'));

  /** Судейские награды, которые называют вслух на церемонии. */
  const judged = awards
    .filter((award) => {
      const label = awardMeta(award.name).label.toLowerCase();
      return label.startsWith('inspire') || label.startsWith('think') || label.startsWith('design');
    })
    .slice(0, 4);

  /**
   * Кто выходит дальше, с разбивкой по тому же счёту, что и вкладка
   * «Дальше»: квалификация, выбор в альянс, плей-офф, награды -- не только
   * итог. Одна цифра отвечает «кто», четыре рядом отвечают «за что».
   */
  const queue = advancePoints({
    awards,
    alliances,
    matches,
    ranking: teams.map((row) => ({
      teamNumber: row.teamNumber,
      rank: row.rank,
      avgScore: row.avgScore,
    })),
  }).slice(0, 8);

  const topOpr = teams
    .filter((row) => row.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))
    .slice(0, 10);

  const maxTotal = Math.max(1, ...queue.map((row) => row.total));
  const maxOpr = Math.max(1, ...topOpr.map((row) => row.opr ?? 0));

  const game = seasonInfo(season);
  const where = [event.city, event.state, event.country].filter(Boolean).join(', ');
  const dates =
    event.endDate && event.endDate !== event.startDate
      ? `${event.startDate} – ${event.endDate}`
      : event.startDate ?? '';

  return (
    <section
      className="mb-4 overflow-hidden rounded-2xl"
      style={{ background: L.page, border: `1px solid ${L.edge}` }}
    >
      {/* Красная шапка: то же место, что у отчёта о продвижении -- имя
          турнира и сезон сразу на фирменном цвете, а не растворены в тексте. */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 sm:px-4" style={{ background: L.red }}>
        <div className="min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/75">
            {t.eventAwards.tournamentResults}
          </span>
          <h2 className="truncate text-[20px] font-extrabold leading-tight text-white sm:text-[25px]">
            {event.name}
          </h2>
          <p className="text-[12px] text-white/85">{[dates, where].filter(Boolean).join(' · ')}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-lg bg-white/15 px-2 py-1 text-white">
            <Mark size={16} />
            <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]">FTC Analytics</span>
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element -- знак сезона
              из public, нужен в своём размере. */}
          <img
            src={game.logo}
            alt={game.game}
            title={`${game.game} ${game.years}`}
            className="h-[30px] w-auto rounded-md bg-white/90 p-0.5"
          />
        </div>
      </header>

      {/* Строка чисел -- сколько команд, матчей и на чём набирали, одним
          взглядом, прежде чем читать таблицы ниже. */}
      <div className="grid grid-cols-3 gap-px sm:grid-cols-3" style={{ background: L.edge }}>
        <Stat value={String(statistics.teamCount)} label={t.tabs.teams} />
        <Stat value={String(statistics.matchesPlayed)} label={t.event.matches} />
        <Stat value={fmt(statistics.avgMatchScore, 0)} label={t.event.avgTotal} />
      </div>

      <div className="p-2 sm:p-2.5" style={{ color: L.ink }}>
        {/* Финал одной карточкой, победитель над финалистом -- так же, как
            в присланной картинке, а не два одинаковых блока рядом. */}
        {(winners.length > 0 || finalists.length > 0) && (
          <div className="flex flex-col rounded-xl p-2" style={{ background: L.card, border: `1px solid ${L.edge}` }}>
            <AllianceRow label={t.eventAwards.winningAlliance} rows={winners} names={names} season={season} tone="gold" />
            <AllianceRow
              label={t.eventAwards.finalistAlliance}
              rows={finalists}
              names={names}
              season={season}
              tone="plain"
              divider
            />
          </div>
        )}

        {judged.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2 rounded-xl p-2" style={{ background: L.card, border: `1px solid ${L.edge}` }}>
            {judged.map((award) => (
              <LocaleLink
                key={`${award.name}-${award.series}-${award.teamNumber}`}
                href={`/${season}/teams/${award.teamNumber}`}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] transition hover:opacity-80"
                style={{ background: L.goldTint }}
              >
                <span className="text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: L.gold }}>
                  {awardMeta(award.name).label} {award.series}
                </span>
                <TeamAvatar teamNumber={award.teamNumber} season={season} size={20} />
                <span className="font-bold" style={{ color: L.ink }}>
                  {award.teamNumber}
                </span>
                <span className="max-w-[9rem] truncate" style={{ color: L.muted }}>
                  {names.get(award.teamNumber) ?? ''}
                </span>
              </LocaleLink>
            ))}
          </div>
        )}

        {/* Продвижение по тому же счёту, что и вкладка «Дальше»: квал,
            альянс, плей-офф, награда -- каждое своим столбцом, а не одним
            итогом, который не объясняет сам себя. */}
        {/* Та же разборная строка, что на картинке: номер, команда, разбор
            очков строкой ниже, полоса и итог справа -- вместо таблицы со
            своим собственным, от неё разошедшимся счётом. */}
        {queue.length > 0 && (
          <div className="mt-2 overflow-hidden rounded-xl" style={{ background: L.card, border: `1px solid ${L.edge}` }}>
            <p className="px-2.5 pt-1.5 text-[11px] font-extrabold uppercase tracking-[0.1em]" style={{ color: L.muted }}>
              {t.advance.tab}
            </p>
            <ul>
              {queue.map((row, index) => (
                <li key={row.teamNumber} className="flex items-center gap-2 px-2.5 py-1" style={index > 0 ? { borderTop: `1px solid ${L.edge}` } : undefined}>
                  <span className="w-5 shrink-0 text-right text-[12.5px] font-bold" style={{ color: L.faint }}>
                    {index + 1}
                  </span>
                  <LocaleLink
                    href={`/${season}/teams/${row.teamNumber}`}
                    className="flex min-w-0 flex-1 items-center gap-1.5 transition hover:opacity-75"
                  >
                    <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[14px] font-bold" style={{ color: L.ink }}>
                        {row.teamNumber}{' '}
                        <span className="font-normal" style={{ color: L.muted }}>
                          {names.get(row.teamNumber) ?? ''}
                        </span>
                      </span>
                      <span className="truncate text-[10.5px]" style={{ color: L.faint }}>
                        {[
                          `${t.advance.colQual} ${row.qualRank === null ? row.qual : `#${row.qualRank}`}`,
                          row.alliance !== null ? `${t.advance.colAlliance} ${row.alliance}` : null,
                          `${t.advance.colPlayoff} ${row.playoff}`,
                          row.award > 0 ? `${t.advance.colAward} ${row.award}` : null,
                        ]
                          .filter(Boolean)
                          .join('  ·  ')}
                      </span>
                    </span>
                  </LocaleLink>
                  <RankBar value={String(row.total)} share={row.total / maxTotal} />
                </li>
              ))}
            </ul>
          </div>
        )}

        {topOpr.length > 0 && (
          <div className="mt-2 overflow-hidden rounded-xl" style={{ background: L.card, border: `1px solid ${L.edge}` }}>
            <p className="px-2.5 pt-1.5 text-[11px] font-extrabold uppercase tracking-[0.1em]" style={{ color: L.muted }}>
              {'TOP npOPR'}
            </p>
            <ul>
              {topOpr.map((row, index) => (
                <li key={row.teamNumber} className="flex items-center gap-2 px-2.5 py-1" style={index > 0 ? { borderTop: `1px solid ${L.edge}` } : undefined}>
                  <span className="w-5 shrink-0 text-right text-[12.5px] font-bold" style={{ color: L.faint }}>
                    {index + 1}
                  </span>
                  <LocaleLink
                    href={`/${season}/teams/${row.teamNumber}`}
                    className="flex min-w-0 flex-1 items-center gap-1.5 transition hover:opacity-75"
                  >
                    <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[14px] font-bold" style={{ color: L.ink }}>
                        {row.teamNumber}{' '}
                        <span className="font-normal" style={{ color: L.muted }}>
                          {row.name ?? ''}
                        </span>
                      </span>
                      <span className="truncate text-[10.5px]" style={{ color: L.faint }}>
                        {[
                          `Auto ${fmt(row.autoOpr, 1)}`,
                          `Tele ${fmt(row.teleOpr === null ? null : row.teleOpr + (row.endgameOpr ?? 0), 1)}`,
                          recordText({ wins: row.wins, losses: row.losses, ties: row.ties }),
                          row.rank ? `${t.event.rpRank} #${row.rank}` : null,
                        ]
                          .filter(Boolean)
                          .join('  ·  ')}
                      </span>
                    </span>
                  </LocaleLink>
                  <RankBar value={fmt(row.opr, 1)} share={(row.opr ?? 0) / maxOpr} />
                </li>
              ))}
            </ul>
          </div>
        )}

        <EventNumbers matches={matches} statistics={statistics} season={season} names={names} t={t} />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px]" style={{ color: L.faint }}>
            {t.event.recapFooter}
          </p>
          <a
            href={`/api/recap/event/${event.season}/${event.code}`}
            download={`ftc-${event.code}-${event.season}.png`}
            className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-white transition hover:opacity-90"
            style={{ background: L.red }}
          >
            {t.predict.recapDownload}
          </a>
        </div>
      </div>
    </section>
  );
}

/** One figure in the stat row above the tables. */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 py-1.5" style={{ background: L.card }}>
      <span className="text-[22px] font-black leading-none" style={{ color: L.red }}>
        {value}
      </span>
      <span className="text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: L.muted }}>
        {label}
      </span>
    </div>
  );
}

/** Строка финала -- победитель или финалист, в одной общей карточке. */
function AllianceRow({
  label,
  rows,
  names,
  season,
  tone,
  divider,
}: {
  label: string;
  rows: AwardRow[];
  names: Map<number, string | null>;
  season: number;
  tone: 'gold' | 'plain';
  /** Верхняя граница -- отделяет от строки выше внутри той же карточки. */
  divider?: boolean;
}) {
  if (rows.length === 0) return null;

  return (
    <div className={divider ? 'mt-1.5 border-t pt-1.5' : ''} style={divider ? { borderColor: L.edge } : undefined}>
      <p
        className="text-[11px] font-extrabold uppercase tracking-[0.1em]"
        style={{ color: tone === 'gold' ? L.gold : L.muted }}
      >
        {label}
      </p>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {rows.map((award) => (
          <li key={`${award.name}-${award.series}-${award.teamNumber}`}>
            <LocaleLink
              href={`/${season}/teams/${award.teamNumber}`}
              className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 transition hover:opacity-75"
            >
              <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
              <span className="text-[14px] font-bold" style={{ color: L.ink }}>
                {award.teamNumber}
              </span>
              <span className="min-w-0 truncate text-[13px]" style={{ color: L.ink }}>
                {names.get(award.teamNumber) ?? ''}
              </span>
            </LocaleLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Полоса + число -- то же самое ранжирование, что в присланной картинке. */
function RankBar({ value, share }: { value: string; share: number }) {
  const pct = Math.max(8, Math.min(100, Math.round(share * 100)));
  return (
    <div className="flex shrink-0 items-center gap-2" style={{ width: 100 }}>
      <div className="h-3 flex-1 overflow-hidden rounded" style={{ background: L.page }}>
        <div className="h-full rounded" style={{ width: `${pct}%`, background: L.red }} />
      </div>
      <span className="w-11 text-right text-[15px] font-extrabold" style={{ color: L.red }}>
        {value}
      </span>
    </div>
  );
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * Турнир в цифрах: на чём набирали и где была борьба.
 *
 * Средний счёт говорит, сколько набирали, но не за счёт чего и не насколько
 * ровно. Доли фаз отвечают на первое, медиана рядом со средним -- на второе
 * (разошлись они или нет), а два крайних матча показывают края: один турнир
 * решается в последние двадцать секунд, другой разъезжается на автономке.
 *
 * Всё считается из матчей, которые страница уже загрузила: второго запроса
 * нет, и это те же числа, что в таблицах выше.
 */
function EventNumbers({
  matches,
  statistics,
  season,
  names,
  t,
}: {
  matches: MatchRecord[];
  statistics: EventStatistics;
  season: number;
  names: Map<number, string | null>;
  t: Dict;
}) {
  const played = matches.filter(
    (match) => match.played && match.red.total !== null && match.blue.total !== null,
  );
  if (played.length === 0) return null;

  const sides = played.flatMap((match) => [match.red, match.blue]);
  const totals = sides.map((side) => side.total ?? 0);

  const autos = sides.map((side) => side.auto ?? 0).filter((value) => value > 0);
  const teles = sides.map((side) => side.teleop ?? 0).filter((value) => value > 0);
  const ends = sides.map((side) => side.endgame ?? 0).filter((value) => value > 0);
  const phaseTotal = mean(autos) + mean(teles) + mean(ends);

  const penalised = sides.filter((side) => (side.penalty ?? 0) > 0).length;

  const margins = played.map((match) => ({
    match,
    margin: Math.abs((match.red.total ?? 0) - (match.blue.total ?? 0)),
  }));
  const closest = margins.slice().sort((a, b) => a.margin - b.margin)[0] ?? null;
  const widest = margins.slice().sort((a, b) => b.margin - a.margin)[0] ?? null;

  const phases = [
    { label: t.event.auto, value: mean(autos), color: '#2563eb' },
    { label: t.event.teleop, value: mean(teles), color: '#16a34a' },
    { label: t.insights.endgame, value: mean(ends), color: L.redDeep },
  ];

  return (
    <div className="mt-2 space-y-2 rounded-xl p-2" style={{ background: L.card, border: `1px solid ${L.edge}` }}>
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <Figure label={t.event.avgTotal} value={fmt(statistics.avgMatchScore, 0)} />
        <Figure label={t.insights.median} value={fmt(median(totals), 0)} />
        <Figure
          label={t.insights.penalised}
          value={sides.length > 0 ? `${Math.round((penalised / sides.length) * 100)}%` : '--'}
        />
        {statistics.highestScore && (
          <Figure label={t.event.highestScore} value={String(statistics.highestScore.pointsNoPenalty)} />
        )}
      </div>

      {phaseTotal > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.1em]" style={{ color: L.muted }}>
            {t.insights.wherePoints}
          </p>
          <div className="flex h-5 w-full overflow-hidden rounded-lg" style={{ background: L.page }}>
            {phases.map((phase) => (
              <span
                key={phase.label}
                className="flex items-center justify-center text-[12px] font-bold text-white"
                style={{ width: `${((phase.value / phaseTotal) * 100).toFixed(1)}%`, background: phase.color }}
                title={`${phase.label}: ${phase.value.toFixed(1)}`}
              >
                {phase.value >= 1 ? Math.round(phase.value) : ''}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]" style={{ color: L.muted }}>
            {phases.map((phase) => (
              <span key={phase.label} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: phase.color }} aria-hidden />
                {phase.label} <span className="font-semibold" style={{ color: L.ink }}>{phase.value.toFixed(1)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {closest && widest && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Extreme title={t.insights.closest} entry={closest} names={names} season={season} t={t} />
          <Extreme title={t.insights.widest} entry={widest} names={names} season={season} t={t} />
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: L.muted }}>
        {label}
      </span>
      <span className="text-[15px] font-bold" style={{ color: L.ink }}>
        {value}
      </span>
    </span>
  );
}

function Extreme({
  title,
  entry,
  names,
  season,
  t,
}: {
  title: string;
  entry: { match: MatchRecord; margin: number };
  names: Map<number, string | null>;
  season: number;
  t: Dict;
}) {
  return (
    <div className="rounded-lg p-2" style={{ background: L.page, border: `1px solid ${L.edge}` }}>
      <div className="flex items-baseline gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: L.muted }}>
          {title}
        </span>
        <span className="ml-auto text-[12px]" style={{ color: L.faint }}>
          {t.insights.margin} {entry.margin}
        </span>
      </div>

      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-[13px] font-bold" style={{ color: L.muted }}>
          {entry.match.label}
        </span>
        <span className="text-[14px] font-bold" style={{ color: L.red }}>
          {entry.match.red.total} : {entry.match.blue.total}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[12.5px]">
        {entry.match.participants.map((participant) => (
          <LocaleLink
            key={`${participant.alliance}-${participant.teamNumber}`}
            href={`/${season}/teams/${participant.teamNumber}`}
            className="flex min-w-0 items-center gap-1 transition hover:opacity-75"
          >
            <span
              className="font-bold"
              style={{ color: participant.alliance === 'red' ? '#dc2626' : '#2563eb' }}
            >
              {participant.teamNumber}
            </span>
            <span className="min-w-0 max-w-[6rem] truncate" style={{ color: L.faint }}>
              {names.get(participant.teamNumber) ?? ''}
            </span>
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

export { cx };
