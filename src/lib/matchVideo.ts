import 'server-only';
import { getEventOverride, readAdminData } from './adminStore';
import { cached } from './cache';
import { findMatches, type ConceptMatch } from './conceptData';
import { config, USER_AGENT } from './config';
import { loadSeasonEvents } from './eventList';
import { getMatchResults } from './providers/ftcEvents';
import { CLIPS, SHIFTS, isoSeconds, matchSecond, streamShift, titleNames, utcMs, youtubeId, type StreamVideo } from './videoClock';

/** Where a match is in its event's stream: YouTube video and second. */
export interface MatchVideo { v: string; s: number }
export type VideoMatch = ConceptMatch & MatchVideo & { id: string; place: string };

const DAY = 86400;

/** Uploads of USTEM Foundation, which runs FIRST in Kazakhstan and gives FIRST no stream links. */
const USTEM = 'UUBXqD1Kn2u3mFnjHsHMMTKQ';

type Stream = StreamVideo & { id: string; title: string };

async function youtube<T>(path: string, query: Record<string, string>): Promise<T[]> {
  const q = new URLSearchParams({ ...query, key: config.youtubeKey });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${q}`, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, cache: 'no-store', signal: AbortSignal.timeout(6000) });
  // A refusal (key, quota) is not "no video": it is thrown, so nothing is remembered.
  if (!r.ok) throw new Error(`YouTube answered ${r.status}`);
  return ((await r.json()) as { items?: T[] }).items ?? [];
}

/** When broadcasts went on air and how long their recordings are; without videos that are no broadcast or may not be shown here. */
async function streams(ids: string[]): Promise<Stream[]> {
  type Item = { id: string; snippet?: { title?: string }; liveStreamingDetails?: { actualStartTime?: string; actualEndTime?: string }; contentDetails?: { duration?: string }; status?: { embeddable?: boolean } };
  return (await youtube<Item>('videos', { part: 'snippet,liveStreamingDetails,contentDetails,status', id: ids.join() })).flatMap((x) => {
    const live = x.liveStreamingDetails;
    if (!live?.actualStartTime || x.status?.embeddable === false) return [];
    return [{ id: x.id, title: x.snippet?.title ?? '', start: Date.parse(live.actualStartTime), end: live.actualEndTime ? Date.parse(live.actualEndTime) : null, length: isoSeconds(x.contentDetails?.duration) }];
  });
}

/** shortcut: the channel's last 50 uploads, about two years of it; page through if older events are wanted. */
const ustemStreams = () => cached('concept-ustem', 3600, async () => {
  const list = await youtube<{ contentDetails: { videoId: string } }>('playlistItems', { part: 'contentDetails', playlistId: USTEM, maxResults: '50' });
  return list.length ? streams(list.map((x) => x.contentDetails.videoId)) : [];
}, (x) => (x.length ? 3600 : 300));

/** Events that may have a video: a stream link, Kazakhstan's own channel, or videos of single matches. */
const mayHaveVideo = (season: number, e: { code: string; region: string | null }, stream: string | null | undefined) => !!youtubeId(stream) || e.region === 'KZ' || !!CLIPS[season]?.[e.code];

/** Every match of an event that can be watched, by match key. */
export function getEventVideos(season: number, code: string): Promise<Record<string, MatchVideo>> {
  return cached(`concept-clip:${season}:${code}`, DAY, async () => {
    if (!config.youtubeKey) return {};
    const [event, mine] = await Promise.all([loadSeasonEvents(season).then((all) => all.find((e) => e.code === code)), getEventOverride(code)]);
    const raw = mine.stream || event?.stream, id = youtubeId(raw), clips = CLIPS[season]?.[code] ?? {};
    const shift = streamShift(raw) ?? SHIFTS[season]?.[code];
    if (!event || shift === null) return clips;
    const videos = id ? await streams([id]) : event.region === 'KZ' ? (await ustemStreams()).filter((v) => titleNames(v.title, event.name)) : [];
    if (!videos.length) return clips;
    const lists = await Promise.all((['qualification', 'playoff'] as const).map((l) => getMatchResults(season, code, l).then((x) => x.map((m) => ({ ...m, l })))));
    const out: Record<string, MatchVideo> = {};
    for (const m of lists.flat()) {
      const at = utcMs(m.actualStartTime, event.timezone);
      const found = videos.flatMap((v) => { const s = matchSecond(at, v, shift); return s == null ? [] : [{ v: v.id, s }]; });
      // Two broadcasts at once are two fields, and nothing says which one this match was on.
      if (found.length === 1) out[`${m.l}:${m.series ?? 0}:${m.matchNumber}`] = found[0];
    }
    return { ...out, ...clips };
  }, (x) => (Object.keys(x).length ? DAY : 900));
}

const sideId = (m: ConceptMatch) => `${m.ec}-${m.key.replace('qualification', 'q').replace('playoff', 'p').replace(/:/g, '-')}-${m.side}`;

async function withVideo(season: number, rows: ConceptMatch[]): Promise<VideoMatch[]> {
  const codes = [...new Set(rows.map((m) => m.ec))];
  // Four events at a time: the results of a hundred events held at once are too much for a 512 MB server.
  const at = new Map<string, Record<string, MatchVideo>>(), queue = [...codes];
  const [all] = await Promise.all([loadSeasonEvents(season), ...[1, 2, 3, 4].map(async () => { for (let c = queue.shift(); c; c = queue.shift()) at.set(c, await getEventVideos(season, c).catch(() => ({}))); })]);
  const where = new Map(all.map((e) => [e.code, e]));
  return rows.flatMap((m) => {
    const v = at.get(m.ec)?.[m.key], e = where.get(m.ec);
    return v ? [{ ...m, ...v, id: sideId(m), place: [e?.country === 'USA' ? e.state : null, e?.country].filter(Boolean).join(', ') }] : [];
  });
}

/** The best alliances of the season whose match can be watched, best first. */
export function getTopVideos(season: number): Promise<VideoMatch[]> {
  return cached(`concept-cbest:${season}`, 1800, async () => {
    const [all, admin] = await Promise.all([loadSeasonEvents(season), readAdminData()]);
    const events = all.filter((e) => e.activity !== 'upcoming' && mayHaveVideo(season, e, admin.events[e.code]?.stream || e.stream)).map((e) => e.code);
    return withVideo(season, await findMatches(season, { events }));
  }, (x) => (x.length ? 1800 : 60));
}

/** What a team played this season and can be watched, newest first. */
export const getTeamVideos = async (season: number, team: number): Promise<VideoMatch[]> => withVideo(season, await findMatches(season, { team }));

/** An event's alliances whose match can be watched, best first. */
export const getEventMatches = async (season: number, code: string): Promise<VideoMatch[]> => withVideo(season, await findMatches(season, { events: [code] }));

/** One alliance of one match by its address in a link: `USORSFM2-q-0-8-red`. */
export async function getVideoSide(season: number, id: string): Promise<VideoMatch | null> {
  const m = /^([A-Z0-9]{2,20})-([qp])-(\d{1,4})-(\d{1,4})-(red|blue)$/.exec(id);
  if (!m) return null;
  const key = `${m[2] === 'q' ? 'qualification' : 'playoff'}:${m[3]}:${m[4]}`;
  return (await withVideo(season, await findMatches(season, { ec: m[1], key: `${key}:${m[5]}` })))[0] ?? null;
}
