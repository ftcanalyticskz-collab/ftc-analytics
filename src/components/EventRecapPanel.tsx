import { LocaleLink } from '@/components/LocaleLink';
import { advancePoints } from '@/lib/advancePoints';
import { allianceRole, awardMeta } from '@/lib/awards';
import { seasonInfo } from '@/lib/seasons';
import { eventTypeLabel } from '@/lib/eventTypes';
import { countryCode } from '@/lib/flags';
import type { Dict } from '@/lib/i18n';
import type { EventTeamRow, EventStatistics } from '@/lib/event';
import type { AllianceSelectionRow, AwardRow, EventSummary, MatchRecord } from '@/lib/types';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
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
 * Цвета -- те же числа, что и в самой картинке (`D` ниже = `C` из
 * `postChrome.tsx`), не токены переключателя темы: карточка на странице
 * обязана выглядеть как файл, который из неё же и скачивают, а не как
 * предпросмотр, отличающийся от результата.
 */
const D = {
  card: '#14161b',
  cardHi: '#1b1f27',
  line: '#212530',
  ink: '#f4f5f7',
  muted: '#8c93a1',
  faint: '#5d636f',
  red: '#e02430',
  redBar: '#9c1d26',
  gold: '#f0b429',
  goldSoft: '#2a2112',
} as const;

