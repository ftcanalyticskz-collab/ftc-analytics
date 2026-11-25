import { cached } from './cache';
import { config } from './config';

/**
 * Videos a team has been in, from YouTube.
 *
 * FTC teams publish reveals, "behind the bot" walkthroughs and match footage on
 * YouTube, and none of it is in any FTC data source -- so this is a search,
 * made against YouTube's own API with this deployment's key and cached.
 *
 * Without a key there are no videos. The alternative was to read another site's
 * video endpoint, which would make this project's content theirs to break, or
 * to scrape YouTube's HTML, which its terms forbid. A search this app runs
 * itself is the only version of this that is ours.
 *
 * It is a search, not a record: results are what YouTube returns for the team's
 * number and name, so the page labels them as found, never as official.
 */

/**
 * What a video appears to be.
 *
 * Guessed from its title and channel, because YouTube has no idea what a robot
 * reveal is. It is a guess and the page says so: every video is also reachable
 * under "All", so a mislabelled one is never hidden.
 */
export type VideoKind = 'reveal' | 'behindTheBot' | 'mechanism' | 'match' | 'other';

export interface TeamVideo {
  id: string;
  title: string;
  channel: string | null;
  publishedAt: string | null;
  thumbnail: string;
  url: string;
  kind: VideoKind;
  /** True for the channels that cover FTC as their subject, not as a one-off. */
  featured: boolean;
}

/**
 * Channels that cover FTC itself.
 *
 * A reveal from one of these is usually the clearest footage of a robot that
 * exists, so they are sorted to the front rather than left to YouTube's own
 * ordering, which favours whatever is recent.
 */
const FEATURED_CHANNELS = ['fun robotics', 'ftc snapshot', 'first tech challenge', 'first updates now'];

function classify(title: string, channel: string | null): { kind: VideoKind; featured: boolean } {
  const text = `${title} ${channel ?? ''}`.toLowerCase();
  const featured = FEATURED_CHANNELS.some((name) => (channel ?? '').toLowerCase().includes(name));

  // Order matters: "behind the bot" videos often say "reveal" too.
  if (/behind the bot|behind-the-bot|bts|tour of/.test(text)) return { kind: 'behindTheBot', featured };
  if (/reveal|unveil|showcase our|meet our robot/.test(text)) return { kind: 'reveal', featured };
  if (/mechanism|intake|slide|arm|drivetrain|lift|claw|design/.test(text)) return { kind: 'mechanism', featured };
  if (/match|qualifier|final|semifinal|elim|regional|championship|scrimmage/.test(text))
    return { kind: 'match', featured };
  return { kind: 'other', featured };
}

const ENDPOINT = 'https://www.googleapis.com/youtube/v3/search';

/** Whether this deployment can look videos up at all. */
export function videosConfigured(): boolean {
  return Boolean(config.youtubeKey);
}

export async function getTeamVideos(teamNumber: number, teamName: string | null): Promise<TeamVideo[]> {
  if (!config.youtubeKey || !Number.isInteger(teamNumber)) return [];

  return cached(`videos:${teamNumber}`, config.ttl.static, async () => {
    // The number alone pulls in unrelated results, and the name alone is not
    // unique; together they are what people actually title these videos.
    const query = `FTC ${teamNumber}${teamName ? ` ${teamName}` : ''}`;

    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      maxResults: '24',
      q: query,
      key: config.youtubeKey,
    });

    try {
      const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      } as RequestInit);

      /**
       * A refusal is not an empty result.
       *
       * Both used to return the same empty list, so a rejected key, a key
       * without the API enabled, and a team nobody has filmed were one state
       * on the page and in the logs alike -- and the first two are the two
       * things that actually go wrong here. YouTube says which it is in the
       * body, so that reason is written to the server log. The page still
       * shows nothing, because there is nothing to show either way.
       */
      if (!response.ok) {
        const reason = await response
          .json()
          .then((body: { error?: { message?: string } }) => body.error?.message)
          .catch(() => null);

        console.warn(`[videos] YouTube refused the search (${response.status}): ${reason ?? 'no reason given'}`);
        return [];
      }

      const json = (await response.json()) as {
        items?: {
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
          };
        }[];
      };

      const videos = (json.items ?? [])
        .map((item) => {
          const id = item.id?.videoId;
          if (!id) return null;

          const title = item.snippet?.title ?? '';
          const channel = item.snippet?.channelTitle ?? null;
          const { kind, featured } = classify(title, channel);

          return {
            id,
            title,
            channel,
            publishedAt: item.snippet?.publishedAt ?? null,
            thumbnail:
              item.snippet?.thumbnails?.medium?.url ??
              item.snippet?.thumbnails?.default?.url ??
              `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${id}`,
            kind,
            featured,
          } satisfies TeamVideo;
        })
        .filter((video): video is TeamVideo => video !== null);

      // The channels that cover FTC first, then newest. One search is made per
      // team rather than one per category: a search costs 100 quota units and
      // the free allowance is 10,000 a day, so six searches a team would run
      // the whole deployment dry after sixteen profiles.
      return videos.sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''),
      );
    } catch (error) {
      console.warn('[videos] YouTube search failed:', error instanceof Error ? error.message : error);
      return [];
    }
  });
}

/**
 * Готовые поиски на YouTube -- на случай, когда своего поиска нет.
 *
 * Каналы в списке снимают FTC как предмет, а не разово: ролик команды, если
 * он вообще есть, чаще всего лежит у них. Запрос с именем канала -- это не
 * фильтр по каналу (такого в адресе поиска нет), а подсказка поиску, и она
 * работает: в заголовках этих роликов имя канала стоит прямо.
 */
export function youtubeSearches(
  teamNumber: number,
  teamName: string | null,
): { label: string; url: string }[] {
  const base = `FTC ${teamNumber}${teamName ? ` ${teamName}` : ''}`;
  const link = (query: string) =>
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  return [
    { label: base, url: link(base) },
    { label: 'FTC Snapshot', url: link(`${base} FTC Snapshot`) },
    { label: 'Fun Robotics', url: link(`${base} Fun Robotics`) },
    { label: 'Robot reveal', url: link(`${base} robot reveal`) },
    { label: 'Behind the bot', url: link(`${base} behind the bot`) },
  ];
}

/** Where to send someone when this deployment has no key. */
export function youtubeSearchUrl(teamNumber: number, teamName: string | null): string {
  const query = `FTC ${teamNumber}${teamName ? ` ${teamName}` : ''}`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}
