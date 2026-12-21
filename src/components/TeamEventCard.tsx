'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useState, type ReactNode } from 'react';
import type { Dict, Lang } from '@/lib/i18n';
import type { TeamAward, TeamEventMatches } from '@/lib/team';
import type { MatchRecord, TeamEventPerformance, TeamMatchView } from '@/lib/types';
import { allianceRole, awardMeta, placementLabel } from '@/lib/awards';
import { EventPerformance } from './EventPerformance';
import { TeamAvatar } from './TeamAvatar';
import { Flag } from './Flag';
import { countryCode } from '@/lib/flags';
import { MatchScoreDialog } from './MatchScoreDialog';
import { matchDialogLabels } from '@/lib/matchDialog';
import {
  allianceBlockClass,
  allianceHoverClass,
  allianceNameClass,
  allianceNumberClass,
} from '@/lib/alliance';
import { Panel, cx, fmt } from './ui';
import { fill } from '@/lib/i18n';
import { WeekBadge } from './WeekBadge';
import { Mark } from './shell/Mark';
import { seasonInfo } from '@/lib/seasons';
import { matchClock } from '@/lib/matchClock';
import { placeLine } from '@/lib/regions';

type Phase = 'qual' | 'playoff' | 'recap' | 'schedule';

/**
 * One event of a season, as the team lived it.
 *
 * The strip at the top answers "how did we do" at a glance; the table below
 * answers "against whom". Qualification and playoff are kept apart because
 * they are different competitions -- a 4-1 in quals and a 4-1 in the bracket
 * mean different things.
 */
/**
 * Лучшее, что команда показала за сезон, и где это ставит её в мире.
 *
 * Необязательный: карточку рисуют и там, где рангов под рукой нет.
 */
export interface SeasonBest {
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  bestMatch: number | null;
  world: { rank: number | null; total: number | null };
  country: { name: string | null; rank: number | null; total: number | null };
  region: { name: string | null; rank: number | null; total: number | null };
}

/** Счёт фазы: побед, поражений, ничьих. */
function tally(views: TeamMatchView[]) {
  return {
    wins: views.filter((view) => view.outcome === 'win').length,
    losses: views.filter((view) => view.outcome === 'loss').length,
    ties: views.filter((view) => view.outcome === 'tie').length,
  };
}

/** Тот же счёт строкой: 6-0-0. */
function line(record: { wins: number; losses: number; ties: number }): string {
  return `${record.wins}-${record.losses}-${record.ties}`;
}

/** Показатель турнира: подпись, число, пояснение. */
function Cell({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string | null;
  tone?: 'crimson';
}) {
  return (
    <div className="min-w-0">
      <dt className="label leading-tight">{label}</dt>
      <dd className={cx('nums text-[19px] font-bold leading-tight', tone === 'crimson' ? 'text-crimsonText' : 'text-ink')}>
        {value}
      </dd>
      {note && <dd className="truncate text-[12px] text-dim">{note}</dd>}
    </div>
  );
}

