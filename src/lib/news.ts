import 'server-only';
import { cached } from './cache';
import { getConceptCountries, getConceptTeamsAll, getDayBests, getEventFinals, getNewRecords, getPlayoffEvents, getSeasonDays, type ConceptMatch } from './conceptData';
import { loadSeasonEvents } from './eventList';
import { countryCode } from './flags';
import { regionName } from './regions';
import { getAwards } from './providers/ftcEvents';
import { joinNames, resultTitle } from './newsText';
import { weekOf } from './seasonWeeks';
import { SITE_UPDATES } from './siteUpdates';

/**
 * News of the season. Only the site's own updates are written by hand (siteUpdates.ts); every other story is a finished event, a beaten best score
 * or a finished week, and every sentence repeats figures from FIRST's records.
 */
type Team = { n: number; m: string; g: string | null };
export interface NewsItem {
  id: string; kind: 'result' | 'record' | 'week' | 'update'; d: string; title: string; dek: string; body: string[];
  place: string; code: string | null; ev: string | null;
  /** Flag codes: where it was played and where the teams are from. */
  cs: string[]; win: Team[];
  /** Where a site update leads. */
  go?: { href: string; label: string };
  /** A state's or province's own best: news at home, not for the world list. */
  local?: boolean;
  /** The match of the story; its two sides stand red first. */
  match: ConceptMatch | null;
  /** The figure of a story without a scoreboard. */
  big: { v: string; l: string; gold: boolean } | null;
  awards: { name: string; series: number; n: number; m: string }[];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (iso: string) => { const [, m, d] = iso.split('-'); return `${+d} ${MONTHS[+m - 1]}`; };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const COUNTRY: Record<string, string> = { 'Czech Republic': 'the Czech Republic', USA: 'the United States', 'United Kingdom': 'the United Kingdom', Netherlands: 'the Netherlands', 'United Arab Emirates': 'the United Arab Emirates' };
const flag = (country: string | null | undefined) => countryCode(country)?.toLowerCase() ?? '';
const clean = (x: string) => x.replace(/\s+/g, ' ').trim();
const s = (n: number, one: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : one.endsWith('ch') ? `${one}es` : `${one}s`}`;

/** Results that get a story: the latest finals anywhere, and this many of every leading country. */
const LATEST = 40, OF_COUNTRY = 12;
/** Countries with a filter of their own, by ranked teams, as on the Countries page. */
export const newsCountries = async (season: number) => (await getConceptCountries(season)).flatMap((c) => (c.c ? [{ ...c, c: c.c.toLowerCase() }] : [])).slice(0, 10);

/** The awards of an event that ended days ago do not change: they are asked once a day, not with every refresh. */
const awardsOf = (season: number, code: string, d: string) => cached(`event-awards:${season}:${code}`, 86400, () => getAwards(season, code), (x) => (x.length && Date.now() - Date.parse(d) > 3 * 86400000 ? 86400 : 600));

export function getNews(season: number): Promise<NewsItem[]> {
  return cached(`concept-news-10:${season}`, 900, async () => {
    const [events, teams, bests, over, country, states, played, lead] = await Promise.all([loadSeasonEvents(season), getConceptTeamsAll(season).catch(() => []), getDayBests(season), getPlayoffEvents(season), getNewRecords(season, false), getNewRecords(season), getSeasonDays(season), newsCountries(season)]);
    const where = new Map(events.map((e) => [e.code, e])), top = new Set(lead.map((c) => c.c)), took = new Map<string, number>();
    const finals = await getEventFinals(season, over.filter((code, i) => { const c = flag(where.get(code)?.country), n = took.get(c) ?? 0; took.set(c, n + 1); return i < LATEST || (top.has(c) && n < OF_COUNTRY); }));
    const known = new Map(teams.map((t) => [t.n, t]));
    const place = (code: string) => { const e = where.get(code); return e ? [e.city, e.country === 'USA' ? e.state : e.country].filter(Boolean).join(', ') : ''; };
    const from = (code: string, tm: Team[]) => [...new Set([flag(where.get(code)?.country), ...tm.map((t) => flag(known.get(t.n)?.co))])].filter(Boolean);
    const out: NewsItem[] = [];

    // Finished events. The winner is who FIRST gave the Winning Alliance award to, not who the scores suggest.
    const won = new Map<string, Awaited<ReturnType<typeof getAwards>>>(), queue = [...finals];
    await Promise.all(Array.from({ length: 10 }, async () => { for (let f = queue.shift(); f; f = queue.shift()) won.set(f.ec, await awardsOf(season, f.ec, f.d).catch(() => [])); }));
    for (const f of finals) {
      const list = (won.get(f.ec) ?? []).filter((a) => a.teamNumber && !a.person).map((a) => ({ name: a.name, series: a.series, n: a.teamNumber!, m: (known.get(a.teamNumber!)?.m ?? `Team ${a.teamNumber}`).trim() }));
      const win = [...new Map(list.filter((a) => /^Winning Alliance/.test(a.name)).sort((a, b) => a.series - b.series).map((a) => [a.n, { n: a.n, m: a.m, g: known.get(a.n)?.lg ?? null }])).values()];
      // A practice day of a few teams is not news; at home every event is.
      if (!win.length || (f.teams < 10 && !from(f.ec, win).includes('kz'))) continue;
      const name = clean(where.get(f.ec)?.name ?? f.ev), at = place(f.ec), inspire = list.find((a) => /^Inspire Award/.test(a.name) && a.series === 1);
      // The score is told only when the last playoff match was won by the same teams.
      const told = f.tot != null && f.o?.tot != null && f.tot > f.o.tot && f.tm.every((t) => win.some((w) => w.n === t.n));
      out.push({
        id: `result-${f.ec}`, kind: 'result', d: f.d, code: f.ec, ev: name, place: at, cs: from(f.ec, win), win, match: told ? f : null, big: null, awards: list,
        title: resultTitle(win, name, told ? [f.tot!, f.o!.tot!] : null, inspire?.n ?? null),
        dek: inspire && !win.some((w) => w.n === inspire.n) ? `Inspire Award: ${inspire.m}` : `${s(f.teams, 'team')}, ${s(f.matches, 'match')}`,
        body: [
          `${joinNames(win)} won ${name}${at ? ` in ${at}` : ''}.${told ? ` In the last match of the playoffs they beat ${joinNames(f.o!.tm)} ${f.tot} to ${f.o!.tot}.` : ''}`,
          ...(inspire ? [`The Inspire Award went to ${inspire.m}.`] : []),
          `${s(f.teams, 'team')} played ${s(f.matches, 'match')}.${f.best ? ` The best score without penalties was ${f.best.p}, by ${joinNames(f.best.tm)}.` : ''}`,
        ],
      });
    }

    // The world's best score without penalties, each time it was beaten. The first weeks of a season only set the bar.
    const run: ConceptMatch[] = []; for (const m of bests) if (m.p > (run.at(-1)?.p ?? 0)) run.push(m);
    const world = new Set(run.map((m) => `${m.ec}:${m.key}:${m.side}`));
    const score = (m: ConceptMatch) => `${m.au} points came in Auto and ${m.te + m.en} in TeleOp.`;
    run.forEach((m, i) => {
      const was = run[i - 1], next = run[i + 1]; if (!was) return;
      const at = place(m.ec), stood = days(was.d, m.d), name = clean(where.get(m.ec)?.name ?? m.ev);
      out.push({
        id: `record-${m.d}`, kind: 'record', d: m.d, code: m.ec, ev: name, place: at, cs: from(m.ec, m.tm), win: m.tm, match: m, awards: [], big: { v: String(m.p), l: 'World record', gold: true },
        title: stood >= 14 ? `${joinNames(m.tm)} end a ${stood}-day world record with ${m.p} points` : `${joinNames(m.tm)} set the world record: ${m.p} points`,
        dek: `The best score of the season without penalties was ${was.p}`,
        body: [
          `${joinNames(m.tm)} scored ${m.p} points at ${name}${at ? ` in ${at}` : ''}, in a match without penalties. No alliance in the world had scored more this season. ${score(m)}`,
          `The record before was ${was.p}, set by ${joinNames(was.tm)} on ${day(was.d)}.`,
          next ? `This record ${days(m.d, next.d) === 1 ? 'stood for one day' : `stood for ${days(m.d, next.d)} days`}, until ${joinNames(next.tm)} scored ${next.p}.` : 'This record still stands.',
        ],
      });
    });

    // Own best scores: every one of the leading countries, the latest one of the others, the latest one of every state and province.
    const seen = new Set<string>();
    for (const m of [...country, ...states.filter((x) => x.rs)]) {
      const id = m.rc + m.rs, played = `${m.ec}:${m.key}:${m.side}`, leads = !m.rs && top.has(flag(m.rc));
      if (!m.rc || world.has(played) || (m.rs && seen.has(played)) || (seen.has(id) && !leads)) continue;
      seen.add(id); seen.add(played);
      const at = place(m.ec), name = clean(where.get(m.ec)?.name ?? m.ev), who = m.rs ? regionName(`${m.rc === 'USA' ? 'US' : 'CA'}${m.rs}`) : m.rc, land = COUNTRY[who] ?? who;
      out.push({
        id: `best-${m.d}-${who.toLowerCase().replace(/[^a-z]+/g, '-')}`, kind: 'record', d: m.d, code: m.ec, ev: name, place: at, cs: [...new Set([flag(m.rc), ...from(m.ec, m.tm)])], win: m.tm, match: m, awards: [], big: { v: String(m.p), l: `${who} best`, gold: false }, ...(m.rs && { local: true }),
        title: `${land.replace(/^t/, 'T')} ${/^the (N|U)/.test(land) && land.endsWith('s') ? 'have' : 'has'} a new best score: ${m.p} points`,
        dek: `${joinNames(m.tm)}, ${name}`,
        body: [`${joinNames(m.tm)} scored ${m.p} points at ${name}${at ? ` in ${at}` : ''}, in a match without penalties. ${score(m)}`, `The best score by a team from ${land} this season was ${m.was} before that.`],
      });
    }

    // Finished weeks. A week with a handful of events says nothing about the season.
    const weeks = new Map<number, { d: string; ev: number; n: number; sum: number; rows: number; best: ConceptMatch | null }>();
    for (const x of played) { const w = weekOf(season, x.d); if (w == null) continue; const k = weeks.get(w) ?? { d: x.d, ev: 0, n: 0, sum: 0, rows: 0, best: null }; k.d = x.d > k.d ? x.d : k.d; k.ev += x.ends; k.n += x.n; k.sum += x.sum; k.rows += x.rows; weeks.set(w, k); }
    for (const m of bests) { const k = weeks.get(weekOf(season, m.d) ?? -1); if (k && m.p > (k.best?.p ?? 0)) k.best = m; }
    const now = weekOf(season, new Date().toISOString().slice(0, 10));
    for (const [w, k] of weeks) {
      if (!k.best || k.ev < 5 || (now != null && w >= now)) continue;
      const avg = k.sum / k.rows, before = weeks.get(w - 1), gap = before && before.ev >= 5 ? Math.round(avg * 10) / 10 - Math.round(before.sum / before.rows * 10) / 10 : null;
      const trend = gap == null ? '' : Math.abs(gap) < .05 ? ', the same as the week before' : `, ${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'more' : 'less'} than the week before`;
      out.push({
        id: `week-${w}`, kind: 'week', d: k.d, code: null, ev: null, place: '', cs: [], win: k.best.tm, match: null, awards: [], big: { v: String(k.ev), l: 'events', gold: false },
        title: `Week ${w}: ${s(k.ev, 'event')}, ${s(k.n, 'match')}, best score ${k.best.p}`,
        dek: `The average alliance scored ${avg.toFixed(1)}${trend}`,
        body: [`Week ${w} of the season ended with ${s(k.ev, 'event')} and ${s(k.n, 'match')}.`, `The best score without penalties was ${k.best.p}, by ${joinNames(k.best.tm)} at ${clean(where.get(k.best.ec)?.name ?? k.best.ev)}.`, `The average alliance scored ${avg.toFixed(1)} points without penalties${trend}.`],
      });
    }
    for (const u of SITE_UPDATES) if (u.season === season) out.push({ id: `update-${u.id}`, kind: 'update', d: u.d, title: u.title, dek: u.dek, body: u.body, place: '', code: null, ev: null, cs: [], win: [], match: null, awards: [], big: { v: u.name, l: 'Update', gold: false }, go: { href: `/en/${season}${u.href}`, label: u.go } });
    const rank = (x: NewsItem) => (x.kind === 'update' ? 4 : x.big?.gold ? 3 : x.kind === 'week' ? 2 : x.kind === 'record' ? 1 : 0);
    return out.sort((a, b) => b.d.localeCompare(a.d) || rank(b) - rank(a) || a.id.localeCompare(b.id));
  }, (x) => (x.length ? 900 : 60));
}
