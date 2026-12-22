/**
 * Runtime configuration. Everything optional degrades instead of throwing so
 * the Command Center boots with nothing but a team number.
 */

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * FTC seasons are labelled by the year they start in: the 2026-2027 game is
 * season 2026. A new season's data lands in the APIs around September, so we
 * roll over on 1 August and let the discovery layer fall back a season when the
 * team has no data yet.
 */
export function currentSeason(now: Date = new Date()): number {
  const explicit = Number.parseInt(process.env.FTC_SEASON ?? '', 10);
  if (Number.isFinite(explicit)) return explicit;
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

export const config = {
  defaultTeam: int(process.env.NEXT_PUBLIC_DEFAULT_TEAM, 32728),

  ftcEvents: {
    baseUrl: process.env.FTC_EVENTS_BASE_URL ?? 'https://ftc-api.firstinspires.org/v2.0',
    username: process.env.FTC_EVENTS_USERNAME ?? '',
    token: process.env.FTC_EVENTS_TOKEN ?? '',
    get enabled(): boolean {
      return Boolean(this.username && this.token);
    },
  },

  database: {
    url: process.env.DATABASE_URL ?? '',
    get enabled(): boolean {
      return Boolean(this.url);
    },
  },

  /**
   * Where to find the project. Empty by default: the sidebar renders a button
   * only for a channel that actually has a URL, so an unset one disappears
   * instead of linking to a provider's front page.
   */
  /** Lets the profile search YouTube for a team's videos; optional. */
  youtubeKey: process.env.YOUTUBE_API_KEY ?? '',

  links: {
    telegram: process.env.NEXT_PUBLIC_TELEGRAM_URL ?? '',
    discord: process.env.NEXT_PUBLIC_DISCORD_URL ?? '',
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '',
    whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_URL ?? '',
    site: process.env.NEXT_PUBLIC_SITE_URL ?? '',
    report: process.env.NEXT_PUBLIC_REPORT_URL ?? '',
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? '',
    youtube: process.env.NEXT_PUBLIC_YOUTUBE_URL ?? '',
  },

  ttl: {
    live: int(process.env.LIVE_TTL_SECONDS, 25),
    /**
     * Что живёт под этим TTL: карьера команды, списки турниров сезона,
     * рейтинги стран, личности команд у FIRST. Ничего из этого не меняется
     * чаще раза в сутки -- турнир, который отсудили, больше не меняется.
     *
     * Пятнадцати минут не хватало по арифметике, а не по вкусу: профиль
     * команды собирается ~150 последовательными запросами к FIRST и
     * занимает 23 секунды. При TTL в 15 минут почти каждый заход приходился
     * на холодный кэш, то есть платил эти 23 секунды целиком.
     *
     * Час -- это столько, сколько не жалко показывать старые числа после
     * того, как турнир отсудили. Кэш живёт внутри процесса и умирает вместе
     * с релизом, так что устареть дольше одного деплоя он всё равно не может.
     */
    static: int(process.env.STATIC_TTL_SECONDS, 60 * 60),
    /**
     * The whole-season team registry -- ~15,000 teams across 31 paginated
     * FIRST requests, several seconds even warm. Teams don't register or
     * unregister within a day, but the cron that could keep this warm only
     * runs once a day, so at the 15-minute static TTL the first search (or
     * country page) after almost any 15-minute window paid that full cold
     * rebuild. Long-lived on purpose; `/api/scan` also warms it daily.
     */
    registry: int(process.env.REGISTRY_TTL_SECONDS, 4 * 60 * 60),
  },
} as const;

/**
 * Identifies this deployment, so a cached provider answer cannot outlive the
 * release that fetched it. Vercel sets the first; the fallback keeps a local
 * run from sharing a key with anything else.
 */
export const BUILD_TAG =
  process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev';

export const USER_AGENT = 'FTC-Team-Command-Center/1.0 (+team-intelligence-dashboard)';
