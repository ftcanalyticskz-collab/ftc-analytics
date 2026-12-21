import { LocaleLink } from '@/components/LocaleLink';
import { advancePoints } from '@/lib/advancePoints';
import { allianceRole, awardMeta } from '@/lib/awards';
import { seasonInfo } from '@/lib/seasons';
import { eventTypeLabel, advancesTo } from '@/lib/eventTypes';
import { countryCode } from '@/lib/flags';
import { fill } from '@/lib/i18n';
import { weekOf } from '@/lib/seasonWeeks';
import type { Dict } from '@/lib/i18n';
import type { EventTeamRow, EventStatistics } from '@/lib/event';
import type { AllianceSelectionRow, AwardRow, EventSummary, MatchRecord } from '@/lib/types';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
import { EventLevelBadge } from './EventLevelBadge';
import type { EventStrength } from '@/lib/eventStrength';
import { fmt } from './ui';
import { placeLine } from '@/lib/regions';

/**
 * Итоги турнира на самой странице турнира.
 *
 * Раньше кнопка «Анализ» сразу отдавала файл: чтобы прочитать итоги, нужно
 * было скачать картинку и открыть её в просмотрщике -- то есть уйти со
 * страницы ради того, что на ней же и считается. Теперь разбор открывается
 * сверху, над вкладками, а картинка осталась ссылкой внутри него, для тех,
 * кому нужно переслать.
 *
 * Оформление -- то же, что в разборе на странице команды (`CARD` в
 * `TeamEventCard.tsx`): тёмная карточка, огненно-красный для чисел,
 * золото для наград. Макет (ленты альянса-победителя и Inspire, таблицы
 * продвижения и топ-OPR) -- по образцу, который для этого турнира же и
 * собирали.
 */
