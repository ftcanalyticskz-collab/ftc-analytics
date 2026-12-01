import { LocaleLink } from '@/components/LocaleLink';
import { Flag } from '@/components/Flag';
import { TeamAvatar } from '@/components/TeamAvatar';
import { Badge, cx } from '@/components/ui';
import { countryCode } from '@/lib/flags';
import { eventTypeLabel } from '@/lib/eventTypes';
import { fill, type Dict } from '@/lib/i18n';
import type { FeedItem, FeedKind, FeedTeam } from '@/lib/feed';

/**
 * Одна запись ленты FTC Today.
 *
 * Держится на одном правиле: шапка у всех записей одинаковая, а
 * содержимое -- своё. Шапка -- это вид
 * события, название турнира, место и дата; по ней в длинной ленте скользят
 * взглядом, и она обязана стоять на одном и том же месте. Ниже уже начинается
 * то, что отличает итоги турнира от рекорда и от роста региона.
 *
 * Фраза собирается здесь, а не в движке ленты: движок отдаёт разобранные поля,
 * словарь даёт слова, и лента существует на обоих языках сайта.
 */

/** Что за событие, одним словом и одним цветом. */
const TONE: Record<FeedKind, 'neutral' | 'gold' | 'cyan' | 'scarlet' | 'plasma' | 'flare'> = {
  eventLive: 'flare',
  eventRecap: 'gold',
  topScore: 'scarlet',
  recordBroken: 'scarlet',
  recordStanding: 'neutral',
  rankLeader: 'scarlet',
  regionGrowth: 'cyan',
  teamGrowth: 'cyan',
  upcoming: 'neutral',
};

function titleOf(item: FeedItem, t: Dict): string {
  const map: Record<FeedKind, string> = {
    eventLive: t.today.liveTitle,
    eventRecap: t.today.recapTitle,
    topScore: t.today.topScoreTitle,
    recordBroken: t.today.recordBrokenTitle,
    recordStanding: t.today.recordStandingTitle,
    rankLeader: t.today.rankLeaderTitle,
    regionGrowth: t.today.regionGrowthTitle,
    teamGrowth: t.today.teamGrowthTitle,
    upcoming: t.today.upcomingTitle,
  };
  return map[item.kind];
}

/**
 * Пояснение под шапкой.
 *
 * Null там, где его нет: строка турнира уже говорит всё, что известно, и
 * подпись вида «турнир состоялся» под заголовком «Турнир завершён» -- это
 * заполнение места, а не сведения.
 */
function bodyOf(item: FeedItem, t: Dict): string | null {
  switch (item.kind) {
    case 'recordBroken':
      return item.value !== null && item.previous !== null
        ? fill(t.today.recordGain, { value: item.value, gain: item.value - item.previous })
        : item.value !== null
          ? fill(t.today.recordValue, { value: item.value })
          : null;

    case 'recordStanding':
      return item.value !== null ? fill(t.today.recordValue, { value: item.value }) : null;

    case 'topScore':
      return item.value !== null
        ? fill(t.today.topScoreBody, { value: item.value, opponent: item.previous ?? '--' })
        : null;

    case 'rankLeader': {
      const previous = item.teams.find((team) => team.role === 'previous');
      return previous ? fill(t.today.rankLeaderBody, { previous: previous.number }) : null;
    }

    case 'regionGrowth':
      return item.value !== null && item.previous !== null
        ? fill(t.today.regionGrowthBody, {
            gain: item.value - item.previous,
            before: item.previous,
            after: item.value,
          })
        : null;

    case 'teamGrowth':
      return item.value !== null ? fill(t.today.teamGrowthBody, { count: item.value }) : null;

    default:
      return null;
  }
}

/** Подпись рекорда: та же, что на странице рекордов, а не вторая её версия. */
function recordLabel(item: FeedItem, t: Dict): string | null {
  if (item.kind !== 'recordBroken' && item.kind !== 'recordStanding') return null;
  const kinds = t.records.kinds as Record<string, string | undefined>;
  return (item.detail && kinds[item.detail]) || null;
}