export function EventRecapPanel({
  event,
  teams,
  awards,
  statistics,
  matches,
  alliances,
  season,
  closeHref,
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
  /** Адрес без `recap=1` -- крестик просто ссылка туда, как в разборе сезона. */
  closeHref?: string;
  t: Dict;
}) {
  const names = new Map(teams.map((row) => [row.teamNumber, row.name ?? null]));

  const winners = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('W'));
  const finalists = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('F'));

  /** Inspire 1-2-3: высшая награда FTC, как и в скачиваемой картинке. */
  const judged = awards
    .filter((award) => /inspire/i.test(award.name) && !award.person)
    .sort((a, b) => a.series - b.series)
    .slice(0, 3);

  /**
   * Кто выходит дальше, с разбивкой по тому же счёту, что и вкладка
   * «Дальше»: квалификация, выбор в альянс, плей-офф, награды -- не только
   * итог. Одна цифра отвечает «кто», разбор рядом отвечает «за что».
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

  const quals = matches.filter((m) => m.played && m.level === 'qualification').length;
  const playoffs = matches.filter((m) => m.played && m.level !== 'qualification').length;

  const game = seasonInfo(season);
  const flag = countryCode(event.country);
  const where = [event.city, event.state, event.country].filter(Boolean).join(', ');
  const dates =
    event.endDate && event.endDate !== event.startDate
      ? `${event.startDate} – ${event.endDate}`
      : event.startDate ?? '';

  return (
    <section
      className="mb-4 overflow-hidden rounded-2xl p-3 sm:p-4"
      style={{ background: 'linear-gradient(180deg, #08090c 0%, #150f12 100%)', color: D.ink }}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Mark size={22} />
            <span className="text-[19px] font-extrabold leading-none">
              <span style={{ color: D.ink }}>FTC</span>
              <span style={{ color: D.red }}>Analytics</span>
            </span>
          </div>
          <p className="mt-1 text-[12px] font-extrabold uppercase tracking-[0.18em]" style={{ color: D.muted }}>
            {t.eventAwards.tournamentResults}
          </p>
          <h2 className="mt-1 flex flex-wrap items-center gap-2 text-[22px] font-extrabold leading-tight sm:text-[27px]">
            {event.name}
            {flag && <Flag code={flag} title={event.country ?? ''} />}
          </h2>
          <p className="mt-0.5 text-[13px]" style={{ color: D.muted }}>
            {[event.type ? eventTypeLabel(event.type) : null, dates, where].filter(Boolean).join(' · ')}
          </p>
          <p className="nums text-[12.5px]" style={{ color: D.muted }}>
            {[
              `${statistics.teamCount} ${t.tabs.teams.toLowerCase()}`,
              `${quals} ${t.event.matches.toLowerCase()}`,
              playoffs > 0 ? `${playoffs} ${t.advance.colPlayoff.toLowerCase()}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- знак сезона
              из public, нужен в своём размере. */}
          <img src={game.logo} alt={game.game} title={`${game.game} ${game.years}`} className="h-[36px] w-auto rounded-md" />

          {closeHref && (
            <LocaleLink
              href={closeHref}
              scroll={false}
              aria-label={t.media.close}
              className="rounded-md border px-2 py-0.5 text-[14px] transition hover:opacity-80"
              style={{ borderColor: D.line, color: D.muted }}
            >
              {'✕'}
            </LocaleLink>
          )}
        </div>
      </header>

      {(winners.length > 0 || finalists.length > 0) && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <AllianceCard label={t.eventAwards.winningAlliance} rows={winners} names={names} season={season} tone="gold" />
          <AllianceCard label={t.eventAwards.finalistAlliance} rows={finalists} names={names} season={season} tone="plain" />
        </div>
      )}

      {judged.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {judged.map((award) => (
            <LocaleLink
              key={`${award.name}-${award.series}-${award.teamNumber}`}
              href={`/${season}/teams/${award.teamNumber}`}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] transition hover:opacity-80"
              style={{ background: D.goldSoft, border: `1px solid #5a4512` }}
            >
              <span className="text-[10.5px] font-bold uppercase tracking-[0.08em]" style={{ color: D.gold }}>
                {awardMeta(award.name).label} {award.series}
              </span>
              <TeamAvatar teamNumber={award.teamNumber} season={season} size={20} />
              <span className="font-bold">{award.teamNumber}</span>
              <span className="max-w-[9rem] truncate" style={{ color: D.muted }}>
                {names.get(award.teamNumber) ?? ''}
              </span>
            </LocaleLink>
          ))}
        </div>
      )}

      {queue.length > 0 && (
        <Section label={t.advance.tab}>
          <div className="space-y-2">
            {queue.map((row, index) => (
              <Row
                key={row.teamNumber}
                place={index + 1}
                teamNumber={row.teamNumber}
                name={names.get(row.teamNumber) ?? null}
                season={season}
                sub={[
                  `${t.advance.colQual} ${row.qualRank === null ? row.qual : `#${row.qualRank}`}`,
                  row.alliance !== null ? `${t.advance.colAlliance} ${row.alliance}` : null,
                  `${t.advance.colPlayoff} ${row.playoff}`,
                  row.award > 0 ? `${t.advance.colAward} ${row.award}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={String(row.total)}
                unit={t.advance.colTotal}
                share={row.total / maxTotal}
              />
            ))}
          </div>
        </Section>
      )}

      {topOpr.length > 0 && (
        <Section label="TOP NPOPR AT THIS EVENT">
          <div className="space-y-2">
            {topOpr.map((row, index) => (
              <Row
                key={row.teamNumber}
                place={index + 1}
                teamNumber={row.teamNumber}
                name={row.name}
                season={season}
                sub={[
                  `Auto ${fmt(row.autoOpr, 1)}`,
                  `Tele ${fmt(row.teleOpr, 1)}`,
                  recordText({ wins: row.wins, losses: row.losses, ties: row.ties }),
                  row.rank ? `${t.event.rpRank} #${row.rank}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={fmt(row.opr, 1)}
                unit="npOPR"
                share={(row.opr ?? 0) / maxOpr}
              />
            ))}
          </div>
        </Section>
      )}

      <EventNumbers matches={matches} statistics={statistics} season={season} names={names} t={t} />

      <div className="mt-4 flex flex-col items-center gap-2 pt-3" style={{ borderTop: `1px solid ${D.line}` }}>
        <p className="text-[12px]" style={{ color: D.faint }}>
          {t.event.recapFooter}
        </p>
        <a
          href={`/api/recap/event/${event.season}/${event.code}`}
          download={`ftc-${event.code}-${event.season}.png`}
          className="rounded-lg px-3 py-1.5 text-[13px] font-bold text-white transition hover:opacity-90"
          style={{ background: D.red }}
        >
          {t.predict.recapDownload}
        </a>
      </div>
    </section>
  );
}

/** Красная рубрика над блоком строк -- та же, что в скачиваемой картинке. */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[13px] font-extrabold uppercase tracking-[0.1em]" style={{ color: D.red }}>
        {label}
      </p>
      {children}
    </div>
  );
}

/**
 * Строка-карточка: место, команда, разбор очков и полоса с числом справа --
 * ровно так, как собрана строка в скачиваемой картинке (`Score`/`Place` в
 * `postChrome.tsx`), только живой ссылкой вместо растра.
 */
