import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { config } from '@/lib/config';
import { getWatchlist, setWatchlist, WATCHLIST_LIMIT } from '@/lib/persistence';
import { getShellContext } from '@/lib/prefs.server';
import { databaseLive } from '@/lib/db';
import { WATCHLIST_COOKIE, parseWatchlist } from '@/lib/watchlist';
import { EVENTS_COOKIE, parseEvents } from '@/lib/eventWatch';
import { loadSeasonEvents } from '@/lib/eventList';
import { FollowEventButton } from '@/components/FollowEventButton';
import { getTeamPage, type PlayoffResult, type TeamPage } from '@/lib/team';
import { seasonLabel } from '@/lib/seasons';
import { fill, ordinalLabel, type Dict, type Lang, isLang } from '@/lib/i18n';
import { allianceRole, awardMeta, placementLabel } from '@/lib/awards';
import { countryCode } from '@/lib/flags';
import { Flag } from '@/components/Flag';
import { TeamAvatar } from '@/components/TeamAvatar';
import { PageHeader } from '@/components/PageHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { AddEventForm, AddTeamForm, RemoveTeamButton } from '@/components/WatchlistControls';
import { Badge, Panel, cx, fmt, recordText } from '@/components/ui';
import { placeLine } from '@/lib/regions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Team Hub' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ season?: string }>;
}

/**
 * Team Hub -- the watchlist.
 *
 * A public profile answers "who is this team"; this page answers "how are the
 * teams I care about doing", for several at once. That is the thing a profile
 * cannot do however many times you open it, and it is what earns the Hub its
 * own sidebar entry.
 *
 * The list is stored against the anonymous browser session, since this build
 * has no sign-in.
 */
