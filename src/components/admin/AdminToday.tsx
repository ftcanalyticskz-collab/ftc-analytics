import { loadSeasonEvents, type SeasonEvent } from '@/lib/eventList';
import { readAdminData } from '@/lib/adminStore';
import type { Dict } from '@/lib/i18n';
import { LocaleLink } from '@/components/LocaleLink';
import { Panel } from '@/components/ui';

/** Насколько вперёд смотрит список: турнир дальше недели править ещё рано. */
const AHEAD_DAYS = 7;

/**
 * Чьи турниры идут первыми.
 *
 * За неделю по миру набирается под сорок турниров, и свой тонет в середине
 * списка, хотя правят здесь почти всегда именно его.
 *
 * shortcut: страна зашита, как и номер своей команды в config.defaultTeam;
 * вынести в настройку, когда админку заведёт кто-то не из Казахстана.
 */
const HOME = 'Kazakhstan';

/** Сколько строк показывать: остальное открывается по коду. */
const LIMIT = 20;

function dayAfter(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Диапазон дат турнира: один день пишется одним числом, а не дважды. */
function dates(event: SeasonEvent): string {
  const short = (iso: string) => iso.slice(8, 10) + '.' + iso.slice(5, 7);
  if (!event.start) return '';
  const end = event.end ?? event.start;
  return end === event.start ? short(event.start) : `${short(event.start)} — ${short(end)}`;
}

/** Идущие сверху, свои следом, остальные в порядке дат. */
function rank(event: SeasonEvent): number {
  if (event.activity === 'live') return 0;
  return event.country === HOME ? 1 : 2;
}

function place(event: SeasonEvent): string {
  return [event.city, event.country].filter(Boolean).join(', ');
}

/**
 * Что править прямо сейчас.
 *
 * Прежде админка начиналась с пустого поля под код турнира -- а код в день
 * соревнований надо было вспомнить или найти на другой странице. Здесь уже
 * стоят идущие и ближайшие турниры, каждый ссылкой на свою правку, и видно,
 * что для них уже задано.
 *
 * Список берётся из того же кэша сезона, что и страница турниров, поэтому он
 * не стоит ни одного лишнего запроса к провайдеру.
 */
export async function AdminToday({ season, t }: { season: number; t: Dict }) {
  const [events, admin] = await Promise.all([loadSeasonEvents(season), readAdminData()]);
  const horizon = dayAfter(AHEAD_DAYS);

  const rows = events
    .filter((event) => event.activity === 'live' || (!!event.start && event.start <= horizon && event.activity === 'upcoming'))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, LIMIT);

  return (
    <Panel
      title={t.admin.todayTitle}
      action={
        /* Оба раздела только для админа, и в общем меню их больше нет:
           заходят в них отсюда. */
        <span className="flex flex-wrap gap-x-3 gap-y-1">
          <LocaleLink href={`/${season}/today`} className="text-[12.5px] text-crimsonText transition hover:underline">
            {t.today.title} {'→'}
          </LocaleLink>
          <LocaleLink href={`/${season}/stories`} className="text-[12.5px] text-crimsonText transition hover:underline">
            {t.stories.title} {'→'}
          </LocaleLink>
        </span>
      }
      bodyClassName="space-y-1.5"
    >
      {rows.length === 0 ? (
        <p className="text-[13px] text-dim">{t.admin.todayEmpty}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((event) => {
            const override = admin.events[event.code.toUpperCase()] ?? {};
            const cards = Object.values(override.cards ?? {}).reduce((sum, list) => sum + list.length, 0);

            return (
              <li key={event.code}>
                <LocaleLink
                  href={`/admin?event=${event.code}`}
                  className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg border border-hairline bg-panel2 px-3 py-2 transition hover:border-crimson/50"
                >
                  <span className="font-mono text-[13px] font-bold text-ink">{event.code}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{event.name}</span>
                  {event.activity === 'live' && (
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-crimsonText">
                      {t.today.tabLive}
                    </span>
                  )}
                  <span className="text-[12px] text-dim">{dates(event)}</span>
                  <span className="w-full text-[12px] text-dim">
                    {place(event)}
                    {(override.stream || event.stream) && ` · ${t.admin.streamOn}`}
                    {cards > 0 && ` · ${t.admin.cardsTitle}: ${cards}`}
                  </span>
                </LocaleLink>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[12px] text-dim">{t.admin.todayHint}</p>
    </Panel>
  );
}
