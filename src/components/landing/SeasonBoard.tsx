import { LocaleLink } from '@/components/LocaleLink';
import type { LandingEvent, LandingOverview } from '@/lib/landing';
import type { Dict } from '@/lib/i18n';
import { StatusBadge } from '../StatusBadge';
import { Flag } from '../Flag';
import { countryCode } from '@/lib/flags';
import { Panel } from '../ui';

type T = Dict['landing'];

/**
 * What is running, what just finished and what is next. The landing page shows
 * this before anyone types a team number.
 */

function date(iso: string | null): string {
  if (!iso) return '--';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function EventRow({ event, t }: { event: LandingEvent; t: T }) {
  const labels = { live: t.live, upcoming: t.upcomingTag, completed: t.done };

  return (
    <div className="border-b border-hairline">
      {/* The whole row is the link: a clickable row with a non-clickable half
          is the most common navigation annoyance in a list like this. */}
      <LocaleLink
        href={`/${event.season}/events/${event.code}`}
        className="row-link flex flex-wrap items-center gap-x-2 gap-y-0 px-2.5 py-1 leading-tight sm:gap-x-3 sm:gap-y-1 sm:px-3 sm:py-2.5"
      >
        <StatusBadge status={event.state} labels={labels} />
        {countryCode(event.country) && <Flag code={countryCode(event.country)!} title={event.country ?? ''} />}
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink sm:text-[14px]" title={event.name}>
          {event.name}
        </span>
        <span className="nums shrink-0 text-[12.5px] text-muted sm:text-[13px]">{date(event.start)}</span>
        <span className="w-full truncate text-[9.5px] text-dim sm:w-auto sm:text-[13px]">{event.place ?? event.code}</span>
      </LocaleLink>

      {/* Only while it is actually running, and only when the organisers
          published a broadcast -- there is no stream to guess at. */}
      {event.state === 'live' && event.stream && (
        <a
          href={event.stream}
          target="_blank"
          rel="noreferrer noopener"
          className="mx-3 mb-2.5 inline-flex items-center gap-1.5 rounded-lg border border-crimson/40 bg-crimson/10 px-2.5 py-1 text-[13px] font-bold uppercase tracking-[0.1em] text-crimsonText transition hover:bg-crimson/20"
        >
          <span aria-hidden>{'▶'}</span>
          {t.watchLive}
        </a>
      )}
    </div>
  );
}

/**
 * Высота колонки.
 *
 * Три списка на главной раньше росли вниз каждый сам по себе: «недавние» на
 * шесть строк, «идущие сейчас» на одну, и страница расползалась на пол-экрана
 * ещё до рейтинга. Теперь у всех трёх одна высота, а что не влезло --
 * прокручивается внутри колонки.
 *
 * Высота задана в строках, а не в пикселях наугад: шесть строк видно целиком,
 * седьмая подрезана снизу, и по этому краю сразу понятно, что список длиннее.
 */
const COLUMN = [
  'thin-scroll',
  // На широком экране три колонки стоят рядом и прокручиваются внутри себя.
  'sm:h-[332px] sm:overflow-y-auto sm:overscroll-contain',
  /**
   * На телефоне -- ничего этого.
   *
   * Там колонки стоят одна под другой, и три окна с собственной прокруткой
   * занимали весь экран: палец почти всегда попадал в список турниров, и
   * вместо страницы листался он. Вместо прокрутки -- первые пять строк, а
   * остальное за ссылкой «все» в шапке колонки.
   */
  '[&_li:nth-child(n+6)]:hidden sm:[&_li:nth-child(n+6)]:list-item',
].join(' ');

/** Ссылка на полный список -- в шапке колонки, а не строкой в конце. */
function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <LocaleLink
      href={href}
      className="text-[12px] font-bold uppercase tracking-[0.1em] text-dim transition hover:text-crimsonText sm:text-[12.5px]"
    >
      {label} {'→'}
    </LocaleLink>
  );
}

export function EventsBoard({ data, t }: { data: LandingOverview; t: T }) {
  // На телефоне в колонке видно пять строк: когда идет больше, остальные
  // доступны по ссылке в шапке -- как у соседних колонок.
  const hasLive = data.liveEvents.length > 0;

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:gap-4 lg:grid-cols-3">
      <Panel
        title={hasLive ? `${t.liveEvents} (${data.liveEvents.length})` : t.liveEvents}
        accent={hasLive ? 'flare' : undefined}
        action={hasLive ? <SeeAll href="/events?tab=live" label={t.seeAllShort} /> : undefined}
        bodyClassName={`p-0 ${COLUMN}`}
      >
        {hasLive ? (
          <ul className="[&>li:last-child>div]:border-b-0">
            {data.liveEvents.map((event) => (
              <li key={event.code}>
                <EventRow event={event} t={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-[13.5px] leading-relaxed text-muted">{t.noLiveEvents}</p>
        )}
      </Panel>

      <Panel
        title={`${t.recentResults} (${data.recentEvents.length})`}
        action={<SeeAll href="/events?tab=recent" label={t.seeAllShort} />}
        bodyClassName={`p-0 ${COLUMN}`}
      >
        {data.recentEvents.length ? (
          <ul className="[&>li:last-child>div]:border-b-0">
            {data.recentEvents.map((event) => (
              <li key={event.code}>
                <EventRow event={event} t={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-[13.5px] text-muted">{t.noCompleted}</p>
        )}
      </Panel>

      <Panel
        title={`${t.upcoming} (${data.upcomingEvents.length})`}
        action={<SeeAll href="/events?tab=upcoming" label={t.seeAllShort} />}
        bodyClassName={`p-0 ${COLUMN}`}
      >
        {data.upcomingEvents.length ? (
          <ul className="[&>li:last-child>div]:border-b-0">
            {data.upcomingEvents.map((event) => (
              <li key={event.code}>
                <EventRow event={event} t={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-[13.5px] text-muted">{t.nothingScheduled}</p>
        )}
      </Panel>
    </div>
  );
}
