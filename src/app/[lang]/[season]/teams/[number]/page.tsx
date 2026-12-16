import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTeamPage, type PlayoffResult, type RecordWhere } from '@/lib/team';
import type { MetricStanding } from '@/lib/seasonStore';
import { metricStandings } from '@/lib/seasonStore';
import { getRegionStanding, type RankMetric } from '@/lib/regionRank';
import { countryCode as isoFor } from '@/lib/flags';
import { TeamRankBlock } from '@/components/TeamRankBlock';
import { TeamEventCard } from '@/components/TeamEventCard';
import { allianceRole, awardMeta, placementLabel } from '@/lib/awards';
import { countryCode } from '@/lib/flags';
import { Flag } from '@/components/Flag';
import { TeamAvatar } from '@/components/TeamAvatar';
import { classifyLink, linkHandle } from '@/lib/links';
import { getTeamSocial, instagramUrl } from '@/lib/social';
import { hasRealLogo } from '@/lib/teamLogo';
import { getTeamEvolution } from '@/lib/evolution';
import { TeamEvolution } from '@/components/TeamEvolution';
import { ProfileControls } from '@/components/ProfileControls';
import { evolutionLabels, recapLabels } from '@/lib/matchDialog';
import { FollowButton } from '@/components/FollowButton';
import { ReportProblem } from '@/components/ReportProblem';
import { config } from '@/lib/config';
import { getTeamVideos, videosConfigured, youtubeSearchUrl, youtubeSearches } from '@/lib/videos';
import { MediaHub } from '@/components/MediaHub';
import { AddInstagram } from '@/components/AddInstagram';
import { getShellContext } from '@/lib/prefs.server';
import { seasonInfo, seasonLabel } from '@/lib/seasons';
import { resolveTab, type TabSpec } from '@/lib/tabs';
import { fill, ordinalLabel, type Dict, isLang } from '@/lib/i18n';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { AwardsTimeline } from '@/components/AwardsTimeline';
import { Tabs, TabPanel } from '@/components/Tabs';
import { StatusBadge } from '@/components/StatusBadge';
import { WorldsMark } from '@/components/TeamMarks';
import { eliteGlow, getEliteHistory, isEliteRank } from '@/lib/eliteTeams';
import { getTickets, ALL_REGIONS } from '@/lib/tickets';
import { Badge, Empty, Panel, cx, fmt, pct, recordText, teamTag } from '@/components/ui';
import type { TeamMatchView } from '@/lib/types';
import { LineChart } from '@/components/LineChart';
import { weekOf } from '@/lib/seasonWeeks';

/**
 * 15 секунд, как у страниц турнира и сезона -- не `force-dynamic`.
 *
 * Админская кнопка (`canUpload`) раньше читала куку на сервере здесь через
 * `cookies()`, и это одно вызовом держало самую посещаемую страницу сайта без
 * всякого кэша: каждый визит бил в базу заново ради кнопки, которую видит
 * один человек. Та же кнопка теперь спрашивает `/api/admin` сама
 * (`ReportProblem.tsx`), и странице осталось быть обычной ISR-страницей.
 */
export const revalidate = 15;