function formatDate(iso: string, locale: string): string {
  // Дата приходит днём без времени; разбор как UTC не даёт ей уехать на сутки
  // в часовых поясах западнее Гринвича.
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Диапазон дат турнира: «21–22 нояб.», а не «21 нояб. – 22 нояб.».
 *
 * Турнир идёт два дня, и повторять месяц дважды в строке длиной в пятнадцать
 * знаков незачем -- особенно на телефоне, где эта строка и так переносится.
 */
function formatRange(start: string | null, end: string | null, locale: string): string {
  if (!start) return '';
  if (!end || end === start) return formatDate(start, locale);

  const from = new Date(`${start}T00:00:00Z`);
  const to = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return formatDate(start, locale);

  if (from.getUTCMonth() === to.getUTCMonth() && from.getUTCFullYear() === to.getUTCFullYear()) {
    return `${from.getUTCDate()}–${formatDate(end, locale)}`;
  }
  return `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
}

/** Команда плашкой: номер, название и роль, если она есть. */
function TeamChip({ team, t, tone }: { team: FeedTeam; t: Dict; tone: 'gold' | 'plain' }) {
  const captain = team.role === 'WAC' || team.role === 'FAC';
  const named = team.role && !['WAC', 'FAC', 'WAP', 'FAP', 'previous'].includes(team.role);

  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12.5px]',
        tone === 'gold' ? 'border-gold/40 bg-gold/10 text-gold' : 'border-hairline bg-panel2 text-muted',
      )}
    >
      <TeamAvatar teamNumber={team.number} size={20} />
      <span className="nums font-bold text-ink">{team.number}</span>
      {team.name && <span className="max-w-[10rem] truncate">{team.name}</span>}
      {captain && (
        <span className="shrink-0 text-[11px] uppercase tracking-[0.1em]">{t.today.captainWord}</span>
      )}
      {named && <span className="shrink-0 text-[11.5px] text-dim">{team.role}</span>}
    </span>
  );
}

/** Блок «Альянс-победитель» / «Альянс-финалист» с составом. */
function AllianceBlock({
  label,
  teams,
  gold,
  t,
}: {
  label: string;
  teams: FeedTeam[];
  gold: boolean;
  t: Dict;
}) {
  if (teams.length === 0) return null;

  return (
    <div className="min-w-0 flex-1">
      <p
        className={cx(
          'mb-1 text-[11px] font-bold uppercase tracking-[0.12em]',
          gold ? 'text-gold' : 'text-dim',
        )}
      >
        {label}
      </p>
      <ul className="flex flex-wrap gap-1">
        {teams.map((team) => (
          <li key={team.number} className="min-w-0">
            <TeamChip team={team} t={t} tone={gold ? 'gold' : 'plain'} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FeedCard({ item, t, locale }: { item: FeedItem; t: Dict; locale: string }) {
  const body = bodyOf(item, t);
  const label = recordLabel(item, t);
  const code = countryCode(item.country ?? item.event?.country);
  const place = [item.event?.city, item.event?.country].filter(Boolean).join(', ');
  const recap = item.recap;

  /** Шапка карточки: вид, турнир, место. Она же -- ссылка. */
  const head = (
    <>
      {/* 1 -- вид события, тип турнира и дата. Дата справа: в длинной ленте
          по ней скользят взглядом вдоль одного края. */}
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="flex min-w-0 items-center gap-2">
          {item.bucket === 'live' && <span className="live-dot" aria-hidden />}
          <Badge tone={TONE[item.kind]}>{titleOf(item, t)}</Badge>
          {item.event?.type && (
            <span className="min-w-0 truncate text-[12px] text-dim">{eventTypeLabel(item.event.type)}</span>
          )}
          {label && <span className="text-[12.5px] text-dim">{label}</span>}
        </span>
        <time dateTime={item.at} className="nums shrink-0 text-[12.5px] text-dim">
          {item.kind === 'eventRecap' || item.kind === 'upcoming' || item.kind === 'eventLive'
            ? formatRange(item.event?.start ?? item.at, item.event?.end ?? null, locale)
            : formatDate(item.at, locale)}
        </time>
      </header>

      {/* 2 -- о каком турнире речь. Для записей без турнира -- регион. */}
      {(item.event || item.detail) && (
        <h3 className="mt-1.5 text-[14.5px] font-semibold leading-snug text-ink sm:text-[15px]">
          {item.event ? item.event.name : item.detail}
        </h3>
      )}

      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted">
        {code && (
          <span className="inline-flex items-center gap-1.5">
            <Flag code={code} title={item.country ?? item.event?.country ?? ''} size="sm" />
            {place}
          </span>
        )}
        {/* Сколько команд играло: сто восемьдесят очков на турнире из
            двенадцати команд и из сорока -- разные числа, и без размера
            турнира результат не с чем соотнести. */}
        {recap?.teamCount ? (
          <span className="nums text-dim">
            {recap.teamCount} {t.today.teamsWord}
          </span>
        ) : null}
      </p>

      {body && <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>}
    </>
  );

  return (
    <article
      className={cx(
        'panel flex h-full flex-col p-2.5 transition sm:p-3',
        item.bucket === 'live' && 'ring-1 ring-live/30',
        item.href && 'hover:border-crimson/40',
      )}
    >
      {item.href ? (
        <LocaleLink href={item.href} className="block" aria-label={titleOf(item, t)}>
          {head}
        </LocaleLink>
      ) : (
        head
      )}

      {/* 3 -- итоги турнира лежат под кнопкой.
          Развёрнутыми они делали карточку в четыре раза выше соседней, и ряд
          растягивался по самой длинной: рядом с турниром на семнадцать наград
          стоял пустой прямоугольник. Лента читается как список того, что
          случилось, а состав альянсов нужен не всем и не сразу.

          `details` вместо своего переключателя намеренно: он открывается без
          JavaScript, умеет Ctrl+F по закрытому тексту и не делает карточку
          клиентским компонентом ради одной кнопки. */}
      {recap && (
        <details className="group/det mt-2 border-t border-hairline pt-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-dim transition hover:text-ink [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden
              className="inline-block transition-transform group-open/det:rotate-90"
            >
              {'›'}
            </span>
            {t.today.details}
            {recap.judged.length > 0 && (
              <span className="nums font-normal normal-case tracking-normal text-dim">
                {recap.judged.length + recap.winners.length + recap.finalists.length + (recap.inspire ? 1 : 0)}
              </span>
            )}
          </summary>

          <div className="mt-2 space-y-2.5">
            {(recap.winners.length > 0 || recap.finalists.length > 0) && (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-4">
                <AllianceBlock label={t.today.winnerTitle} teams={recap.winners} gold t={t} />
                <AllianceBlock label={t.today.finalistTitle} teams={recap.finalists} gold={false} t={t} />
              </div>
            )}

            {recap.inspire && (
              <div className="border-t border-hairline pt-2.5">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-gold">
                  {t.today.inspireTitle}
                </p>
                <TeamChip team={recap.inspire} t={t} tone="gold" />
              </div>
            )}

            {recap.judged.length > 0 && (
              <div className="border-t border-hairline pt-2.5">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-dim">
                  {t.today.awardTitle}
                  {/* Число рядом с подписью, а не вместо списка: показаны
                      первые шесть, и без него не видно, что их двенадцать. */}
                  <span className="nums ml-1.5 font-normal normal-case tracking-normal">
                    {recap.judged.length}
                  </span>
                </p>
                <ul className="flex flex-wrap gap-1">
                  {recap.judged.slice(0, 6).map((team) => (
                    <li key={`${team.number}:${team.role ?? ''}`} className="min-w-0">
                      <TeamChip team={team} t={t} tone="plain" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}

      {/* 4 -- команды записей, у которых нет разбора итогов. */}
      {!recap && item.teams.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {item.teams
            .filter((team) => team.role !== 'previous')
            .map((team) => (
              <li key={`${team.number}:${team.role ?? ''}`} className="min-w-0">
                <TeamChip team={team} t={t} tone="plain" />
              </li>
            ))}
        </ul>
      )}
    </article>
  );
}