export default async function HubPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);

  // Живость, а не настроенность: настроенная, но лежащая база держит список только в cookie.
  const storage = await databaseLive();
  const jar = await cookies();
  const session = jar.get('ftc_session')?.value;

  /**
   * The database is the better home for the list, but it is optional here, so
   * the browser's own copy is read whenever the database has nothing: without
   * that, every follow on a deployment with no database was written to the
   * cookie and then ignored by this page.
   */
  const stored = storage ? await getWatchlist(session) : [];
  const followed = stored.length > 0 ? stored : parseWatchlist(jar.get(WATCHLIST_COOKIE)?.value);

  /**
   * A first visit seeds the list with the team this instance is configured for,
   * and persists it where it can. Merely displaying it without storing it meant
   * that following a second team silently replaced the one already on screen.
   */
  let teams = followed;
  if (teams.length === 0) {
    teams = storage && session ? await setWatchlist(session, [config.defaultTeam]) : [config.defaultTeam];
    if (teams.length === 0) teams = [config.defaultTeam];
  }

  const pages = (
    await Promise.all(
      teams.map(async (number) => {
        try {
          return await getTeamPage(number, season);
        } catch {
          return null;
        }
      }),
    )
  ).filter((entry): entry is TeamPage => entry !== null);

  /**
   * Отмеченные турниры -- из куки, и только те, что есть в этом сезоне.
   *
   * Кода достаточно, чтобы поставить ссылку, но не чтобы показать название и
   * даты; список сезона всё равно лежит в кэше -- он нужен каждой странице
   * турниров.
   */
  const savedCodes = parseEvents(jar.get(EVENTS_COOKIE)?.value);
  const savedEvents =
    savedCodes.length > 0
      ? await loadSeasonEvents(season)
          .then((all) => all.filter((entry) => savedCodes.includes(entry.code.toUpperCase())))
          .catch(() => [])
      : [];

  const statusLabels = { live: t.landing.live, upcoming: t.landing.upcomingTag, completed: t.landing.done };
  const liveCount = pages.filter((entry) => entry.standing?.live).length;

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={
          <>
            <Badge tone="flare">{t.hub.badge}</Badge>
            <Badge tone="scarlet">{seasonLabel(season)}</Badge>
            {liveCount > 0 && <StatusBadge status="live" labels={statusLabels} />}
          </>
        }
        title={t.nav.hub}
        subtitle={t.hub.subtitle}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {pages.length === 0 ? (
            <Panel>
              <EmptyState icon={'⭐'} title={t.hub.noTeam} hint={t.hub.followHint} />
            </Panel>
          ) : (
            pages.map((entry) => (
              <WatchedTeam key={entry.profile.number} page={entry} t={t} season={season} lang={lang} />
            ))
          )}
        </div>

        <div className="space-y-4">
          <Panel title={t.hub.followTitle} bodyClassName="space-y-3">
            <p className="text-[13.5px] leading-relaxed text-muted">{t.hub.followHint}</p>
            <AddTeamForm t={t} full={teams.length >= WATCHLIST_LIMIT} season={season} />
            {/* The form works either way; only where the list is kept differs,
                and that is worth saying plainly. */}
            {!storage && (
              <p className="rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[13.5px] leading-relaxed text-dim">
                {t.hub.noStorage}
              </p>
            )}

            {teams.length > 0 && (
              <ul className="space-y-1 border-t border-hairline pt-3">
                {teams.map((team) => {
                  const name = pages.find((entry) => entry.profile.number === team)?.profile.name;
                  return (
                    <li key={team} className="flex items-center gap-2">
                      <LocaleLink
                        href={`/${season}/teams/${team}`}
                        className="nums min-w-0 flex-1 truncate text-[13.5px] text-muted transition hover:text-crimsonText"
                      >
                        {team}
                        {name ? ` — ${name}` : ''}
                      </LocaleLink>
                      <RemoveTeamButton team={team} label={t.hub.removeButton} />
                    </li>
                  );
                })}
              </ul>
            )}

            {storage && <p className="text-[13px] leading-relaxed text-dim">{t.hub.noAuthNote}</p>}
          </Panel>

          <Panel title={t.hub.eventsTitle} bodyClassName="space-y-3">
            <p className="text-[13.5px] leading-relaxed text-muted">{t.hub.eventsHint}</p>

            <AddEventForm t={t} season={season} />

            {savedEvents.length === 0 ? (
              <p className="rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[13.5px] text-dim">
                {t.hub.noEvents}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {savedEvents.map((entry) => (
                  <li key={entry.code} className="flex items-center gap-2">
                    <FollowEventButton
                      code={entry.code}
                      following
                      followLabel={t.hub.followEvent}
                      followingLabel={t.hub.followingEvent}
                      failedLabel={t.hub.saveFailed}
                      compact
                    />
                    <LocaleLink
                      href={`/${season}/events/${entry.code}`}
                      className="min-w-0 flex-1 truncate text-[13.5px] text-muted transition hover:text-crimsonText"
                    >
                      {entry.name}
                    </LocaleLink>
                    <span className="nums shrink-0 text-[12.5px] text-dim">
                      {entry.start ? shortDate(entry.start, lang) : entry.code}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </main>
  );
}

/** One followed team: where it stands now and what it plays next. */
function WatchedTeam({ page, t, season, lang }: { page: TeamPage; t: Dict; season: number; lang: Lang }) {
  const { profile, standing, analytics, awards } = page;
  const statusLabels = { live: t.landing.live, upcoming: t.landing.upcomingTag, completed: t.landing.done };
  const next = standing?.upcoming[0] ?? null;

  // Awards arrive newest first, so the head of the list is the latest one.
  const latestAward = awards[0] ?? null;
  const awardRole = latestAward ? allianceRole(latestAward.name, latestAward.placement) : null;
  const awardPlace = latestAward ? placementLabel(latestAward.name, latestAward.placement) : null;
  const awardMetaInfo = latestAward ? awardMeta(latestAward.name) : null;

  const where = placeLine(profile.city, profile.state, profile.country);

  return (
    <Panel
      bodyClassName="space-y-3"
      className={cx(standing?.live && 'ring-1 ring-flare/30')}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <LocaleLink
            href={`/${season}/teams/${profile.number}`}
            className="flex flex-wrap items-center gap-2 transition hover:text-crimsonText"
          >
            <TeamAvatar teamNumber={profile.number} season={season} size={32} />
            <span className="nums text-lg font-bold text-ink">{profile.number}</span>
            <span className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink">
              {countryCode(profile.country) && (
                <Flag code={countryCode(profile.country)!} title={profile.country ?? ''} />
              )}
              <span className="truncate">{profile.name}</span>
            </span>
          </LocaleLink>
          <p className="truncate text-[13px] text-dim">{where || t.header.locationUnknown}</p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          {standing && <StatusBadge status={standing.live ? 'live' : 'completed'} labels={statusLabels} />}
          {/* Unfollowing belongs on the card itself: the small list beside it
              was the only way out, and nobody looked there for it. */}
          <RemoveTeamButton team={profile.number} label={t.hub.removeButton} />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hairline pt-2.5">
        <div className="min-w-0">
          <div className="label">{t.header.worldRank}</div>
          <div className="nums text-[15px] font-bold text-crimsonText">
            {analytics.worldRank ? `#${analytics.worldRank}` : '--'}
            {analytics.worldRank && analytics.rankedTeams ? (
              <span className="ml-1 text-[13px] font-medium text-dim">
                {t.header.ofTeams} {analytics.rankedTeams.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')}
              </span>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="label">{t.hub.lastAward}</div>
          {latestAward && awardMetaInfo ? (
            <LocaleLink
              href={`/${latestAward.season}/events/${latestAward.eventCode}`}
              className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[14px] transition hover:text-crimsonText"
            >
              <span aria-hidden>{awardMetaInfo.icon}</span>
              <span className="font-semibold text-ink">
                {awardRole ? awardRole.label[lang] : awardMetaInfo.label}
              </span>
              {awardPlace && <Badge tone="scarlet">{awardPlace}</Badge>}
              <span className="nums min-w-0 truncate text-[13px] text-dim">
                {latestAward.eventName ?? latestAward.eventCode} · {latestAward.season}
              </span>
            </LocaleLink>
          ) : (
            <div className="text-[14px] text-dim">{t.hub.noAwards}</div>
          )}
        </div>
      </div>

      {standing ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <LocaleLink
              href={`/${standing.event.season}/events/${standing.event.code}`}
              className="min-w-0 truncate text-[14px] text-muted transition hover:text-crimsonText"
            >
              {standing.event.name}
            </LocaleLink>
            {/* Out-of-season fallback: label it rather than let it pass for
                an event of the selected season. */}
            {standing.event.season !== season && (
              <Badge tone="scarlet">{fill(t.event.fromOtherSeason, { season: seasonLabel(standing.event.season) })}</Badge>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-hairline pt-2.5 sm:grid-cols-4">
            <Figure
              label={standing.live ? t.common.rank : t.event.finalRank}
              value={ordinalLabel(standing.rank, lang)}
              tone="crimson"
            />
            <Figure label={t.common.record} value={recordText(standing.record)} />
            <Figure label="RP" value={fmt(standing.rankingPoints, 2)} />
            <Figure label={t.event.playoffFinish} value={playoffText(standing.playoffResult, t)} />
          </div>

          {next && (
            <LocaleLink
              href={`/${standing.event.season}/events/${standing.event.code}/matches/${encodeURIComponent(next.match.key)}`}
              className="row-link nums flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-sky/25 bg-sky/[0.06] px-3 py-2 text-[13.5px]"
            >
              <span className="label text-sky">{t.event.upcomingMatches}</span>
              <span className="font-semibold text-ink">{next.match.label}</span>
              <span className={cx(next.alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>
                {[profile.number, ...next.partners].join(' + ')}
              </span>
              <span className="mr-4 min-w-0 flex-1 truncate text-muted">vs {next.opponents.join(' + ') || '--'}</span>
            </LocaleLink>
          )}
        </>
      ) : (
        <p className="text-[13.5px] text-dim">{t.competitions.empty}</p>
      )}
    </Panel>
  );
}


/** Playoff finish in the reader's language. */
function playoffText(result: PlayoffResult | null, t: Dict): string {
  if (!result) return '--';
  if (result.kind === 'record') return fill(t.event.playoffRecord, { wins: result.wins, losses: result.losses });
  return result.kind === 'winner' ? t.event.playoffWinner : t.event.playoffFinalist;
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'crimson' }) {
  return (
    <div className="min-w-0">
      <div className="label">{label}</div>
      <div className={cx('nums truncate text-[15px] font-bold', tone === 'crimson' ? 'text-crimsonText' : 'text-ink')}>
        {value}
      </div>
    </div>
  );
}

/** Дата турнира одной короткой строкой -- для списка избранного. */
function shortDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