const D = {
  card: '#171717',
  line: '#2c2c2c',
  ink: '#ededed',
  muted: '#a3a3a3',
  faint: '#8a8a8a',
  red: '#ff2a1f',
  gold: '#e0b84a',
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
  alreadyAdvanced,
  slots,
  advanceUnavailable,
  strength,
  locale,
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
  /** Кто уже занял место на прошлых турнирах -- см. EventAdvancement. */
  alreadyAdvanced?: Set<number>;
  /** Сколько мест турниру реально выделено -- у каждого турнира своё число. */
  slots?: number;
  /** Квота неизвестна (обычно -- чемпионат без опубликованного отчёта FIRST): таблицу продвижения не показываем. */
  advanceUnavailable?: boolean;
  /** Сила состава -- тот же бейдж, что в шапке страницы турнира. */
  strength?: EventStrength;
  locale?: string;
  t: Dict;
}) {
  const names = new Map(teams.map((row) => [row.teamNumber, row.name ?? null]));
  const teamByNumber = new Map(teams.map((row) => [row.teamNumber, row]));

  /** Куда ведёт продвижение с этого турнира -- показывается рядом с таблицей Advance. */
  const destination = advancesTo(event.type, countryCode(event.country));

  const winners = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('W'));
  const finalists = awards.filter((award) => allianceRole(award.name, award.series)?.code.startsWith('F'));
  const winnerSet = new Set(winners.map((award) => award.teamNumber));
  const finalistSet = new Set(finalists.map((award) => award.teamNumber));

  /**
   * Inspire 1-2-3: высшая награда FTC. На турнире, где Inspire присуждают не
   * трём командам, а одной-двум, карточка добирается Think Award -- это
   * вторая по значимости судейская награда, и пустое место выглядело бы так,
   * будто забыли посчитать.
   */
  let judged = awards
    .filter((award) => /inspire/i.test(award.name) && !award.person)
    .sort((a, b) => a.series - b.series)
    .slice(0, 3);

  if (judged.length > 0 && judged.length < 3) {
    const think = awards
      .filter((award) => !award.person && awardMeta(award.name).category === 'documentation')
      .sort((a, b) => a.series - b.series);
    judged = [...judged, ...think].slice(0, 3);
  }

  /** Номер альянса каждой команды -- для подписи «Alliance N» у строки и у карточки. */
  const seedOf = new Map<number, number>();
  for (const alliance of alliances) {
    for (const team of [alliance.captain, ...alliance.picks, alliance.backup]) {
      if (typeof team === 'number' && !seedOf.has(team)) seedOf.set(team, alliance.number);
    }
  }

  /** Лучшая судейская награда команды, не альянсовая: подпись к очкам за неё. */
  const awardLabelOf = new Map<number, string>();
  for (const award of awards) {
    if (allianceRole(award.name, award.series) || award.person) continue;
    if (!awardLabelOf.has(award.teamNumber)) {
      const place = award.series > 1 ? ` ${award.series}` : '';
      awardLabelOf.set(award.teamNumber, `${awardMeta(award.name).label.replace(/ Award$/, '')}${place}`);
    }
  }

  /**
   * Очки продвижения по разделу 4 мануала -- то же, что показывает вкладка
   * «Дальше».
   */
  const fullQueue = advancePoints({
    awards,
    alliances,
    matches,
    ranking: teams.map((row) => ({
      teamNumber: row.teamNumber,
      rank: row.rank,
      avgScore: row.avgScore,
    })),
  });

  /**
   * Сколько строк показывать: реальные места турнира (переменная квота, не
   * всегда 4) плюс те, кто выше по очкам, но места уже не занимает -- их
   * строки остаются видны, просто не в счёт квоты.
   */
  const take = slots ?? 4;
  const queue = fullQueue.filter((row) => !alreadyAdvanced?.has(row.teamNumber)).slice(0, take);

  const topOpr = teams
    .filter((row) => row.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))
    .slice(0, 10);

  const quals = matches.filter((m) => m.played && m.level === 'qualification').length;
  const playoffs = matches.filter((m) => m.played && m.level !== 'qualification').length;

  const game = seasonInfo(season);
  const flag = countryCode(event.country);
  const where = placeLine(event.city, event.state, event.country);
  const week = weekOf(season, event.startDate);
  const dates =
    event.endDate && event.endDate !== event.startDate
      ? `${event.startDate} – ${event.endDate}`
      : event.startDate ?? '';

  return (
    <section className="mx-auto mb-4 w-full min-w-0 max-w-2xl shrink-0 overflow-hidden rounded-xl p-2.5 sm:p-3.5" style={{ background: '#0d0d0d', color: D.ink }}>
      <header className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:justify-between">
        <div className="flex shrink-0 flex-row items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5">
          <span className="text-[12.5px] font-extrabold tracking-[-0.01em]">
            FTC<span style={{ color: D.red }}>Analytics</span>
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element -- знак сезона
              из public, нужен в своём размере. */}
          <img src={game.logo} alt={game.game} title={`${game.game} ${game.years}`} className="h-9 w-auto rounded sm:h-[72px]" />
        </div>

        {/* На телефоне -- одна колонка на всю ширину слева направо, как у
            FTSee: заголовку не нужно втискиваться в узкую правую колонку
            рядом с лого. На sm+ -- прежняя двухколоночная поздравительная
            вёрстка (лого слева, текст прижат вправо). */}
        <div className="flex min-w-0 w-full flex-1 flex-col items-start gap-1 text-left sm:w-auto sm:items-end sm:text-right">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.04em]">
            <span className="inline-block h-1 w-1 rounded-[1px]" style={{ background: D.red }} />
            {t.event.recapPng}
            {/* Сила состава -- прямо в заголовке разбора, рядом с меткой
                RECAP: ровно то место, где её отмечает FTSee в своей
                карточке, только нашим бейджем уровня, не их звёздами. */}
            {strength && (
              <EventLevelBadge
                strength={strength}
                label={t.nav.fieldStrength}
                locale={locale ?? 'en'}
                provisionalLabel={t.common.provisional}
              />
            )}
          </span>
          <h2 className="max-w-full text-[17px] font-extrabold leading-tight sm:text-[18px]">{event.name}</h2>
          <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold sm:justify-end" style={{ color: D.muted }}>
            <span className="flex items-center gap-1">
              {where}
              {flag && <Flag code={flag} title={event.country ?? ''} size="sm" />}
            </span>
            {event.type && <span style={{ color: D.faint }}>{eventTypeLabel(event.type)}</span>}
            <span>{dates}</span>
          </p>
          {week !== null && (
            <span
              className="nums flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold"
              style={{ background: D.card, border: `1px solid ${D.line}`, color: D.ink }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill={D.red} aria-hidden>
                <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 0 1 1-1zM5 10v10h14V10H5z" />
              </svg>
              Week <span style={{ color: D.red }}>{week}</span>
            </span>
          )}
          <p className="nums text-[10.5px] font-semibold" style={{ color: D.faint }}>
            {[
              `${statistics.teamCount} ${t.tabs.teams.toLowerCase()}`,
              `${quals} ${t.event.matches.toLowerCase()}`,
              playoffs > 0 ? `${playoffs} ${t.advance.colPlayoff.toLowerCase()}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        {closeHref && (
          <LocaleLink
            href={closeHref}
            scroll={false}
            aria-label={t.media.close}
            className="rounded-md border px-1.5 py-0.5 text-[12px] transition hover:opacity-80"
            style={{ borderColor: D.line, color: D.muted }}
          >
            {'✕'}
          </LocaleLink>
        )}
      </header>

      {(winners.length > 0 || finalists.length > 0) && (
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
          <AllianceCard
            label={t.eventAwards.winningAlliance}
            seat={seedOf.get(winners[0]?.teamNumber) ?? null}
            rows={winners}
            names={names}
            season={season}
            ribbon={{ gradient: 'linear-gradient(180deg,#5b8ef0,#2458c9)', title: 'WINNING\nALLIANCE', event, season }}
          />
          <AllianceCard
            label={t.eventAwards.finalistAlliance}
            seat={seedOf.get(finalists[0]?.teamNumber) ?? null}
            rows={finalists}
            names={names}
            season={season}
          />
        </div>
      )}

      {judged.length > 0 && <InspireCard judged={judged} names={names} season={season} event={event} />}

      {queue.length > 0 && !advanceUnavailable && (
        <AdvanceTable
          rows={queue}
          teamByNumber={teamByNumber}
          names={names}
          season={season}
          seedOf={seedOf}
          winnerSet={winnerSet}
          finalistSet={finalistSet}
          awardLabelOf={awardLabelOf}
          alreadyAdvanced={alreadyAdvanced}
          destination={destination}
          t={t}
        />
      )}

      {topOpr.length > 0 && <TopOprTable rows={topOpr} names={names} season={season} />}

      <EventNumbers matches={matches} statistics={statistics} season={season} names={names} t={t} />

      <div className="mt-2.5 flex flex-col items-center gap-1.5 pt-2" style={{ borderTop: `1px solid ${D.line}` }}>
        <p className="text-[10px]" style={{ color: D.faint }}>
          {t.event.recapFooter}
        </p>
        <a
          href={`/api/recap/event/${event.season}/${event.code}`}
          download={`ftc-${event.code}-${event.season}.png`}
          className="rounded-md px-2.5 py-1 text-[11px] font-bold text-white transition hover:opacity-90"
          style={{ background: D.red }}
        >
          {t.predict.recapDownload}
        </a>
      </div>
    </section>
  );
}

/**
 * Лента-вымпел: та же форма (`clip-path`), что у ленты-победителя на
 * странице команды. Маленький размер у неё рисуется пустым -- это известное
 * ограничение `clip-path` в этом макете, поэтому ширина всегда 58px.
 */
function Ribbon({ gradient, title, event, season }: { gradient: string; title: string; event: EventSummary; season: number }) {
  return (
    <div
      className="shrink-0 text-center text-white"
      style={{
        width: 50,
        padding: '6px 4px 10px',
        clipPath: 'polygon(0 0,100% 0,100% 78%,50% 100%,0 78%)',
        background: gradient,
      }}
    >
      <div className="text-[8px] font-extrabold leading-tight tracking-[0.03em] opacity-95">{season}</div>
      <div className="mt-px whitespace-pre-line text-[8px] font-black leading-tight">{title}</div>
      <div className="mt-[2px] truncate text-[6.5px] font-bold leading-[1.15] opacity-90">{event.name}</div>
    </div>
  );
}

/** Альянс-победитель или финалист: своя тёмная карточка, лента -- только у победителя. */
function AllianceCard({
  label,
  seat,
  rows,
  names,
  season,
  ribbon,
}: {
  label: string;
  seat: number | null;
  rows: AwardRow[];
  names: Map<number, string | null>;
  season: number;
  ribbon?: { gradient: string; title: string; event: EventSummary; season: number };
}) {
  if (rows.length === 0) return null;

  return (
    <div className="flex items-stretch gap-2.5 rounded-lg p-2 sm:p-2.5" style={{ background: D.card, border: `1px solid ${D.line}` }}>
      {ribbon && <Ribbon {...ribbon} />}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.muted }}>
            {label}
          </p>
          {seat !== null && (
            <span className="shrink-0 text-[11px] font-extrabold" style={{ color: D.red }}>
              Alliance {seat}
            </span>
          )}
        </div>
        <ul className="space-y-1">
          {rows.map((award) => (
            <li key={`${award.name}-${award.series}-${award.teamNumber}`}>
              <LocaleLink
                href={`/${season}/teams/${award.teamNumber}`}
                className="flex min-w-0 items-center gap-1.5 transition hover:opacity-80"
              >
                <TeamAvatar teamNumber={award.teamNumber} season={season} size={20} />
                <span className="text-[12px] font-extrabold" style={{ color: ribbon ? D.red : D.ink }}>
                  {award.teamNumber}
                </span>
                <span className="min-w-0 truncate text-[11px] font-medium" style={{ color: D.muted }}>
                  {names.get(award.teamNumber) ?? ''}
                </span>
              </LocaleLink>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Inspire Award: лента у первого места, серые плашки у второго и третьего. */
function InspireCard({
  judged,
  names,
  season,
  event,
}: {
  judged: AwardRow[];
  names: Map<number, string | null>;
  season: number;
  event: EventSummary;
}) {
  const [first, ...rest] = judged;

  return (
    <div className="mt-2 rounded-lg p-2.5 sm:p-3" style={{ background: D.card, border: `1px solid ${D.line}` }}>
      <div className="mb-2.5 flex items-center gap-1.5">
        <svg width="12" height="12" viewBox="0 0 24 24" fill={D.gold} aria-hidden>
          <path d="M18 3h-2V2a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v1H6a1 1 0 0 0-1 1v2.5c0 2.2 1.6 4 3.7 4.4.7 1.6 2.1 2.8 3.8 3.1V16h-1.6a1 1 0 0 0 0 2h5.2a1 1 0 0 0 0-2H14v-2c1.7-.3 3.1-1.5 3.8-3.1 2.1-.4 3.7-2.2 3.7-4.4V5a1 1 0 0 0-1-1h-2.5zM7 5h1v3.3A2.5 2.5 0 0 1 7 6.5V5zm10 1.5a2.5 2.5 0 0 1-1 1.8V5h1v1.5z" />
        </svg>
        <span className="text-[10px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.muted }}>
          {awardMeta(first.name).label}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3.5">
        {first && (
          <LocaleLink
            href={`/${season}/teams/${first.teamNumber}`}
            className="flex shrink-0 items-center gap-2 transition hover:opacity-80"
            style={{ marginLeft: 8 }}
          >
            <Ribbon gradient="linear-gradient(180deg,#f2a93c,#dd7e18)" title="INSPIRE" event={event} season={season} />
            <TeamAvatar teamNumber={first.teamNumber} season={season} size={24} />
            <span className="flex flex-col leading-tight">
              <span className="text-[13px] font-extrabold">{first.teamNumber}</span>
              <span className="whitespace-nowrap text-[11px] font-medium" style={{ color: D.muted }}>
                {names.get(first.teamNumber) ?? ''}
              </span>
            </span>
          </LocaleLink>
        )}
        {rest.map((award) => (
          <LocaleLink
            key={`${award.name}-${award.series}-${award.teamNumber}`}
            href={`/${season}/teams/${award.teamNumber}`}
            className="flex shrink-0 items-center gap-2 transition hover:opacity-80"
          >
            <span
              className="whitespace-nowrap rounded-md px-2 py-1.5 text-[11px] font-extrabold"
              style={{ background: D.line, color: D.muted }}
            >
              {awardMeta(award.name).label.replace(/ Award$/, '')} {award.series}
            </span>
            <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
            <span className="flex flex-col leading-tight">
              <span className="text-[13px] font-extrabold">{award.teamNumber}</span>
              <span className="whitespace-nowrap text-[11px] font-medium" style={{ color: D.muted }}>
                {names.get(award.teamNumber) ?? ''}
              </span>
            </span>
          </LocaleLink>
        ))}
      </div>
    </div>
  );
}

/** Кружок с местом: первая строка -- светлый кружок на тёмном, остальные -- наоборот. */
function PlaceCircle({ place, hero }: { place: number; hero: boolean }) {
  return (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold"
      style={{ background: hero ? D.ink : '#242424', color: hero ? '#1a1200' : D.muted }}
    >
      {place}
    </span>
  );
}

/** Строка команды: кружок места, аватар, номер и имя, общая для обеих таблиц. */
function TeamCell({ teamNumber, name, season, numberColor }: { teamNumber: number; name: string | null; season: number; numberColor: string }) {
  return (
    <LocaleLink href={`/${season}/teams/${teamNumber}`} className="flex min-w-0 items-center gap-1.5 transition hover:opacity-80">
      <TeamAvatar teamNumber={teamNumber} season={season} size={20} />
      <span className="text-[11px] font-extrabold" style={{ color: numberColor }}>
        {teamNumber}
      </span>
      <span className="min-w-0 truncate text-[10.5px] font-medium" style={{ color: D.muted }}>
        {name ?? ''}
      </span>
    </LocaleLink>
  );
}

/** Таблица продвижения: кто идёт дальше, с разбивкой по тому, за что набрал очки. */
function AdvanceTable({
  rows,
  teamByNumber,
  names,
  season,
  seedOf,
  winnerSet,
  finalistSet,
  awardLabelOf,
  alreadyAdvanced,
  destination,
  t,
}: {
  rows: ReturnType<typeof advancePoints>;
  teamByNumber: Map<number, EventTeamRow>;
  names: Map<number, string | null>;
  season: number;
  seedOf: Map<number, number>;
  winnerSet: Set<number>;
  finalistSet: Set<number>;
  awardLabelOf: Map<number, string>;
  alreadyAdvanced?: Set<number>;
  /** Куда ведёт продвижение -- null, если турнир сам по себе дальше никуда не ведёт. */
  destination?: string | null;
  t: Dict;
}) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg p-2 sm:p-2.5" style={{ background: D.card, border: `1px solid ${D.line}` }}>
      <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[12px] font-extrabold">
        {t.advance.tab}
        {destination && (
          <span className="text-[10px] font-bold normal-case" style={{ color: D.faint }}>
            {fill(t.advance.advancesTo, { dest: destination })}
          </span>
        )}
      </p>
      <table className="w-full min-w-[480px] border-collapse text-left text-[11px]">
        <thead>
          <tr>
            <th className="w-6 pb-1" />
            <th className="pb-1 text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              Team
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              npOPR
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              {t.advance.colQual}
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              {t.advance.colAlliance}
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              {t.advance.colPlayoff}
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              {t.advance.colAward}
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              {t.advance.colTotal}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const seat = seedOf.get(row.teamNumber) ?? null;
            const playoffLabel = winnerSet.has(row.teamNumber) ? 'Winner' : finalistSet.has(row.teamNumber) ? 'Finalist' : '';
            const awardLabel = awardLabelOf.get(row.teamNumber) ?? '';
            const already = alreadyAdvanced?.has(row.teamNumber) ?? false;

            return (
              <tr key={row.teamNumber} className="border-t" style={{ borderColor: '#242424', opacity: already ? 0.55 : 1 }}>
                <td className="py-1.5">
                  <PlaceCircle place={index + 1} hero={index === 0} />
                </td>
                <td className="py-1.5">
                  <TeamCell teamNumber={row.teamNumber} name={names.get(row.teamNumber) ?? null} season={season} numberColor={D.red} />
                  {already && (
                    <span className="mt-0.5 block text-[8px] font-extrabold uppercase tracking-[0.07em]" style={{ color: D.faint }}>
                      {t.advance.alreadyAdvanced}
                    </span>
                  )}
                </td>
                <td className="nums py-1.5 text-right text-[12px] font-bold">{fmt(teamByNumber.get(row.teamNumber)?.opr ?? null, 1)}</td>
                <td className="nums py-1.5 text-right">
                  <div className="font-extrabold">{row.qual}</div>
                  <div className="text-[9px] font-semibold" style={{ color: D.faint }}>
                    {row.qualRank ? `Rank ${row.qualRank}` : ''}
                  </div>
                </td>
                <td className="nums py-1.5 text-right">
                  <div className="font-extrabold">{row.alliance ?? '--'}</div>
                  <div className="text-[9px] font-semibold" style={{ color: D.faint }}>
                    {seat !== null ? `Alliance ${seat}` : ''}
                  </div>
                </td>
                <td className="nums py-1.5 text-right">
                  <div className="font-extrabold">{row.playoff}</div>
                  <div className="text-[9px] font-semibold" style={{ color: D.faint }}>
                    {playoffLabel}
                  </div>
                </td>
                <td className="nums py-1.5 text-right">
                  <div className="font-extrabold">{row.award}</div>
                  <div className="text-[9px] font-semibold" style={{ color: D.faint }}>
                    {awardLabel}
                  </div>
                </td>
                <td className="nums py-1.5 text-right text-[15px] font-black" style={{ color: D.red }}>
                  {row.total}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Таблица «топ по npOPR»: то же устройство, что у продвижения, без разбивки очков. */
function TopOprTable({ rows, names, season }: { rows: EventTeamRow[]; names: Map<number, string | null>; season: number }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg p-2 sm:p-2.5" style={{ background: D.card, border: `1px solid ${D.line}` }}>
      <p className="mb-1.5 text-[12px] font-extrabold">Top npOPR at this event</p>
      <table className="w-full min-w-[420px] border-collapse text-left text-[11px]">
        <thead>
          <tr>
            <th className="w-6 pb-1" />
            <th className="pb-1 text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              Team
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              npOPR
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              auOPR
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              teOPR
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              Record
            </th>
            <th className="pb-1 text-right text-[9px] font-extrabold uppercase tracking-[0.04em]" style={{ color: D.faint }}>
              Qual Rank
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.teamNumber} className="border-t" style={{ borderColor: '#242424' }}>
              <td className="py-1.5">
                <PlaceCircle place={index + 1} hero={index === 0} />
              </td>
              <td className="py-1.5">
                <TeamCell teamNumber={row.teamNumber} name={names.get(row.teamNumber) ?? null} season={season} numberColor={D.ink} />
              </td>
              <td className="nums py-1.5 text-right text-[13px] font-black" style={{ color: D.red }}>
                {fmt(row.opr, 1)}
              </td>
              <td className="nums py-1.5 text-right font-semibold" style={{ color: D.muted }}>
                {fmt(row.autoOpr, 1)}
              </td>
              <td className="nums py-1.5 text-right font-semibold" style={{ color: D.muted }}>
                {fmt(row.teleOpr, 1)}
              </td>
              <td className="nums py-1.5 text-right font-semibold" style={{ color: D.muted }}>
                {row.wins}-{row.losses}
                {row.ties > 0 ? `-${row.ties}` : ''}
              </td>
              <td className="nums py-1.5 text-right font-semibold" style={{ color: D.muted }}>
                {row.rank ? `#${row.rank}` : '--'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
      <div className="space-y-1.5 rounded-lg p-2" style={{ background: D.card, border: `1px solid ${D.line}` }}>
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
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
          <div className="space-y-1">
            <div className="flex h-3.5 w-full overflow-hidden rounded-md" style={{ background: '#0d0d0d' }}>
              {phases.map((phase) => (
                <span
                  key={phase.label}
                  className="flex items-center justify-center text-[9px] font-bold text-white"
                  style={{ width: `${((phase.value / phaseTotal) * 100).toFixed(1)}%`, background: phase.color }}
                  title={`${phase.label}: ${phase.value.toFixed(1)}`}
                >
                  {phase.value >= 1 ? Math.round(phase.value) : ''}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9.5px]" style={{ color: D.muted }}>
              {phases.map((phase) => (
                <span key={phase.label} className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-sm" style={{ background: phase.color }} aria-hidden />
                  {phase.label} <span className="font-semibold" style={{ color: D.ink }}>{phase.value.toFixed(1)}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {closest && widest && (
          <div className="grid gap-1.5 sm:grid-cols-2">
            <Extreme title={t.insights.closest} entry={closest} names={names} season={season} t={t} />
            <Extreme title={t.insights.widest} entry={widest} names={names} season={season} t={t} />
          </div>
        )}
      </div>
    </Section>
  );
}

/** Красная рубрика над блоком -- та же, что заглавия таблиц выше. */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <p className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.1em]" style={{ color: D.red }}>
        {label}
      </p>
      {children}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1">
      <span className="text-[9px] font-extrabold uppercase tracking-[0.08em]" style={{ color: D.muted }}>
        {label}
      </span>
      <span className="text-[12px] font-bold">{value}</span>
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
    <div className="rounded-md p-1.5" style={{ background: '#0d0d0d', border: `1px solid ${D.line}` }}>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[9px] font-extrabold uppercase tracking-[0.08em]" style={{ color: D.muted }}>
          {title}
        </span>
        <span className="ml-auto text-[9.5px]" style={{ color: D.faint }}>
          {t.insights.margin} {entry.margin}
        </span>
      </div>

      <div className="mt-0.5 flex items-baseline gap-1.5">
        <span className="text-[10.5px] font-bold" style={{ color: D.muted }}>
          {entry.match.label}
        </span>
        <span className="text-[11.5px] font-bold" style={{ color: D.red }}>
          {entry.match.red.total} : {entry.match.blue.total}
        </span>
      </div>

      <div className="mt-0.5 flex flex-wrap gap-x-1.5 gap-y-0.5 text-[10px]">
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