function Row({
  place,
  teamNumber,
  name,
  season,
  sub,
  value,
  unit,
  share,
}: {
  place: number;
  teamNumber: number;
  name: string | null;
  season: number;
  sub: string;
  value: string;
  unit: string;
  share: number;
}) {
  const pct = Math.max(10, Math.min(100, Math.round(share * 100)));

  return (
    <LocaleLink
      href={`/${season}/teams/${teamNumber}`}
      className="flex items-center gap-2.5 rounded-xl p-2 transition hover:opacity-90 sm:gap-3 sm:p-2.5"
      style={{ background: D.card, border: `1px solid ${D.line}` }}
    >
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[15px] font-extrabold"
        style={{ background: '#0e1014', border: `1px solid ${D.line}`, color: D.ink }}
      >
        {place}
      </span>
      <TeamAvatar teamNumber={teamNumber} season={season} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-extrabold sm:text-[15px]">
          {teamNumber} <span className="font-normal" style={{ color: D.muted }}>{name ?? ''}</span>
        </span>
        {/* D.muted (~5.7:1) всё ещё читалось тускло рядом с жирным номером
            строкой выше -- вес, не только цвет, делает строку вторичной:
            D.ink здесь, но обычным начертанием, не светлее-чем-надо серым. */}
        <span className="block truncate text-[12.5px] font-medium sm:text-[13px]" style={{ color: D.ink }}>
          {sub}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <span className="hidden h-[26px] w-16 overflow-hidden rounded sm:block" style={{ background: D.redBar }}>
          <span className="block h-full" style={{ width: `${pct}%`, background: D.red }} />
        </span>
        <span className="flex flex-col items-end">
          <span className="nums text-[20px] font-extrabold leading-none sm:text-[24px]" style={{ color: D.red }}>
            {value}
          </span>
          <span className="text-[10px] font-semibold" style={{ color: D.muted }}>
            {unit}
          </span>
        </span>
      </span>
    </LocaleLink>
  );
}

/** Альянс-победитель или финалист: своя тёмная карточка, как и остальные. */
function AllianceCard({
  label,
  rows,
  names,
  season,
  tone,
}: {
  label: string;
  rows: AwardRow[];
  names: Map<number, string | null>;
  season: number;
  tone: 'gold' | 'plain';
}) {
  if (rows.length === 0) return null;

  return (
    <div
      className="rounded-xl p-2.5"
      style={{ background: tone === 'gold' ? D.cardHi : D.card, border: `1px solid ${tone === 'gold' ? '#4a1d22' : D.line}` }}
    >
      <p className="text-[11px] font-extrabold uppercase tracking-[0.1em]" style={{ color: tone === 'gold' ? D.red : D.muted }}>
        {label}
      </p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((award) => (
          <li key={`${award.name}-${award.series}-${award.teamNumber}`}>
            <LocaleLink
              href={`/${season}/teams/${award.teamNumber}`}
              className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 transition hover:opacity-75"
            >
              <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
              <span className="text-[14px] font-bold">{award.teamNumber}</span>
              <span className="min-w-0 truncate text-[13px]" style={{ color: D.muted }}>
                {names.get(award.teamNumber) ?? ''}
              </span>
            </LocaleLink>
          </li>
        ))}
      </ul>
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
    { label: t.insights.endgame, value: mean(ends), color: D.red },
  ];

  return (
    <Section label={t.insights.wherePoints}>
      <div className="space-y-2 rounded-xl p-2.5" style={{ background: D.card, border: `1px solid ${D.line}` }}>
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
            <div className="flex h-5 w-full overflow-hidden rounded-lg" style={{ background: '#0e1014' }}>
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
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]" style={{ color: D.muted }}>
              {phases.map((phase) => (
                <span key={phase.label} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm" style={{ background: phase.color }} aria-hidden />
                  {phase.label} <span className="font-semibold" style={{ color: D.ink }}>{phase.value.toFixed(1)}</span>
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
    </Section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: D.muted }}>
        {label}
      </span>
      <span className="text-[15px] font-bold">{value}</span>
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
    <div className="rounded-lg p-2" style={{ background: '#0e1014', border: `1px solid ${D.line}` }}>
      <div className="flex items-baseline gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: D.muted }}>
          {title}
        </span>
        <span className="ml-auto text-[12px]" style={{ color: D.faint }}>
          {t.insights.margin} {entry.margin}
        </span>
      </div>

      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-[13px] font-bold" style={{ color: D.muted }}>
          {entry.match.label}
        </span>
        <span className="text-[14px] font-bold" style={{ color: D.red }}>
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
              style={{ color: participant.alliance === 'red' ? '#ef4444' : '#3b82f6' }}
            >
              {participant.teamNumber}
            </span>
            <span className="min-w-0 max-w-[6rem] truncate" style={{ color: D.faint }}>
              {names.get(participant.teamNumber) ?? ''}
            </span>
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

export { cx };