interface PageProps {
  params: Promise<{ lang: string; season: string; number: string }>;
  searchParams: Promise<{ season?: string; tab?: string; media?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { number } = await params;
  return { title: `Team ${number}` };
}

/**
 * Public team profile.
 *
 * Split into tabs because the page answers four different questions and nobody
 * scrolls through three screens of tables to reach the one they came for.
 */
export default async function TeamPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam, number } = await params;
  const query = await searchParams;

  /**
   * The media hub is open or it is not, and the URL says which.
   *
   * Keeping it there rather than in component state means a reload keeps it
   * open, the back button closes it, and the link can be shared -- and the
   * videos can be fetched on the server instead of after the page arrives.
   */
  const mediaOpen = query.media === '1';
  const mediaHref = (() => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && key !== 'media' && key !== 'number') next.set(key, value);
    }
    if (!mediaOpen) next.set('media', '1');
    const search = next.toString();
    return search ? `?${search}` : '?';
  })();

  const teamNumber = Number.parseInt(number, 10);
  if (!Number.isFinite(teamNumber)) notFound();

  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const page = await getTeamPage(teamNumber, season);
  if (!page) notFound();

  const { profile, standing, advancement, awards, records, careerEvents, careerRecord, analytics } = page;

  /**
   * Матчи последнего турнира -- те же, что показывает вкладка «Матчи».
   *
   * Берутся по коду турнира из `standing`, а не первым элементом списка:
   * последний турнир может оказаться из прошлого сезона, и тогда первый
   * элемент -- не он.
   */
  const latestMatches =
    standing
      ? page.seasonMatches.find(
          (group) => group.eventCode === standing.event.code && group.season === standing.event.season,
        ) ?? null
      : null;

  /** Остальные турниры сезона -- всё, кроме того, что стоит карточкой выше. */
  const otherEvents = page.seasonMatches.filter(
    (group) => !(latestMatches && group.eventCode === latestMatches.eventCode && group.season === latestMatches.season),
  );

  const latestPerformance =
    standing
      ? careerEvents.find(
          (entry) =>
            entry.summary.code === standing.event.code && entry.summary.season === standing.event.season,
        )?.performance ?? null
      : null;
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const place = [profile.city, profile.state, profile.country].filter(Boolean).join(', ');
  const flag = countryCode(profile.country);
  const link = classifyLink(profile.website);


  // World ranking is season-wide analytics, not an event statistic. It comes
  // with the page payload, so the watchlist and this profile agree.
  const { rankedTeams, worldRank, percentile } = analytics;

  /**
   * Турниры по сезонам, новые сверху.
   *
   * `careerEvents` уже отсортирован от свежего к старому, так что порядок
   * внутри сезона сохраняется сам -- группировка его не трогает.
   */
  const careerSeasons = careerEvents.reduce<{ season: number; events: typeof careerEvents }[]>((groups, entry) => {
    const last = groups[groups.length - 1];
    if (last && last.season === entry.summary.season) last.events.push(entry);
    else groups.push({ season: entry.summary.season, events: [entry] });
    return groups;
  }, []);

  /**
   * NP OPR at every event this season, oldest first -- a snapshot says how
   * strong a team is; this says whether that is still rising. Read straight
   * off `careerEvents`, which already carries npOpr for the viewed season.
   */
  const oprTrend = careerEvents
    .filter((entry) => entry.summary.season === season && entry.performance.opr !== null)
    .slice()
    .sort((a, b) => (a.summary.startDate ?? '').localeCompare(b.summary.startDate ?? ''))
    .map((entry) => {
      const week = weekOf(season, entry.summary.startDate);
      return {
        key: entry.summary.code,
        label: week !== null ? `W${week}` : entry.summary.code,
        value: entry.performance.opr,
        title: entry.summary.name,
      };
    });

  /**
   * Жребий квалификации на каждом турнире сезона, по порядку.
   *
   * Та же величина, что в карточке турнира (`TeamEventCard`), только на
   * уровне всего сезона разом: одна тяжёлая сетка -- случайность, а вот
   * устойчивый перекос из турнира в турнир -- это уже про то, с кем команду
   * сводит жребий регулярно. Читается тем же `LineChart`, что и форма по
   * OPR выше: ноль -- ровно поле, выше -- соперники стабильно сильнее
   * партнёров, ниже -- наоборот.
   */
  const scheduleTrend = careerEvents
    .filter((entry) => entry.summary.season === season && entry.performance.scheduleTilt !== null)
    .slice()
    .sort((a, b) => (a.summary.startDate ?? '').localeCompare(b.summary.startDate ?? ''))
    .map((entry) => {
      const week = weekOf(season, entry.summary.startDate);
      return {
        key: entry.summary.code,
        label: week !== null ? `W${week}` : entry.summary.code,
        value: (entry.performance.scheduleTilt as number) * 100,
        title: entry.summary.name,
      };
    });

  const scheduleAvg = scheduleTrend.length > 0 ? mean(scheduleTrend.map((point) => point.value)) : null;
  const scheduleWord =
    scheduleAvg === null
      ? null
      : scheduleAvg >= 8
        ? t.event.schedTough
        : scheduleAvg <= -8
          ? t.event.schedEasy
          : t.event.schedFair;

  /**
   * Country and region standings, read off each regional ranking. The provider
   * publishes only a worldwide rank per team, so these are looked up and may be
   * absent for a team outside the top of a very large region.
   */
  const iso = isoFor(profile.country);
  const countryRegion = iso === 'US' ? 'UnitedStates' : iso;
  /**
   * Всё, что страница ещё не знает, -- одним заходом.
   *
   * Рейтинги, история по сезонам и видео друг от друга не зависят, а по
   * очереди складывались в лишнюю секунду с лишним на холодной странице:
   * каждая ждала, пока закончится предыдущая, хотя могли идти разом.
   */
  /**
   * Места по стране и по штату не только для npOPR.
   *
   * Таблица «Лучшее за сезон» построена ради сравнения трёх охватов, и пока
   * ранг стоял у одного npOPR, две трети её пустовали: auOPR, teOPR и лучший
   * матч лежали голыми числами. Это тот же расчёт по другой колонке -- один
   * проход по сезонному хранилищу на каждую, и он кэширован.
   */
  const rankIn = (metric: RankMetric, withinState?: string | null) =>
    countryRegion && (withinState === undefined || withinState)
      ? getRegionStanding(season, countryRegion, teamNumber, withinState ?? null, metric)
      : Promise.resolve({ rank: null, total: null });

  const [
    countryStanding,
    regionStanding,
    eliteHistory,
    worldsTickets,
    evolution,
    videos,
    worldMetrics,
    autoCountry,
    autoState,
    teleCountry,
    teleState,
    matchCountry,
    matchState,
  ] = await Promise.all([
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber) : { rank: null, total: null },
    // Штат считается внутри страны -- в США так же, как везде. Код вида
    // «USTX» тут стоял зря: регионы FTC в Техасе зовутся USTXCE, USTXHO и
    // дальше, а «USTX» не существует, и место по штату всегда было пустым.
    countryRegion && profile.state
      ? getRegionStanding(season, countryRegion, teamNumber, profile.state)
      : { rank: null, total: null },
    // Cached per season and already loaded for the Team Rating list, so this
    // costs nothing on a page that follows one.
    getEliteHistory(season),
    // The published roster lags the result: a slot is secured by advancement
    // points the day a team wins, long before Worlds prints a roster.
    getTickets(season, ALL_REGIONS, 'worlds'),
    /**
     * The team's season-by-season history, for the dashboard under the cards.
     * One request for every season, so this costs the same for a rookie as for
     * a team with eight years behind it.
     */
    getTeamEvolution(teamNumber),
    // Videos are a YouTube search, cached; without a key this comes back empty
    // and the header offers the search itself instead.
    getTeamVideos(teamNumber, profile.name),
    // Мировые места по тем же величинам: считаются один раз на сезон на всю
    // таблицу, страница читает из кэша свою строку.
    metricStandings(season, teamNumber),
    rankIn('autoOpr'),
    rankIn('autoOpr', profile.state),
    rankIn('teleOpr'),
    rankIn('teleOpr', profile.state),
    rankIn('npMax'),
    rankIn('npMax', profile.state),
  ]);

  const elite = {
    ...eliteHistory,
    now: {
      ...eliteHistory.now,
      worlds: new Set([
        ...eliteHistory.now.worlds,
        ...worldsTickets.rows.flatMap((row) => (row.teamNumber !== null ? [row.teamNumber] : [])),
      ]),
    },
  };

  /**
   * Social links. FIRST publishes one `website` field and most teams leave it
   * empty, so the community handle list is read as well -- otherwise a profile
   * offers no way to find the team anywhere.
   */
  const social = getTeamSocial(teamNumber);
  const hasLogo = await hasRealLogo(teamNumber).catch(() => false);
  /**
   * Все площадки команды в одном списке -- его показывает Media Hub.
   *
   * Источников два: то, что команда зарегистрировала у FIRST (одно поле
   * `website`, куда кладут что угодно -- сайт, инстаграм, ютуб), и снимок
   * хэндлов. Threads выводится по инстаграмному хэндлу: аккаунты связаны, и
   * другого источника для него нет.
   */
  /**
   * Имя команды в инстаграме, откуда бы оно ни пришло.
   *
   * Оно встречается в двух видах: отдельным полем и как основная ссылка
   * команды. Шапке нужен один ответ, а не две ветки.
   */
  const instagramHandle =
    social.instagram ?? (link?.kind === 'instagram' ? linkHandle(link).replace(/^@/, '') : null);

  const mediaLinks = [
    link
      ? { kind: link.kind, label: link.label, url: link.url, handle: linkHandle(link), icon: link.icon }
      : null,
    social.instagram && link?.kind !== 'instagram'
      ? {
          kind: 'instagram',
          label: 'Instagram',
          url: instagramUrl(social.instagram),
          handle: `@${social.instagram}`,
          icon: '\u{1F4F7}',
        }
      : null,
    social.instagram
      ? {
          kind: 'threads',
          label: 'Threads',
          url: `https://www.threads.net/@${encodeURIComponent(social.instagram)}`,
          handle: `@${social.instagram}`,
          icon: '\u{1F9F5}',
        }
      : null,
    link?.kind !== 'youtube'
      ? {
          kind: 'youtube',
          label: 'YouTube',
          url: youtubeSearchUrl(teamNumber, profile.name),
          handle: null,
          icon: '\u{1F4FA}',
        }
      : null,
  ].filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  // The tab badge counts the whole season, matching what the tab now lists.
  const matchCount = page.seasonMatches.reduce(
    (sum, group) => sum + group.played.length + group.upcoming.length,
    0,
  );

  const seasonPlayed = page.seasonMatches.flatMap((group) => group.played);
  const seasonWins = seasonPlayed.filter((view) => view.outcome === 'win').length;
  const seasonLosses = seasonPlayed.filter((view) => view.outcome === 'loss').length;
  const seasonTies = seasonPlayed.filter((view) => view.outcome === 'tie').length;

  /**
   * Лучшее за сезон -- то же, что стоит в красном блоке шапки, собранное для
   * разбора турнира. Показатель турнира сам по себе ничего не говорит, пока
   * не видно, насколько он близок к тому, на что команда способна.
   */
  const seasonBest = {
    opr: analytics.opr,
    autoOpr: analytics.autoOpr,
    teleOpr: analytics.teleOpr,
    bestMatch: records.highestScore,
    world: { rank: worldRank, total: rankedTeams },
    country: { name: profile.country, rank: countryStanding.rank, total: countryStanding.total },
    region: { name: profile.state, rank: regionStanding.rank, total: regionStanding.total },
    autoRanks: {
      world: worldMetrics.autoOpr.rank,
      country: autoCountry.rank,
      region: autoState.rank,
    },
    teleRanks: {
      world: worldMetrics.teleOpr.rank,
      country: teleCountry.rank,
      region: teleState.rank,
    },
    matchRanks: {
      world: worldMetrics.npMax.rank,
      country: matchCountry.rank,
      region: matchState.rank,
    },
  };

  const tabs: TabSpec[] = [
    { id: 'overview', label: t.tabs.overview },
    { id: 'stats', label: t.tabs.stats },
    { id: 'matches', label: t.tabs.matches, count: matchCount || null },
    { id: 'awards', label: t.tabs.awards, count: awards.length || null },
  ];
  const tab = resolveTab(query.tab, tabs);

  const statusLabels = { live: t.landing.live, upcoming: t.landing.upcomingTag, completed: t.landing.done };

  /**
   * Счёт сезона одной строкой.
   *
   * Стоит рядом с кнопками «YOY» и «Разбор сезона»: это одна мысль --
   * как прошёл сезон и чем его посмотреть, -- и раньше она занимала три
   * полосы вместо одной.
   */
  /**
   * Счёт сезона одной строкой: «2 турнира: 20-1-0, 95.2% побед».
   *
   * Раньше это была карточка в четыре строки -- число турниров, три плашки
   * с победами и поражениями, доля побед и число матчей, каждая со своим
   * фоном. Одной строкой она читается с одного взгляда и встаёт рядом с
   * кнопками, вместо того чтобы занимать собственную полосу.
   */
  /**
   * Турнир, который идёт прямо сейчас.
   *
   * `standing` знает его код и то, что он живой; карточки сортируются по дате
   * начала, а у такого турнира её в сводке может не быть -- и он оказывался
   * последним в списке.
   */
  const liveCode = standing?.live ? standing.event.code : null;
  const seasonEvents = liveCode
    ? [...page.seasonMatches].sort((a, b) =>
        a.eventCode === liveCode ? -1 : b.eventCode === liveCode ? 1 : 0,
      )
    : page.seasonMatches;

  const seasonSummary =
    page.seasonMatches.length > 0 ? (
      <div className="flex h-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-hairline bg-panel px-3 py-2 text-[14px]">
        <span className="nums font-bold text-ink">
          {page.seasonMatches.length} {t.compare.events}:
        </span>
        <span className="nums font-bold">
          <span className="text-emerald">{seasonWins}</span>
          <span className="text-dim">-</span>
          <span className="text-magma">{seasonLosses}</span>
          <span className="text-dim">-</span>
          <span className="text-muted">{seasonTies}</span>
        </span>
        {seasonWins + seasonLosses + seasonTies > 0 && (
          <span className="nums font-bold text-ink">
            {((seasonWins / (seasonWins + seasonLosses + seasonTies)) * 100).toFixed(1)}%{' '}
            <span className="font-semibold text-muted">{t.compare.winRate}</span>
          </span>
        )}
        <span className="nums ml-auto text-[12.5px] text-dim">
          {matchCount} {t.common.matches}
        </span>
      </div>
    ) : null;

  return (
    <main className="px-3 py-5 sm:px-5">
      <Breadcrumbs
        items={[
          { label: t.nav.rating, href: `/${season}/rating?tab=team` },
          { label: `${profile.number} ${profile.name}` },
        ]}
      />

      <section className="mb-3 rounded-2xl border border-hairline bg-panel p-3 sm:mb-4 sm:p-4">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2.5">
          <TeamAvatar teamNumber={profile.number} season={season} size={64} glow />

          {/* Трёхбуквенный код вертикально: он опознаётся быстрее номера и
              занимает ширину одной буквы. */}
          <span
            aria-hidden
            className="order-2 flex flex-col justify-center self-stretch text-[13px] font-extrabold leading-[1.15] tracking-[0.08em] text-crimsonText sm:text-[16px]"
          >
            {teamTag(profile.name, profile.number)
              .split('')
              .map((letter, index) => (
                <span key={`${letter}-${index}`}>{letter}</span>
              ))}
          </span>

          {/* Места: на телефоне -- в первой строке рядом со знаком, на
              широком экране -- справа, после имени. */}
          <div className="order-3 min-w-0 flex-1 sm:order-4 sm:max-w-[26rem] sm:flex-none">
            <TeamRankBlock
              opr={analytics.opr}
              world={{ rank: worldRank, total: rankedTeams }}
              country={countryStanding}
              region={regionStanding}
              countryName={profile.country}
              regionName={profile.state}
              locale={locale}
              t={t}
            />
          </div>

          {/* Имя, город и площадки. */}
          <div className="order-4 w-full min-w-0 sm:order-3 sm:w-auto sm:flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h1 className="text-[19px] font-bold tracking-tight text-ink sm:text-[31px]">
                <span className="nums text-ink [-webkit-text-stroke:0.5px_#ffe3e3]">
                  {profile.number}
                </span>{' '}
                {profile.name}
              </h1>
            </div>

            {/* Бейджи -- своей строкой, под именем: ранг (серый, с акцентом
                цвета бренда) и статус продвижения (золото/зелёное) раньше
                стояли на одной линии с именем и спорили с ним за внимание в
                первую секунду чтения страницы. */}
            <div className="mt-1 flex w-full flex-wrap items-center gap-1.5">
              {standing?.live && <StatusBadge status="live" labels={statusLabels} />}

              {isEliteRank(worldRank) && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-panel2 px-1.5 py-0.5 text-[11.5px] font-bold text-muted sm:text-[14.5px]">
                  <span aria-hidden className="block h-3 w-[3px] rounded-[1px] bg-crimson" />
                  <span className={cx('nums', eliteGlow(worldRank))}>#{worldRank}</span>
                  {worldRank === 1 ? t.nav.glowFirst : worldRank! <= 5 ? t.nav.glowTop5 : t.nav.glowTop10}
                </span>
              )}

              {elite.now.worlds.has(profile.number) ? (
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[11.5px] font-bold text-gold sm:text-[14.5px]"
                  title={t.nav.qualWorlds}
                >
                  <WorldsMark title={t.nav.qualWorlds} size={12} />
                  {t.nav.atWorld}
                </span>
              ) : (
                /* Same globe, quieter tone: "was there last season" is a
                   weaker claim than "is qualified now", same as the mark
                   already draws it on Team Rating's own rows (TeamRecordsTable). */
                elite.previous.worlds.has(profile.number) && (
                  <span
                    className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-panel2 px-1.5 py-0.5 text-[11.5px] font-bold text-dim sm:text-[14.5px]"
                    title={t.nav.qualWorldsLast.replace('{season}', String(elite.previousSeason))}
                  >
                    <WorldsMark
                      tone="past"
                      size={12}
                      title={t.nav.qualWorldsLast.replace('{season}', String(elite.previousSeason))}
                    />
                    {t.nav.atWorldLast.replace('{season}', String(elite.previousSeason))}
                  </span>
                )
              )}

              {/* Продвижение с текущего турнира команды -- отдельно от значка
                  мирового чемпионата: это про конкретный турнир выше, а не про
                  сам чемпионат мира. */}
              {advancement?.advancing && !elite.now.worlds.has(profile.number) && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald/40 bg-emerald/10 px-1.5 py-0.5 text-[11.5px] font-bold text-emerald sm:text-[14.5px]"
                  title={t.nav.advancedTo.replace('{level}', advancement.nextLevel)}
                >
                  {t.nav.advancedTo.replace('{level}', advancement.nextLevel)}
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted sm:text-[16px]">
              <span className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden>{'\u{1F4CD}'}</span>
                <span className="min-w-0 truncate">
                  {[profile.school, place].filter(Boolean).join(' · ')}
                </span>
                {flag && <Flag code={flag} title={profile.country ?? ''} />}
              </span>

              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {instagramHandle && (
                  <a
                    href={instagramUrl(instagramHandle)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex min-w-0 items-center gap-1.5 text-crimsonText transition hover:underline"
                  >
                    <span aria-hidden>{'\u{1F4F7}'}</span>
                    <span className="min-w-0 truncate">@{instagramHandle}</span>
                  </a>
                )}

                <LocaleLink
                  href={mediaHref}
                  scroll={false}
                  aria-expanded={mediaOpen}
                  className={cx(
                    'flex items-center gap-1 text-[12px] font-bold uppercase tracking-[0.08em] transition sm:text-[15px]',
                    mediaOpen ? 'text-crimsonText' : 'text-dim hover:text-crimsonText',
                  )}
                >
                  <svg aria-hidden viewBox="0 0 24 24" width={11} height={11} fill="currentColor">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                  {t.nav.mediaHub}
                </LocaleLink>
              </span>
            </div>
          </div>
        </div>

        {/* Действия -- своей строкой, на телефоне во всю ширину. */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:justify-end">
          <ReportProblem
            teamNumber={profile.number}
            label={t.nav.reportProblem}
            title={t.nav.reportTitle}
            body={t.nav.reportBody}
            instagram={config.links.instagram}
            email={config.links.email}
            addLogoLabel={t.nav.addLogo}
            addLogoBody={t.nav.addLogoBody}
            addLogoChoose={t.nav.addLogoChoose}
            addLogoSend={t.nav.addLogoSend}
            addLogoSending={t.nav.addLogoSending}
            addLogoSent={t.nav.addLogoSent}
            addLogoFailed={t.nav.addLogoFailed}
            /* То же, что проверяет сам /api/avatar: локальный файл или
               фотография из снимка. Раньше смотрели только на `social.photo`,
               и кнопка «добавить лого» звала команду с уже настоящим
               логотипом. */
            missingLogo={!hasLogo}
          />
          {/* Звезда спрашивает своё состояние сама, у /api/watchlist.
              Раньше его читали здесь, и каждый показ профиля стоил лишнего
              обращения к базе -- ради одной иконки, одинаковой для всех
              остальных блоков страницы. */}
          <FollowButton
            team={profile.number}
            followLabel={t.hub.follow}
            followingLabel={t.hub.followingState}
            failedLabel={t.hub.saveFailed}
          />
        </div>

        {/* Что относится ко всей истории команды, а не к сезону. */}
        <dl className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hairline pt-2 text-[12px] sm:text-[16px]">
          {profile.rookieYear && (
            <span className="flex items-center gap-1.5">
              <dt className="label">{t.event.rookieYear}</dt>
              <dd className="nums font-bold text-ink">{profile.rookieYear}</dd>
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <dt className="label">{t.common.record}</dt>
            <dd className="nums font-bold text-ink">{recordText(careerRecord)}</dd>
          </span>
          <span className="flex items-center gap-1.5">
            <dt className="label">{t.compare.events}</dt>
            <dd className="nums font-bold text-ink">{careerEvents.length}</dd>
          </span>
        </dl>
      </section>

      {mediaOpen && (
        <div className="mb-4">
          <MediaHub
            videos={videos}
            configured={videosConfigured()}
            searchUrl={youtubeSearchUrl(teamNumber, profile.name)}
            searches={youtubeSearches(teamNumber, profile.name)}
            links={mediaLinks}
            {...(!instagramHandle && config.links.email
              ? {
                  addInstagram: (
                    <AddInstagram
                      email={config.links.email}
                      teamNumber={teamNumber}
                      teamName={profile.name}
                      labels={{ ...t.media.addIg, close: t.media.close }}
                    />
                  ),
                }
              : {})}
            labels={{ ...t.media, close: t.media.close }}
            closeHref={mediaHref}
          />
        </div>
      )}

      <Tabs tabs={tabs} active={tab} accent="crimson" />

      {/* Season pills, and the two things that open: the analytics dashboard
          (closed, so the profile stays readable) and the season report. */}
      {evolution && evolution.seasons.some((row) => row.competed) && (
        <ProfileControls
          seasons={evolution.seasons
            .filter((row) => row.competed)
            .map((row) => row.season)
            .sort((a, b) => b - a)}
          season={season}
          teamNumber={profile.number}
          yoyOpen={t.predict.yoyOpen}
          yoyClose={t.predict.yoyClose}
          recapOpen={t.predict.recapOpen}
          recapLabels={recapLabels(t)}
          locale={locale}
          summary={seasonSummary}
          evolution={
            <TeamEvolution
              seasons={evolution.seasons}
              insights={evolution.insights}
              currentSeason={season}
              labels={evolutionLabels(t)}
              locale={locale}
            />
          }
        />
      )}

      {tab === 'overview' && (
        <TabPanel id="overview">
          <div className="space-y-4">
            {/* Итог сезона одной строкой: сколько турниров, с каким счётом и
                какая доля побед. Раньше это стояло только на вкладке
                «Матчи», хотя отвечает на первый же вопрос о сезоне. */}
            {/* Порядок карточек: идущий турнир первым, остальные по дате. */}
            {page.seasonMatches.length === 0 && (
              <Panel title={t.event.latestEvent}>
                <Empty>{t.competitions.empty}</Empty>
              </Panel>
            )}

            {/* Все турниры сезона, от свежего к старому, одной и той же
                карточкой. Последний раскрыт и помечен -- ради него профиль
                чаще всего и открывают. */}
            {seasonEvents.map((group, index) => (
              <TeamEventCard
                key={`${group.season}-${group.eventCode}`}
                event={group}
                defaultOpen={index === 0}
                seasonBest={seasonBest}
                teamName={profile.name}
                badge={index === 0 ? (standing?.live ? t.event.currentEvent : t.event.latestEvent) : undefined}
                accent={index === 0 && standing?.live ? 'flare' : undefined}
                lang={lang}
                awards={awards.filter(
                  (award) => award.eventCode === group.eventCode && award.season === group.season,
                )}
                performance={
                  careerEvents.find(
                    (entry) => entry.summary.code === group.eventCode && entry.summary.season === group.season,
                  )?.performance ?? null
                }
                place={
                  careerEvents.find(
                    (entry) => entry.summary.code === group.eventCode && entry.summary.season === group.season,
                  )?.summary ?? null
                }
                teamNumber={teamNumber}
                season={season}
                locale={locale}
                t={t}
              />
            ))}

            <Panel title={t.event.teamRecords} bodyClassName="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Figure
                  label={t.event.highestMatchScore}
                  value={fmt(records.highestScore, 0)}
                  tone="crimson"
                  where={records.highestScoreAt}
                  openLabel={t.event.recordOpenMatch}
                />
                <Figure
                  label={t.event.highestAuto}
                  value={fmt(records.highestAuto, 0)}
                  where={records.highestAutoAt}
                  openLabel={t.event.recordOpenMatch}
                />
                <Figure
                  label={t.event.highestTeleop}
                  value={fmt(records.highestTeleOp, 0)}
                  where={records.highestTeleOpAt}
                  openLabel={t.event.recordOpenMatch}
                />
                <Figure
                  label={t.event.highestEndgame}
                  value={fmt(records.highestEndgame, 0)}
                  where={records.highestEndgameAt}
                  openLabel={t.event.recordOpenMatch}
                />
                <Figure label={t.event.mostAwards} value={String(records.awardCount)} />
                <Figure
                  label={t.event.bestPlacement}
                  value={ordinalLabel(records.bestPlacement, lang)}
                  note={records.bestPlacementEvent}
                />
            </Panel>
          </div>
        </TabPanel>
      )}

      {tab === 'stats' && (
        <TabPanel id="stats">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {/* Место в мире -- крупной цифрой, с полосой, на которой видно,
                где команда стоит среди отранжированных. Пустых прочерков
                здесь больше нет: нет данных -- так и написано. */}
            <Panel title={t.tabs.worldStanding}>
              {worldRank && rankedTeams ? (
                <div>
                  <div className="flex items-end gap-3">
                    <div className="nums text-[40px] font-black leading-none tracking-tight text-crimsonText">
                      #{worldRank.toLocaleString(locale)}
                    </div>
                    <div className="pb-1 text-[13px] text-muted">
                      {t.header.ofTeams} {rankedTeams.toLocaleString(locale)}
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-baseline justify-between">
                      <span className="label">{t.tabs.percentile}</span>
                      <span className="nums text-[15px] font-bold text-ink">
                        {percentile !== null ? pct(percentile, 1) : '--'}
                      </span>
                    </div>
                    <PositionBar rank={worldRank} outOf={rankedTeams} />
                    {percentile !== null && (
                      <div className="mt-1.5 text-[12.5px] text-dim">
                        {fill(t.tabs.topShare, { percent: pct(1 - percentile + 1 / rankedTeams, 1) })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <Empty>{t.tabs.noWorldRank}</Empty>
              )}
            </Panel>

            {/* Разбор OPR: крупное общее значение и рядом фазы, у каждой свои
                место и перцентиль -- сразу видно, чем команда сильна. */}
            <Panel
              title={t.tabs.oprBreakdown}
              className="xl:col-span-2"
              bodyClassName="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5"
            >
              {/* Сначала NP -- по нему строится весь рейтинг сайта, и он
                  ровно складывается из трёх фаз справа. Total OPR стоит
                  последним и подписан: это тот же счёт плюс штрафы
                  соперника, которыми команда не управляет. Без подписи два
                  почти одинаковых числа рядом читались как опечатка. */}
              <MetricCard
                label={t.tabs.totalNp}
                value={analytics.opr}
                standing={analytics.standings?.npOpr ?? null}
                locale={locale}
                t={t}
                lead
              />
              <MetricCard
                label={t.event.auto}
                value={analytics.autoOpr}
                standing={analytics.standings?.autoOpr ?? null}
                locale={locale}
                t={t}
              />
              <MetricCard
                label={t.event.teleop}
                value={analytics.teleOpr}
                standing={analytics.standings?.teleOpr ?? null}
                locale={locale}
                t={t}
              />
              <MetricCard
                label={t.event.endgame}
                value={analytics.endgameOpr}
                standing={analytics.standings?.endgameOpr ?? null}
                locale={locale}
                t={t}
              />
              <MetricCard
                label={t.tabs.totalOpr}
                value={analytics.standings?.totalOpr.value ?? null}
                standing={analytics.standings?.totalOpr ?? null}
                note={t.tabs.withPenalties}
                locale={locale}
                t={t}
              />

              <p className="col-span-full text-[12px] leading-relaxed text-dim">{t.tabs.npNote}</p>
            </Panel>

            {/* A single event is a score, not a trend -- the chart only earns
                its place once there are at least two to compare. */}
            {oprTrend.length > 1 && (
              <Panel title={t.tabs.oprTrendTitle} className="xl:col-span-2" bodyClassName="space-y-2">
                <p className="text-[13px] leading-relaxed text-dim">{t.tabs.oprTrendSub}</p>
                <LineChart points={oprTrend} format={(value) => fmt(value, 0)} noData={t.common.noData} />
              </Panel>
            )}

            {/* Та же логика, что одно поле жребия в карточке турнира, но за
                сезон разом -- случайность одного турнира усредняется, и
                виден устойчивый перекос, если он есть. */}
            {scheduleTrend.length > 1 && (
              <Panel
                title={t.tabs.scheduleTitle}
                className="xl:col-span-2"
                bodyClassName="space-y-2"
                action={
                  scheduleWord && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[12px] font-semibold"
                      style={
                        scheduleAvg !== null && scheduleAvg >= 8
                          ? { background: 'rgb(var(--c-loss) / 0.18)', color: 'rgb(var(--c-loss))' }
                          : scheduleAvg !== null && scheduleAvg <= -8
                            ? { background: 'rgb(var(--c-live) / 0.18)', color: 'rgb(var(--c-live))' }
                            : { background: 'rgb(var(--c-panel2))', color: 'rgb(var(--c-muted))' }
                      }
                    >
                      {scheduleWord}
                    </span>
                  )
                }
              >
                <p className="text-[13px] leading-relaxed text-dim">{t.tabs.scheduleSub}</p>
                <LineChart
                  points={scheduleTrend}
                  format={(value) => (value === null ? t.common.noData : `${value > 0 ? '+' : ''}${fmt(value, 0)}%`)}
                  noData={t.common.noData}
                />
              </Panel>
            )}

            {/* Турниры -- по сезонам, а не одним списком: сезон это и свой
                набор правил, и своя шкала очков, и сравнивать турниры разных
                сезонов подряд нечестно. */}
            <Panel
              title={`${t.competitions.title} (${careerEvents.length})`}
              className="xl:col-span-3"
              bodyClassName="p-0"
            >
              {careerSeasons.map((group) => {
                const info = seasonInfo(group.season);
                return (
                <section key={group.season}>
                  <header className="flex items-center justify-between gap-3 border-y border-hairline bg-panel2 px-3 py-2 first:border-t-0">
                    <LocaleLink
                      href={`/${group.season}/teams/${teamNumber}`}
                      className="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-bold uppercase tracking-wide text-ink transition hover:text-crimsonText"
                    >
                      {/* The season's own artwork, the way the picker shows it. */}
                      <img
                        src={info.logo}
                        alt=""
                        title={info.game}
                        width={18}
                        height={18}
                        loading="lazy"
                        className="h-[18px] w-[18px] shrink-0 object-contain"
                      />
                      {seasonLabel(group.season)}
                    </LocaleLink>
                    <span className="nums shrink-0 rounded-full border border-hairline px-2 py-0.5 text-[12px] font-bold text-muted">
                      {group.events.length} {t.common.events.toLowerCase()}
                    </span>
                  </header>

                  <ul className="divide-y divide-hairline">
                    {group.events.map((entry) => (
                      <li key={`${entry.summary.season}-${entry.summary.code}`}>
                        <LocaleLink
                          href={`/${entry.summary.season}/events/${entry.summary.code}`}
                          className="row-link flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5"
                        >
                          <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">
                            {entry.summary.name}
                          </span>
                          {/* A parent championship event carries no stats of its own;
                              printing 0-0-0 there would read as a real record. */}
                          <span className="nums shrink-0 text-[13px] text-muted">
                            {entry.pending ? (
                              <span className="text-dim">{t.competitions.noStats}</span>
                            ) : (
                              <>
                                {ordinalLabel(entry.performance.rank, lang)}
                                {' · '}
                                {recordText(entry.performance.record)}
                              </>
                            )}
                          </span>
                          <span className="nums w-16 shrink-0 text-right text-[13px] font-bold text-crimsonText">
                            {fmt(entry.performance.opr, 1)}
                          </span>
                        </LocaleLink>
                      </li>
                    ))}
                  </ul>
                </section>
                );
              })}
            </Panel>
          </div>
        </TabPanel>
      )}

      {tab === 'matches' && (
        <TabPanel id="matches">
          {/* Every event of the season, newest first -- a team's match history
              is the whole season, not just the event the page opened on. */}
          {page.seasonMatches.length === 0 ? (
            <Panel title={t.event.previousMatches}>
              <Empty>{t.event.noMatches}</Empty>
            </Panel>
          ) : (
            <div className="space-y-3">
              {/* Season total, so the page answers "how did the season go?"
                  before anything is expanded. */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-panel px-3 py-2.5">
                <span className="label">{t.matches.seasonTotal}</span>
                <span className="nums flex items-center gap-1.5 text-[13.5px] font-bold">
                  <span className="rounded bg-blush/10 px-1.5 py-0.5 text-blush">
                    {seasonWins} {t.matches.winShort}
                  </span>
                  <span className="rounded bg-magma/10 px-1.5 py-0.5 text-magma">
                    {seasonLosses} {t.matches.lossShort}
                  </span>
                  {seasonTies > 0 && (
                    <span className="rounded bg-panel2 px-1.5 py-0.5 text-muted">
                      {seasonTies} {t.matches.tieShort}
                    </span>
                  )}
                </span>
                <span className="nums ml-auto text-[13px] text-dim">
                  {matchCount} {t.common.matches} · {page.seasonMatches.length}
                </span>
              </div>

              {seasonEvents.map((group, index) => (
                <TeamEventCard
                  key={`${group.season}-${group.eventCode}`}
                  event={group}
                  // Турниры идут от свежего к старому, и раскрыт тот, ради
                  // которого чаще всего и заходят, -- последний.
                  defaultOpen={index === 0}
                  lang={lang}
                  awards={awards.filter(
                    (award) => award.eventCode === group.eventCode && award.season === group.season,
                  )}
                  performance={
                    careerEvents.find(
                      (entry) => entry.summary.code === group.eventCode && entry.summary.season === group.season,
                    )?.performance ?? null
                  }
                  place={
                    careerEvents.find(
                      (entry) => entry.summary.code === group.eventCode && entry.summary.season === group.season,
                    )?.summary ?? null
                  }
                  teamNumber={teamNumber}
                  season={season}
                  locale={locale}
                  t={t}
                />
              ))}
            </div>
          )}
        </TabPanel>
      )}

      {tab === 'awards' && (
        <TabPanel id="awards">
          <AwardsTimeline
            awards={awards}
            lang={lang}
            currentSeason={season}
            title={t.event.awards}
            emptyLabel={t.event.noMatches}
          />
        </TabPanel>
      )}
    </main>
  );
}


function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Playoff finish in the reader's language. */
function playoffText(result: PlayoffResult | null, t: Dict): string {
  if (!result) return '--';
  if (result.kind === 'record') return fill(t.event.playoffRecord, { wins: result.wins, losses: result.losses });
  return result.kind === 'winner' ? t.event.playoffWinner : t.event.playoffFinalist;
}

/**
 * One line of team information.
 *
 * An icon rather than a bare caption: the five facts here are of different
 * kinds -- a place, a school, a year, a record -- and a glyph tells them apart
 * faster than reading the label does, which is how every profile worth copying
 * presents this.
 */
function Field({ label, value, icon }: { label: string; value: string | null; icon?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="flex shrink-0 items-center gap-1.5">
        {icon && (
          <svg
            viewBox="0 0 24 24"
            width={13}
            height={13}
            aria-hidden
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            className="shrink-0 text-dim"
          >
            <path d={icon} />
          </svg>
        )}
        <span className="label">{label}</span>
      </span>
      <span className="nums truncate text-right text-[13.5px] text-ink">{value ?? '--'}</span>
    </div>
  );
}

/** Line icons for the information rows, in the set the sidebar already uses. */
const FIELD_ICONS = {
  organization: 'M4 20V8l6-4 6 4v12M4 20h16M10 20v-5h4v5M8 10h.01M12 10h.01',
  school: 'M3 10l9-5 9 5-9 5-9-5Zm3 3v5c0 1 2.7 2.5 6 2.5s6-1.5 6-2.5v-5',
  location: 'M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z M12 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  rookie: 'M4 6.5h16v14H4zM8 3v5M16 3v5M4 11h16',
  record: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M9 20h6M12 14v6',
} as const;

/**
 * Показатель с подписью, а у рекорда -- ещё и место, где он поставлен.
 *
 * Голое «515» не говорит ничего: когда, на каком турнире, в каком матче.
 * Турнир стоит подписью, матч -- кнопкой: по ней открывается тот самый
 * матч со счётом и составом альянсов, то есть вся история рекорда.
 */
/**
 * Полоса положения в мире.
 *
 * Левый край -- первое место. Засечка стоит там, где команда, а заполненная
 * часть -- доля поля, которую она опережает: число и картинка говорят одно и
 * то же, просто картинка читается быстрее.
 */
function PositionBar({ rank, outOf }: { rank: number; outOf: number }) {
  const share = outOf > 1 ? (outOf - rank) / (outOf - 1) : 1;

  return (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-void ring-1 ring-inset ring-hairline">
      <div
        className="h-full rounded-full bg-gradient-to-r from-crimson/40 to-crimson"
        style={{ width: `${Math.max(2, Math.round(share * 100))}%` }}
      />
    </div>
  );
}

/**
 * Одна величина OPR: значение, место в мире и перцентиль.
 *
 * Место и перцентиль -- об одном, но отвечают на разные вопросы: «#412»
 * говорит, сколько команд сильнее, «87.3%» -- насколько это много. Без
 * второго первое ничего не значит, пока не знаешь размер поля.
 */
function MetricCard({
  label,
  value,
  standing,
  note,
  locale,
  t,
  lead,
}: {
  label: string;
  value: number | null;
  standing: MetricStanding | null;
  note?: string;
  locale: string;
  t: Dict;
  lead?: boolean;
}) {
  return (
    <div
      className={cx(
        'min-w-0 rounded-xl border bg-panel2 p-3',
        lead ? 'border-crimson/40' : 'border-hairline',
      )}
    >
      <div className="label truncate">{label}</div>
      <div
        className={cx(
          'nums font-black leading-none tracking-tight',
          lead ? 'text-[30px] text-crimsonText' : 'text-[24px] text-ink',
        )}
      >
        {fmt(value, 1)}
      </div>
      {note && <div className="mt-1 text-[11px] leading-tight text-dim">{note}</div>}

      <dl className="mt-2.5 space-y-1 border-t border-hairline pt-2 text-[12.5px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-dim">{t.common.rank}</dt>
          <dd className="nums font-bold text-muted">
            {standing?.rank ? `#${standing.rank.toLocaleString(locale)}` : t.common.noData}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-dim">{t.tabs.percentile}</dt>
          <dd className="nums font-bold text-muted">
            {standing?.percentile != null ? pct(standing.percentile, 1) : t.common.noData}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Figure({
  label,
  value,
  note,
  tone,
  where,
  openLabel,
}: {
  label: string;
  value: string;
  note?: string | null;
  tone?: 'crimson';
  where?: RecordWhere | null;
  openLabel?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="label">{label}</div>
      <div className={cx('nums text-xl font-bold tracking-tight', tone === 'crimson' ? 'text-crimsonText' : 'text-ink')}>
        {value}
      </div>
      {note && <div className="truncate text-[12.5px] text-dim">{note}</div>}

      {where && (
        <div className="mt-0.5 min-w-0">
          <LocaleLink
            href={`/${where.season}/events/${where.eventCode}`}
            prefetch={false}
            className="block truncate text-[12.5px] text-dim transition hover:text-ink"
          >
            {where.eventName ?? where.eventCode}
          </LocaleLink>

          {where.matchKey && (
            <LocaleLink
              href={`/${where.season}/events/${where.eventCode}/matches/${encodeURIComponent(where.matchKey)}`}
              prefetch={false}
              title={openLabel}
              className="mt-1 inline-flex items-center gap-1 rounded-lg border border-hairline bg-panel2 px-2 py-0.5 text-[12px] font-bold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              <span className="nums">{where.matchLabel ?? where.matchKey}</span>
              <span aria-hidden>&rarr;</span>
            </LocaleLink>
          )}
        </div>
      )}
    </div>
  );
}