export function TeamEventCard({
  event,
  performance,
  place,
  awards,
  teamNumber,
  season,
  locale,
  lang,
  defaultOpen = false,
  badge,
  accent,
  seasonBest,
  teamName,
  t,
}: {
  event: TeamEventMatches;
  performance: TeamEventPerformance | null;
  /** Where it was held, carried from the event summary the page already has. */
  place?: { city: string | null; state: string | null; country: string | null } | null;
  /** Награды этой команды на этом турнире. */
  awards: TeamAward[];
  teamNumber: number;
  season: number;
  locale: string;
  lang: Lang;
  /** Раскрытым открывается только последний турнир. */
  defaultOpen?: boolean;
  /** Пометка в шапке -- например «последний турнир». */
  badge?: string;
  /** Подсветка рамки: ею отмечается идущий сейчас турнир. */
  accent?: 'flare';
  /** Лучшее за сезон -- показывается в разборе, под итогами турнира. */
  seasonBest?: SeasonBest | null;
  /** Имя команды -- для шапки разбора, который носят за пределы сайта. */
  teamName?: string | null;
  t: Dict;
}) {
  const where = placeLine(place?.city, place?.state, place?.country);
  const placeIso = countryCode(place?.country ?? null);

  const quals = event.played.filter((view) => view.match.level === 'qualification');
  const playoffs = event.played.filter((view) => view.match.level !== 'qualification');

  /**
   * Матчи, которые еще не сыграны.
   *
   * Появляются в тот момент, когда организаторы публикуют расписание, и до первого
   * матча это единственное, что карточка может показать: ни ранга, ни счета еще нет.
   * Порядок -- по времени, а где его не опубликовали -- по номеру матча.
   */
  const upcoming = [...event.upcoming].sort(
    (a, b) =>
      (a.match.scheduledAt ?? '').localeCompare(b.match.scheduledAt ?? '') ||
      a.match.matchNumber - b.match.matchNumber,
  );
  const next = upcoming[0] ?? null;
  const nextWhen = matchClock(next?.match.scheduledAt ?? null);

  const qualRecord = tally(quals);
  const playoffRecord = tally(playoffs);

  /**
   * Сезон -- это несколько турниров, и каждый разворачивается в таблицу на
   * двадцать строк. Пока открыты были все сразу, страница уезжала на несколько
   * экранов вниз ещё до того, как человек решил, какой турнир ему нужен.
   * Поэтому шапка с итогами видна всегда, а таблица матчей -- по клику; сам
   * собой раскрыт последний турнир, тот, ради которого чаще всего и заходят.
   */
  const [open, setOpen] = useState(defaultOpen || (event.played.length === 0 && upcoming.length > 0));

  // Открываем на той фазе, которую команда действительно играла.
  const [phase, setPhase] = useState<Phase>(
    quals.length > 0 ? 'qual' : upcoming.length > 0 ? 'schedule' : 'playoff',
  );

  const date = event.startDate
    ? new Date(`${event.startDate}T00:00:00Z`).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;

  /** Клик по вкладке и раскрывает карточку, и выбирает фазу. */
  const pick = (next: Phase) => {
    setPhase(next);
    setOpen(true);
  };

  const head = (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <LocaleLink
          href={`/${event.season}/events/${event.eventCode}`}
          className="min-w-0 truncate text-[15px] font-bold text-crimsonText transition hover:underline"
        >
          {event.eventName}
        </LocaleLink>
        <span className="flex items-center gap-2">
          {badge && (
            <span className="rounded-lg border border-crimson/40 bg-crimson/10 px-2 py-0.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-crimsonText">
              {badge}
            </span>
          )}
          <WeekBadge season={event.season} start={event.startDate} title={t.nav.week} />
          <span className="nums text-[13px] text-dim">{date}</span>
        </span>
      </div>

      {/* Where it was. A season of event names tells you nothing about whether
          the team travelled; the line under each name does. */}
      {where && (
        <p className="-mt-1.5 flex items-center gap-1.5 text-[13px] text-dim">
          {placeIso && <Flag code={placeIso} title={place?.country ?? ''} size="sm" />}
          <span className="min-w-0 truncate">{where}</span>
        </p>
      )}

      {/* Следующий матч -- виден сразу, не разворачивая карточку: на турнире
          с телефона спрашивают ровно это. */}
      {next && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-crimson/35 bg-crimson/10 px-2.5 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-crimsonText">{t.event.nextUp}</span>
          <span className="nums text-[14px] font-bold text-ink">{shortMatchLabel(next.match)}</span>
          {nextWhen && (
            <span className="nums text-[14px] font-bold text-crimsonText">
              {nextWhen.time}
              <span className="ml-1 text-[11.5px] font-semibold text-dim">{nextWhen.day}</span>
            </span>
          )}
          {next.match.field && <span className="text-[12.5px] text-muted">{next.match.field}</span>}
          <span
            className={cx(
              'ml-auto rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em]',
              next.alliance === 'red'
                ? 'bg-allianceRed/15 text-allianceRed'
                : 'bg-allianceBlue/15 text-allianceBlue',
            )}
          >
            {next.alliance === 'red' ? t.event.redAlliance.split(' ')[0] : t.event.blueAlliance.split(' ')[0]}
            {' '}
            {next.station}
          </span>
        </div>
      )}

      {/* Итог турнира в четырёх числах.
          Раньше они стояли только у последнего турнира, собранные прямо на
          странице профиля, -- и две карточки про одно и то же выглядели
          по-разному. Теперь это часть карточки, и её рисуют все. */}
      {/* До первого матча все четыре числа -- прочерки, и полоса из прочерков
          только оттесняет расписание вниз. */}
      {event.played.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-hairline pt-2.5 sm:grid-cols-4">
          <Cell
            label={t.event.finalRank}
            value={performance?.rank ? String(performance.rank) : '--'}
            note={event.teamsAtEvent ? fill(t.event.ofTeamsAtEvent, { total: event.teamsAtEvent }) : null}
            tone="crimson"
          />
          <Cell label={t.common.record} value={line(qualRecord)} note={t.common.quals} />
          <Cell label="RP" value={performance ? fmt(performance.rankingPoints, 2) : '--'} />
          <Cell
            label={t.event.playoffFinish}
            value={playoffs.length > 0 ? line(playoffRecord) : '--'}
            note={playoffs.length > 0 ? t.predict.tabPlayoff : null}
          />
        </dl>
      )}
    </>
  );

  return (
    <Panel bodyClassName="space-y-3" accent={accent}>
      {head}

      {/* Полоса результатов рисует пустые клетки и OPR 0, пока ни одного матча не
          сыграно, -- до первого матча ее нет. */}
      {event.played.length > 0 && (
        <EventPerformance
          played={event.played}
          rank={performance?.rank ?? null}
          teamsAtEvent={event.teamsAtEvent}
          opr={performance?.opr ?? null}
          autoOpr={performance?.autoOpr ?? null}
          teleOpr={performance?.teleOpr ?? null}
          t={t}
        />
      )}

      {/* Награды -- главный итог турнира, и он виден, не разворачивая карточку. */}
      {awards.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {awards.map((award) => (
            <AwardChip key={`${award.name}-${award.placement}`} award={award} lang={lang} />
          ))}
        </div>
      )}

      {(event.played.length > 0 || upcoming.length > 0) && (
        <div className="border-t border-hairline pt-3">
          {/* One phase at a time: qualification and the bracket are different
              competitions, and stacking both tables made the card very tall. */}
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {quals.length > 0 && (
              <PhaseTab
                label={t.predict.tabQual}
                active={open && phase === 'qual'}
                onPick={() => pick('qual')}
              />
            )}
            {playoffs.length > 0 && (
              <PhaseTab
                label={t.predict.tabPlayoff}
                active={open && phase === 'playoff'}
                onPick={() => pick('playoff')}
              />
            )}
            {upcoming.length > 0 && (
              <PhaseTab
                label={`${t.tabs.schedule} (${upcoming.length})`}
                active={open && phase === 'schedule'}
                onPick={() => pick('schedule')}
              />
            )}
            {event.played.length > 0 && (
              <PhaseTab
                label={t.event.tabRecap}
                active={open && phase === 'recap'}
                onPick={() => pick('recap')}
              />
            )}

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              title={open ? t.event.collapseEvent : t.event.expandEvent}
              className="ml-auto grid h-[30px] w-8 shrink-0 place-items-center rounded-lg border border-hairline bg-panel2 text-dim transition hover:border-crimson/50 hover:text-ink active:scale-90"
            >
              {/* Галочка рисуется, а не набирается знаком: у ⌄ и ⌃ своя
                  высота в шрифте, и в кнопке они сидели то низко, то косо. */}
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                width={14}
                height={14}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={cx('transition-transform', open && 'rotate-180')}
              >
                <path d="M5 9l7 7 7-7" />
              </svg>
              <span className="sr-only">{open ? t.event.collapseEvent : t.event.expandEvent}</span>
            </button>
          </div>

          {open &&
            (phase === 'recap' ? (
              <EventRecap
                performance={performance}
                played={event.played}
                teamsAtEvent={event.teamsAtEvent}
                season={season}
                code={event.eventCode}
                teamNumber={teamNumber}
                teamName={teamName}
                country={place?.country ?? null}
                state={place?.state ?? null}
                eventName={event.eventName}
                eventStart={event.startDate}
                eventDate={date}
                eventPlace={where || null}
                awards={awards}
                lang={lang}
                seasonBest={seasonBest}
                fieldOpr={event.fieldOpr}
                t={t}
              />
            ) : phase === 'schedule' ? (
              <ScheduleTable views={upcoming} teamNumber={teamNumber} season={season} t={t} />
            ) : (
              <MatchTable
                views={phase === 'playoff' ? playoffs : quals}
                teamNumber={teamNumber}
                season={season}
                code={event.eventCode}
                t={t}
              />
            ))}
        </div>
      )}
    </Panel>
  );
}

/** Награда одной строкой: иконка, название, место -- в форме наградной ленты
 * (вымпел с заострённым низом), как настоящие банеры наград на ftc-events.firstinspires.org.
 * Цвет кодирует тип: альянсные награды -- синий, Inspire -- золотой, остальные -- серые. */
function AwardChip({ award, lang }: { award: TeamAward; lang: Lang }) {
  const role = allianceRole(award.name, award.placement);
  const meta = awardMeta(award.name);
  const place = placementLabel(award.name, award.placement);
  const isWin = role?.code.startsWith('W');
  const isInspire = /inspire/i.test(award.name);

  return (
    <span
      className={cx(
        'flex max-w-full items-center gap-1.5 px-2.5 pb-[7px] pt-1.5 text-[13px] font-semibold',
        isWin ? 'bg-[#3b82f6] text-void' : isInspire ? 'bg-gold text-void' : 'bg-panel2 text-muted',
      )}
      style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }}
    >
      <span aria-hidden>{role ? '\u{1F3C6}' : meta.icon}</span>
      {/* role.label уже содержит место в альянсе («Альянс-победитель --
          капитан»), и дописывать seat рядом значило повторить его дважды. */}
      <span className="min-w-0 truncate">
        {role ? role.label[lang] : meta.label}
        {place && <span className="ml-1 opacity-70">{place}</span>}
      </span>
    </span>
  );
}

/** Наша сторона матча и сторона соперника -- по месту команды в альянсе. */
function ourSide(view: TeamMatchView) {
  return view.alliance === 'red' ? view.match.red : view.match.blue;
}

function theirSide(view: TeamMatchView) {
  return view.alliance === 'red' ? view.match.blue : view.match.red;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Счёт без штрафов, если провайдер его дал, иначе обычный. */
function npOf(side: ReturnType<typeof ourSide>): number | null {
  return side.totalNoPenalty ?? side.total;
}

/**
 * Полоса результатов: одна клетка -- один матч, в том порядке, в каком играли.
 *
 * Это самый быстрый ответ на «как шёл турнир»: шесть зелёных подряд или
 * чередование видно, не читая ни одной цифры.
 */
/**
 * Цвета карточки.
 *
 * Числами, а не токенами темы: карточка светлая всегда, потому что её носят
 * за пределы сайта -- в переписку, в сторис, на печать. Переворачиваться
 * вместе с интерфейсом ей незачем.
 */
/**
 * Цвета разбора -- из темы сайта, а не свои.
 *
 * Светлая карточка была взята из картинки, которую уносят в ленту и в
 * переписку: там светлое читается везде. На самой странице она светила
 * белым прямоугольником посреди тёмной страницы, и глаз цеплялся за неё
 * раньше, чем за цифры. Картинка осталась светлой -- она для того и
 * сделана, -- а экранный разбор теперь живёт в теме сайта и меняется
 * вместе с ней.
 *
 * Значения -- через переменные темы, а не числами: иначе светлая тема
 * получила бы тёмную карточку.
 */
const CARD = {
  page: 'rgb(var(--c-void))',
  block: 'rgb(var(--c-panel))',
  edge: 'rgb(var(--c-hairline))',
  ink: 'rgb(var(--c-ink))',
  muted: 'rgb(var(--c-muted))',
  faint: 'rgb(var(--c-dim))',
  // Захардкожен, а не через --c-crimson: тот -- приглушённый сине-серый,
  // фирменный для остального сайта, а цифры разбора нарочно горят
  // огненно-красным, как в тёмном макете.
  accent: '#ff2a1f',
  red: '#ff2a1f',
  gold: 'rgb(var(--c-gold))',
  win: 'rgb(var(--c-live))',
  loss: 'rgb(var(--c-loss))',
  tie: 'rgb(var(--c-hairline))',
} as const;

/** Подпись показателя: мелкая, в разрядку, приглушённая. */
function Cap({ children }: { children: ReactNode }) {
  return (
    <span
      className="block text-[10px] font-bold uppercase leading-tight tracking-[0.13em]"
      style={{ color: CARD.muted }}
    >
      {children}
    </span>
  );
}

/**
 * Полоса результатов: одна клетка -- один матч, в порядке игры.
 *
 * Самый быстрый ответ на «как шёл турнир»: шесть зелёных подряд или
 * чередование видно, не читая ни одной цифры.
 */
function ResultStrip({ views }: { views: TeamMatchView[] }) {
  if (views.length === 0) return null;

  return (
    <div className="flex gap-1">
      {views.map((view) => (
        <span
          key={view.match.key}
          title={`${view.match.label}: ${view.ourScore ?? '--'} : ${view.theirScore ?? '--'}`}
          className="flex h-[22px] min-w-0 flex-1 items-center justify-center rounded-[4px] text-[11.5px] font-extrabold text-white"
          style={{
            background:
              view.outcome === 'win'
                ? CARD.win
                : view.outcome === 'loss'
                  ? CARD.loss
                  : CARD.tie,
          }}
        >
          {view.outcome === 'win' ? 'W' : view.outcome === 'loss' ? 'L' : 'T'}
        </span>
      ))}
    </div>
  );
}

/** Крупное число под подписью. */
function Big({ value, label, sub }: { value: string; label: string; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <Cap>{label}</Cap>
      <span className="nums block text-[28px] font-extrabold leading-none" style={{ color: CARD.accent }}>
        {value}
      </span>
      {sub && <span className="mt-0.5 block text-[11.5px]" style={{ color: CARD.muted }}>{sub}</span>}
    </div>
  );
}

/** Подпись и число в строку -- мелкие показатели рядом с крупным. */
function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5 leading-tight">
      <span className="text-[11px]" style={{ color: CARD.muted }}>
        {label}
      </span>
      <span className="nums text-[13px] font-bold" style={{ color: CARD.ink }}>
        {value}
      </span>
    </div>
  );
}

/** Белый блок внутри карточки: заголовок слева, итог справа. */
function RecapBlock({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="rounded-xl border p-2.5 sm:p-3"
      style={{ background: CARD.block, borderColor: CARD.edge }}
    >
      <header className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Cap>{title}</Cap>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Лучший матч фазы: счёт без штрафов крупно, расклад -- рядом. */
function BestMatch({
  view,
  label,
  season,
  code,
  t,
}: {
  view: TeamMatchView;
  label: string;
  season: number;
  code: string;
  t: Dict;
}) {
  const side = ourSide(view);
  const other = theirSide(view);

  return (
    <div
      className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t pt-2"
      style={{ borderColor: CARD.edge }}
    >
      <Cap>{label}</Cap>
      <LocaleLink
        href={`/${season}/events/${code}/matches/${encodeURIComponent(view.match.key)}`}
        prefetch={false}
        className="nums text-[12.5px] font-bold hover:underline"
        style={{ color: CARD.muted }}
      >
        {view.match.label}
      </LocaleLink>
      <span className="nums text-[23px] font-extrabold leading-none" style={{ color: CARD.accent }}>
        {npOf(side) ?? '--'}
      </span>
      <span className="nums text-[11.5px]" style={{ color: CARD.muted }}>
        {side.auto !== null ? `${t.event.auto} ${side.auto}` : ''}
        {side.teleop !== null ? ` · ${t.event.teleop} ${side.teleop}` : ''}
      </span>
      <span className="nums ml-auto text-[11.5px]" style={{ color: CARD.muted }}>
        {side.total ?? '--'} : {other.total ?? '--'}
      </span>
    </div>
  );
}

/**
 * Столбец таблицы «лучшее за сезон»: место среди команд одного охвата
 * (мир / страна / регион), со счётом участников над ним и чертой слева --
 * так колонки читаются как ряд, а не как случайный список чисел.
 */
function RankCol({ label, total, rank }: { label: string; total: number | null; rank: number | null }) {
  return (
    <div className="min-w-0 border-l pl-3 text-center" style={{ borderColor: CARD.edge }}>
      <span
        className="text-[11.5px] font-bold uppercase tracking-[0.1em]"
        style={{ color: CARD.muted }}
      >
        {label}
        {total !== null && (
          <span className="nums ml-1 normal-case tracking-normal" style={{ color: CARD.faint }}>
            {total}
          </span>
        )}
      </span>
      <span className="nums mt-1.5 block text-[26px] font-extrabold leading-none" style={{ color: CARD.ink }}>
        {rank ? `#${rank}` : '--'}
      </span>
    </div>
  );
}

/**
 * Разбор турнира -- то, что открывается на вкладке «Анализ».
 *
 * Устроен так же, как карточка, которую отдаёт «Скачать PNG»: заголовок с
 * командой и турниром, блок квалификации, блок плей-офф, награды и лучшее за
 * сезон. На экране и в картинке одно и то же -- иначе присланный в чат файл
 * не совпадал бы с тем, на что человек смотрел.
 *
 * Все числа -- пересчёт сыгранных матчей и того, что опубликовал провайдер.
 * Ничего не предсказывается.
 */
function EventRecap({
  performance,
  played,
  teamsAtEvent,
  season,
  code,
  teamNumber,
  teamName,
  country,
  state,
  eventName,
  eventStart,
  eventDate,
  eventPlace,
  awards,
  lang,
  seasonBest,
  fieldOpr,
  t,
}: {
  performance: TeamEventPerformance | null;
  played: TeamMatchView[];
  teamsAtEvent: number | null;
  season: number;
  code: string;
  teamNumber: number;
  teamName?: string | null;
  country?: string | null;
  state?: string | null;
  eventName: string;
  /** Сырая дата старта -- по ней считается неделя сезона, `eventDate` уже отформатирован для показа. */
  eventStart?: string | null;
  eventDate: string | null;
  eventPlace: string | null;
  awards: TeamAward[];
  lang: Lang;
  seasonBest?: SeasonBest | null;
  /** npOPR участников турнира -- поле, с которым сравниваются соперники. */
  fieldOpr?: Record<number, number>;
  t: Dict;
}) {
  const quals = played.filter((view) => view.match.level === 'qualification');
  const playoffs = played.filter((view) => view.match.level !== 'qualification');

  const qualRecord = tally(quals);
  const playoffRecord = tally(playoffs);

  const avgQual = mean(quals.map((view) => view.ourScore).filter((v): v is number => v !== null));
  const avgPlayoff = mean(playoffs.map((view) => view.ourScore).filter((v): v is number => v !== null));

  /**
   * Средние RP за матч -- то число, по которому и строится таблица турнира.
   *
   * Берётся из официального рейтинга как есть. `sortOrder1` у FIRST это уже
   * среднее за матч, а не сумма: у команды 32728 в Астане там стоит 1.8333
   * при шести матчах. Раньше здесь делили его ещё раз на число матчей, и на
   * карточке выходило 0.31 -- цифра, которой нет нигде, ни в таблице
   * турнира, ни у кого ещё.
   *
   * Вклад каждого матча из `/scores` -- не то же самое: там своя шкала, и
   * усреднять её вместо официальной значит снова расходиться с таблицей. Он
   * остаётся запасным путём на случай, когда рейтинга нет вовсе.
   */
  const impacts = quals.map((view) => view.rankingImpact).filter((v): v is number => v !== null);
  const rpPerMatch =
    performance && performance.rankingPoints > 0
      ? performance.rankingPoints
      : impacts.length > 0
        ? mean(impacts)
        : null;

  const best = (views: TeamMatchView[]) =>
    views
      .filter((view) => view.ourScore !== null)
      .sort((a, b) => (npOf(ourSide(b)) ?? 0) - (npOf(ourSide(a)) ?? 0))[0] ?? null;

  const bestQual = best(quals);
  const bestPlayoff = best(playoffs);

  /**
   * Во сколько раз альянс в плей-офф выдаёт больше, чем команда набирала одна
   * в квалификации. Больше единицы -- альянс сыгрался.
   */
  const synergy = avgQual !== null && avgPlayoff !== null && avgQual > 0 ? avgPlayoff / avgQual : null;

  /** Партнёры по плей-офф, в порядке первого совместного матча. */
  const partners = new Map<number, string | null>();
  for (const view of playoffs) {
    for (const number of view.partners) {
      if (!partners.has(number)) {
        partners.set(
          number,
          view.match.participants.find((entry) => entry.teamNumber === number)?.teamName ?? null,
        );
      }
    }
  }

  const rankText = performance?.rank
    ? `${performance.rank}${teamsAtEvent ? `/${teamsAtEvent}` : ''}`
    : '--';

  /**
   * Место по npOPR среди участников турнира.
   *
   * Само по себе «npOPR 40» не читается: сильно это или слабо, зависит от
   * того, кто ещё приехал. Место отвечает на это сразу и считается здесь же
   * -- npOPR всех участников уже лежит в `fieldOpr`, запрашивать нечего.
   *
   * Оно нарочно стоит рядом с местом по RP: таблица турнира строится по RP,
   * и расхождение между двумя местами -- это и есть разница между «играла
   * сильно» и «повезло с расписанием».
   */
  const oprRankText = (() => {
    const own = performance?.opr;
    if (own === null || own === undefined || !fieldOpr) return null;
    const field = Object.values(fieldOpr).filter((value) => Number.isFinite(value));
    if (field.length === 0) return null;
    const place = field.filter((value) => value > own).length + 1;
    return `#${place} / ${field.length}`;
  })();

  const pct = (record: { wins: number; losses: number; ties: number }) => {
    const total = record.wins + record.losses + record.ties;
    return total > 0 ? `${Math.round((record.wins / total) * 100)}%` : '--';
  };

  const line = (record: { wins: number; losses: number; ties: number }) =>
    `${record.wins}-${record.losses}-${record.ties}`;

  /** Чемпион турнира -- золотая плашка рядом с заголовком плей-офф. */
  const champion = awards.some((award) => allianceRole(award.name, award.placement)?.code === 'WAC'
    || allianceRole(award.name, award.placement)?.code === 'WAP');

  const flag = countryCode(country ?? null);
  const game = seasonInfo(season);

  /**
   * С кем команда играла в квалификации -- относительно поля турнира.
   *
   * Берётся npOPR каждого, кто стоял напротив, и сравнивается со средним
   * npOPR всех участников. Выше поля -- жребий тяжёлый, ниже -- лёгкий.
   *
   * Сравнивать соперников с самой командой нельзя: у сильной команды
   * соперники всегда слабее её, и любое расписание выходило бы лёгким. Это
   * мерило превосходства, а не жребия, и на QUANT оно давало «слабые» там,
   * где команда играла с верхушкой турнира.
   *
   * Порог -- восемь процентов: внутри него разница меньше, чем разброс
   * самого npOPR за шесть матчей.
   */
  const fieldValues = Object.values(fieldOpr ?? {});
  const fieldAvg = fieldValues.length > 1 ? mean(fieldValues) : null;

  const oprOf = (number: number) => fieldOpr?.[number];
  const facedOpr = mean(
    quals.flatMap((view) => view.opponents).map(oprOf).filter((v): v is number => typeof v === 'number'),
  );
  const helpedOpr = mean(
    quals.flatMap((view) => view.partners).map(oprOf).filter((v): v is number => typeof v === 'number'),
  );

  /**
   * Жребий -- это не только соперники, но и партнёры.
   *
   * Расписание составляется случайно, поэтому в среднем партнёры и
   * соперники одинаково сильны. Перекос в любую сторону и есть везение
   * или невезение: сильные напротив и слабые рядом -- тяжёлый жребий, даже
   * если сами соперники не лучше поля.
   *
   * Разница берётся в долях от среднего npOPR турнира, иначе один и тот же
   * перекос значил бы разное на сильном и на слабом турнире.
   */
  const schedule =
    facedOpr !== null && helpedOpr !== null && fieldAvg !== null && fieldAvg > 0
      ? (() => {
          // Через те же --c-live/--c-loss, что и W/L-полоска -- раньше была
          // отдельная пара захардкоженных hex на каждое состояние.
          const tilt = (facedOpr - helpedOpr) / fieldAvg;
          if (tilt >= 0.08) return { word: t.event.schedTough, bg: 'rgb(var(--c-loss) / 0.18)', ink: 'rgb(var(--c-loss))' };
          if (tilt <= -0.08) return { word: t.event.schedEasy, bg: 'rgb(var(--c-live) / 0.18)', ink: 'rgb(var(--c-live))' };
          return { word: t.event.schedFair, bg: 'rgb(var(--c-panel2))', ink: 'rgb(var(--c-muted))' };
        })()
      : null;

  return (
    <div className="mx-auto w-full max-w-[44rem] space-y-2.5">
      {/* Та же карточка файлом -- её можно переслать в чат команды. */}
      <div className="flex flex-wrap justify-center gap-1.5">
        <a
          href={`/api/recap/team-event/${season}/${code}/${teamNumber}`}
          target="_blank"
          rel="noreferrer noopener"
          className="rounded-lg bg-crimson px-3 py-1.5 text-[13px] font-bold text-white transition hover:bg-crimson/85 active:scale-[0.97]"
        >
          {t.predict.recapDownload}
        </a>
        <CopyLink
          href={`/api/recap/team-event/${season}/${code}/${teamNumber}`}
          label={t.event.recapShare}
          done={t.event.recapShared}
        />
      </div>

      <div className="rounded-2xl p-2.5 sm:p-3.5" style={{ background: CARD.page, color: CARD.ink }}>
        {/* Кто и где. Без этой строки карточка, вынутая со страницы, не
            отвечает на первый же вопрос -- чья она. */}
        <header className="mb-2.5 flex items-start gap-3">
          <TeamAvatar teamNumber={teamNumber} season={season} size={40} />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="nums text-[27px] font-extrabold leading-none" style={{ color: CARD.accent }}>
                {teamNumber}
              </span>
              {flag && <Flag code={flag} title={country ?? ''} size="sm" />}
              {state && (
                <span className="text-[12.5px] font-bold" style={{ color: CARD.muted }}>
                  {state}
                </span>
              )}
            </div>

            {teamName && (
              <p className="truncate text-[15px] font-bold leading-tight" style={{ color: CARD.ink }}>
                {teamName}
              </p>
            )}
            <p className="truncate text-[13px] leading-tight" style={{ color: CARD.muted }}>
              {eventName}
            </p>
            <p className="flex flex-wrap items-center gap-1 truncate text-[11.5px]" style={{ color: CARD.faint }}>
              <span className="truncate">{[eventDate, eventPlace].filter(Boolean).join(' · ')}</span>
              <WeekBadge season={season} start={eventStart} title={t.nav.week} />
            </p>
          </div>

          {/* Чьё это и про какой сезон. Карточку носят за пределы сайта, и
              подписать её нужно на ней самой, а не рядом: через год по одним
              цифрам не понять, какая это была игра. */}
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 px-2 py-1.5">
              <Mark size={16} />
              <span className="text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-white">
                FTC <span className="text-crimsonText">Analytics</span>
              </span>
            </span>

            {/* eslint-disable-next-line @next/next/no-img-element -- знак лежит
                в public и нужен в своём размере: оптимизатор здесь ничего не
                экономит, а карточку иногда отдают статикой. */}
            <img
              src={game.logo}
              alt={game.game}
              title={`${game.game} ${game.years}`}
              width={76}
              height={40}
              className="h-[34px] w-auto rounded-md sm:h-[40px]"
            />
          </div>
        </header>

        <div className="space-y-2">
          {quals.length > 0 && (
            <RecapBlock
              title={t.predict.tabQual}
              aside={
                <span className="nums text-[13px] font-bold" style={{ color: CARD.ink }}>
                  {line(qualRecord)}
                  <span className="mx-1.5" style={{ color: CARD.faint }}>
                    |
                  </span>
                  {pct(qualRecord)} {t.event.winShort}
                </span>
              }
            >
              <ResultStrip views={quals} />

              {/* Четыре колонки, каждая со своей чертой слева: место в RP,
                  место по OPR, сами показатели OPR, жребий -- так видно, что
                  это четыре разных ответа, а не один блок цифр. */}
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                <div className="min-w-0">
                  <Cap>{t.event.rpRank}</Cap>
                  <span className="nums mt-1.5 block text-[26px] font-extrabold leading-none" style={{ color: CARD.accent }}>
                    {rankText}
                  </span>
                  <div className="mt-1.5 space-y-0.5">
                    <Line label={t.event.avgRp} value={rpPerMatch !== null ? fmt(rpPerMatch, 2) : '--'} />
                    <Line label={t.event.avgTotal} value={avgQual !== null ? fmt(avgQual, 0) : '--'} />
                  </div>
                </div>

                <div className="min-w-0 border-l pl-4" style={{ borderColor: CARD.edge }}>
                  <Cap>{t.event.oprRank}</Cap>
                  <span className="nums mt-1.5 block text-[26px] font-extrabold leading-none" style={{ color: CARD.ink }}>
                    {oprRankText ? oprRankText.replace('#', '').replace(' / ', '/') : '--'}
                  </span>
                </div>

                <div className="min-w-0 border-l pl-4" style={{ borderColor: CARD.edge }}>
                  <div className="space-y-0.5">
                    <Line label="npOPR" value={fmt(performance?.opr ?? null, 0)} />
                    <Line label="auOPR" value={fmt(performance?.autoOpr ?? null, 0)} />
                    <Line label="teOPR" value={fmt(performance?.teleOpr ?? null, 0)} />
                    <Line label={t.event.matches} value={String(quals.length)} />
                  </div>
                </div>

                {schedule && (
                  <div className="min-w-0 border-l pl-4" style={{ borderColor: CARD.edge }}>
                    <Cap>{t.event.schedLabel}</Cap>
                    <span
                      className="mt-1.5 inline-block rounded-full px-2.5 py-1 text-[13px] font-extrabold"
                      style={{ background: schedule.bg, color: schedule.ink }}
                      title={fill(t.event.schedHint, {
                        opp: fmt(facedOpr, 0),
                        own: fmt(helpedOpr, 0),
                      })}
                    >
                      {schedule.word}
                    </span>
                    <span className="nums mt-1 block text-[11.5px]" style={{ color: CARD.muted }}>
                      {fmt(facedOpr, 0)}
                      <span className="mx-1" style={{ color: CARD.faint }}>
                        vs
                      </span>
                      {fmt(helpedOpr, 0)}
                    </span>
                  </div>
                )}
              </div>

              {bestQual && (
                <BestMatch view={bestQual} label={t.event.bestQualMatch} season={season} code={code} t={t} />
              )}
            </RecapBlock>
          )}

          {playoffs.length > 0 && (
            <RecapBlock
              title={t.predict.tabPlayoff}
              aside={
                <span className="flex items-center gap-2">
                  {champion && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                      style={{ background: CARD.gold, color: '#241a02' }}
                    >
                      {t.event.champions}
                    </span>
                  )}
                  <span className="nums text-[13px] font-bold" style={{ color: CARD.ink }}>
                    {line(playoffRecord)}
                  </span>
                </span>
              }
            >
              <ResultStrip views={playoffs} />

              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Big
                  value={fmt(avgPlayoff, 0)}
                  label={t.event.avgTotalPts}
                  sub={`${playoffs.length} · ${t.event.matches}`}
                />
                {synergy !== null && (
                  <div className="min-w-0 border-l pl-4" style={{ borderColor: CARD.edge }}>
                    <Big
                      value={`${fmt(synergy, 2)}×`}
                      label={t.event.synergy}
                      sub={avgQual !== null ? `${t.event.avgTotal} ${fmt(avgQual, 0)}` : null}
                    />
                  </div>
                )}
                {partners.size > 0 && (
                  <div
                    className="col-span-2 min-w-0 border-t pt-3 sm:col-span-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0"
                    style={{ borderColor: CARD.edge }}
                  >
                    <Cap>{t.event.alliancePartners}</Cap>
                    <ul className="mt-0.5 space-y-0.5">
                      {[...partners.entries()].slice(0, 3).map(([number, name]) => (
                        <li key={number} className="flex min-w-0 items-center gap-1.5">
                          <TeamAvatar teamNumber={number} season={season} size={20} />
                          <span className="nums text-[13px] font-bold" style={{ color: CARD.ink }}>
                            {number}
                          </span>
                          <span className="min-w-0 truncate text-[12px]" style={{ color: CARD.muted }}>
                            {name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {bestPlayoff && (
                <BestMatch view={bestPlayoff} label={t.event.eventBest} season={season} code={code} t={t} />
              )}
            </RecapBlock>
          )}

          {awards.length > 0 && (
            <RecapBlock title={t.compare.awards}>
              <ul className="flex flex-wrap items-center gap-1.5">
                {awards.map((award) => (
                  <li key={`${award.name}-${award.placement}`} className="min-w-0">
                    <AwardChip award={award} lang={lang} />
                  </li>
                ))}
              </ul>
            </RecapBlock>
          )}

          {seasonBest && (
            <RecapBlock
              title={t.event.seasonBest}
              aside={
                <span className="text-[11.5px]" style={{ color: CARD.faint }}>
                  {t.event.soFar}
                </span>
              }
            >
              {/* npOPR крупно слева, места -- тремя колонками справа, каждая
                  со своей чертой: так видно, что #9, #1 и #1 -- места одного
                  и того же числа, а не три разных показателя. */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4">
                <div className="min-w-0 pr-3">
                  <span
                    className="nums block text-[30px] font-extrabold leading-none"
                    style={{ color: CARD.accent }}
                  >
                    {fmt(seasonBest.opr, 0)}
                  </span>
                  <Cap>npOPR</Cap>
                </div>
                <RankCol label={t.event.world} total={seasonBest.world.total} rank={seasonBest.world.rank} />
                <RankCol
                  label={seasonBest.country.name ?? t.events.country}
                  total={seasonBest.country.total}
                  rank={seasonBest.country.rank}
                />
                <RankCol
                  label={seasonBest.region.name ?? t.events.stateRegion}
                  total={seasonBest.region.total}
                  rank={seasonBest.region.rank}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 border-t pt-2.5" style={{ borderColor: CARD.edge }}>
                <span className="text-[15px] font-bold" style={{ color: CARD.ink }}>
                  <b className="nums text-[18px]" style={{ color: CARD.accent }}>
                    {fmt(seasonBest.autoOpr, 0)}
                  </b>{' '}
                  <span style={{ color: CARD.muted }}>auOPR</span>
                </span>
                <span className="text-[15px] font-bold" style={{ color: CARD.ink }}>
                  <b className="nums text-[18px]" style={{ color: CARD.accent }}>
                    {fmt(seasonBest.teleOpr, 0)}
                  </b>{' '}
                  <span style={{ color: CARD.muted }}>teOPR</span>
                </span>
                {seasonBest.bestMatch !== null && (
                  <span className="text-[15px] font-bold" style={{ color: CARD.ink }}>
                    <b className="nums text-[18px]" style={{ color: CARD.accent }}>
                      {fmt(seasonBest.bestMatch, 0)}
                    </b>{' '}
                    <span style={{ color: CARD.muted }}>{t.event.highestMatchScore}</span>
                  </span>
                )}
              </div>
            </RecapBlock>
          )}
        </div>

        {/* Подпись внизу -- чтобы вынутая со страницы карточка говорила,
            откуда она. */}
        <p
          className="mt-2.5 text-center text-[11.5px] font-semibold"
          style={{ color: CARD.muted }}
        >
          {t.event.recapFooter}
        </p>
      </div>
    </div>
  );
}

/** «Поделиться»: кладёт ссылку в буфер и подтверждает, что положила. */
function CopyLink({ href, label, done }: { href: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        const url = new URL(href, window.location.origin).toString();
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="rounded-lg border border-hairline bg-panel2 px-3 py-1.5 text-[13px] font-bold text-muted transition hover:border-crimson/50 hover:text-crimsonText active:scale-[0.97]"
    >
      {copied ? done : label}
    </button>
  );
}

function PhaseTab({ label, active, onPick }: { label: string; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={cx(
        'rounded-lg border px-2.5 py-1 text-[13px] font-bold transition sm:text-[13.5px]',
        active
          ? 'border-crimson bg-crimson text-white'
          : 'border-hairline bg-panel2 text-muted hover:border-crimson/50 hover:text-ink',
      )}
    >
      {label}
    </button>
  );
}

/**
 * Короткая подпись матча: «Q5» вместо «Qualification 5».
 *
 * В колонке рядом с двумя карточками альянсов полное название занимало
 * больше места, чем сам счёт. Плей-офф провайдер и так подписывает коротко.
 */
function shortMatchLabel(match: MatchRecord): string {
  return match.level === 'qualification' ? `Q${match.matchNumber}` : match.label;
}

/**
 * Расписание: матчи, которые команде еще предстоит сыграть.
 *
 * Появляется, как только организаторы опубликовали расписание, -- до этого на
 * турнире нечего показывать, кроме списка участников. Колонка матча несет и
 * подпись («Q23»), и время, и поле: на телефоне три отдельные колонки
 * не оставляли места двум альянсам.
 */
function ScheduleTable({
  views,
  teamNumber,
  season,
  t,
}: {
  views: TeamMatchView[];
  teamNumber: number;
  season: number;
  t: Dict;
}) {
  return (
    <div>
      <div className="scroll-thin overflow-auto">
        <table className="w-full table-fixed text-left text-[12.5px] sm:table-auto sm:text-[13.5px]">
          <thead className="text-dim">
            <tr>
              <th className="w-[4.4rem] py-1 pr-2 font-semibold sm:w-auto">{t.event.colMatch}</th>
              <th className="px-0.5 py-1 text-center font-semibold text-allianceRed sm:px-2">
                <span className="sm:hidden">{t.event.redAlliance.split(' ')[0]}</span>
                <span className="hidden sm:inline">{t.event.redAlliance}</span>
              </th>
              <th className="px-0.5 py-1 text-center font-semibold text-allianceBlue sm:px-2">
                <span className="sm:hidden">{t.event.blueAlliance.split(' ')[0]}</span>
                <span className="hidden sm:inline">{t.event.blueAlliance}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {views.map((view, index) => {
              const red = view.match.participants.filter((entry) => entry.alliance === 'red');
              const blue = view.match.participants.filter((entry) => entry.alliance === 'blue');
              const when = matchClock(view.match.scheduledAt);

              return (
                <tr key={view.match.key} className="align-top">
                  <td className="whitespace-nowrap py-1.5 pr-2 align-middle">
                    <span className="nums block font-bold text-ink">{shortMatchLabel(view.match)}</span>

                    {/* Время -- главное, что ищут в расписании, поэтому оно
                        читается ярче поля и даты. */}
                    {when ? (
                      <span className="nums mt-0.5 block font-bold text-crimsonText">{when.time}</span>
                    ) : (
                      <span className="mt-0.5 block text-[11.5px] text-dim">{t.tabs.noDataYet}</span>
                    )}
                    <span className="nums block text-[11px] text-dim">
                      {when?.day}
                      {view.match.field ? ` · ${view.match.field}` : ''}
                    </span>

                    {/* Первая строка -- тот самый матч, ради которого в
                        расписание и заходят. */}
                    {index === 0 && (
                      <span className="mt-1 inline-block rounded border border-crimson/40 bg-crimson/10 px-1 py-px text-[9.5px] font-bold uppercase tracking-[0.08em] text-crimsonText">
                        {t.event.nextUp}
                      </span>
                    )}
                  </td>

                  <td className="px-0.5 py-1.5 sm:px-2">
                    <Alliance teams={red} alliance="red" won={false} ours={teamNumber} season={season} />
                  </td>
                  <td className="px-0.5 py-1.5 sm:px-2">
                    <Alliance teams={blue} alliance="blue" won={false} ours={teamNumber} season={season} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11.5px] leading-snug text-dim">{t.event.scheduleHint}</p>
    </div>
  );
}

function MatchTable({
  views,
  teamNumber,
  season,
  code,
  t,
}: {
  views: TeamMatchView[];
  teamNumber: number;
  season: number;
  code: string;
  t: Dict;
}) {
  return (
    <div>
      <div className="scroll-thin overflow-auto">
        {/* На телефоне ширины колонок задаёт разметка, а не содержимое:
            иначе длинное название команды растягивало ячейку альянса по
            min-content, таблица становилась шире карточки (368 против 326),
            и `truncate` у названия никогда не срабатывал. */}
        <table className="w-full table-fixed text-left text-[12.5px] sm:table-auto sm:text-[13.5px]">
          <thead className="text-dim">
            <tr>
              <th className="w-[3.7rem] py-1 pr-2 font-semibold sm:w-auto">{t.event.colMatch}</th>
              {/* На телефоне -- одно слово: «Red alliance» и «Blue alliance»
                  вместе шире, чем сами карточки под ними, и правый заголовок
                  обрезался по краю экрана. */}
              <th className="px-0.5 py-1 text-center font-semibold text-allianceRed sm:px-2">
                <span className="sm:hidden">{t.event.redAlliance.split(' ')[0]}</span>
                <span className="hidden sm:inline">{t.event.redAlliance}</span>
              </th>
              <th className="px-0.5 py-1 text-center font-semibold text-allianceBlue sm:px-2">
                <span className="sm:hidden">{t.event.blueAlliance.split(' ')[0]}</span>
                <span className="hidden sm:inline">{t.event.blueAlliance}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {views.map((view) => {
              const red = view.match.participants.filter((entry) => entry.alliance === 'red');
              const blue = view.match.participants.filter((entry) => entry.alliance === 'blue');
              const redScore = view.match.red.total;
              const blueScore = view.match.blue.total;
              const redWon = redScore !== null && blueScore !== null && redScore > blueScore;
              const blueWon = redScore !== null && blueScore !== null && blueScore > redScore;

              return (
                <tr key={view.match.key} className="align-top">
                  {/* Подпись матча и оба счёта -- одной колонкой.
                      Счёт стоял отдельной колонкой, и на телефоне на две
                      карточки альянсов оставалась половина экрана. */}
                  <td className="whitespace-nowrap py-1.5 pr-2 align-middle">
                    <MatchScoreDialog
                      season={season}
                      code={code}
                      matchKey={view.match.key}
                      labels={matchDialogLabels(t)}
                      title={t.event.breakdownTitle}
                      className={cx(
                        'nums block font-bold underline-offset-4 transition hover:underline',
                        view.outcome === 'win'
                          ? 'text-live'
                          : view.outcome === 'loss'
                            ? 'text-magma'
                            : 'text-ink',
                      )}
                    >
                      {shortMatchLabel(view.match)}
                      <span className="ml-1">
                        {view.outcome === 'win' ? '✓' : view.outcome === 'loss' ? '✗' : ''}
                      </span>
                    </MatchScoreDialog>

                    <MatchScoreDialog
                      season={season}
                      code={code}
                      matchKey={view.match.key}
                      labels={matchDialogLabels(t)}
                      title={t.event.breakdownTitle}
                      className="nums mt-1 flex w-[3.1rem] flex-col gap-0.5 text-[12px] font-bold sm:w-[3.4rem] sm:text-[12.5px]"
                    >
                      <span className="rounded bg-allianceRed/15 px-1.5 py-0.5 text-allianceRed">
                        {redScore ?? '--'}
                      </span>
                      <span className="rounded bg-allianceBlue/15 px-1.5 py-0.5 text-allianceBlue">
                        {blueScore ?? '--'}
                      </span>
                    </MatchScoreDialog>

                    {/* Сколько этот матч дал команде в таблице. По счёту этого
                        не видно: победа -- три очка плюс бонусы за задачи игры. */}
                    {typeof view.rankingImpact === 'number' && (
                      <span className="nums mt-1 block text-[11px] font-bold text-dim">
                        +{view.rankingImpact} RP
                      </span>
                    )}
                  </td>

                  <td className="px-0.5 py-1.5 sm:px-2">
                    <Alliance teams={red} alliance="red" won={redWon} ours={teamNumber} season={season} />
                  </td>
                  <td className="px-0.5 py-1.5 sm:px-2">
                    <Alliance teams={blue} alliance="blue" won={blueWon} ours={teamNumber} season={season} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Alliance({
  teams,
  alliance,
  won,
  ours,
  season,
}: {
  teams: { teamNumber: number; teamName: string | null; country: string | null; station: number }[];
  alliance: 'red' | 'blue';
  won: boolean;
  ours: number;
  season: number;
}) {
  return (
    /* На телефоне команды одна под другой, на широком экране -- в ряд.
       В ряд две карточки альянсов не помещались в телефон: заголовок
       «Blue alliance» обрезался, а названия превращались в «Cel...».
       Столбиком же на компьютере карточки вырастали вдвое и половина
       строки оставалась пустой. */
    <div
      className={cx(
        'flex flex-col gap-1 rounded-lg border p-1 sm:flex-row sm:flex-wrap sm:gap-1.5',
        allianceBlockClass(alliance, won),
      )}
    >
      {teams.map((team) => (
        <LocaleLink
          key={`${team.teamNumber}-${team.station}`}
          href={`/${season}/teams/${team.teamNumber}`}
          className={cx(
            'flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 transition sm:flex-1',
            allianceHoverClass(won),
            // The team whose page this is should be findable at a glance; on a
            // filled block a crimson ring disappears, so it turns white there.
            team.teamNumber === ours && (won ? 'ring-1 ring-white/70' : 'ring-1 ring-crimson/50'),
          )}
        >
          <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
          <span className="min-w-0">
            <span className={cx('nums flex items-center gap-1 text-[13px] font-bold', allianceNumberClass(alliance, won))}>
              {countryCode(team.country) && (
                <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
              )}
              {team.teamNumber}
            </span>
            {team.teamName && (
              <span className={cx('block truncate text-[12.5px]', allianceNameClass(won))}>{team.teamName}</span>
            )}
          </span>
        </LocaleLink>
      ))}
    </div>
  );
}
