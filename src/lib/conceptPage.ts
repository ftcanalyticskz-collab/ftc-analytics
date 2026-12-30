import { getEventQuotas, getWorldsQuotas, type WorldsQuota } from './worldsQuota';
import { awardBanner } from './awardBanner';
import { existsSync, readFileSync } from 'node:fs';
import { UI, conceptify } from './conceptCopy';
import { join } from 'node:path';
import cityCoords from './cityCoords.json';
import { loadSeasonEvents } from './eventList';
import { eventPoints } from './advancePoints';
import { redChance } from '../../public/ui3/chance.js';
import { BOX, buildBracket } from './bracket';
import { getSeasonForecast } from './forecast';
import { DIVISION, getEventPage } from './event';
import { getOfficialAdvancement } from './officialAdvancement';
import { getEventStrength } from './eventStrength';
import { storedTeamRows } from './seasonStore';
import { advancesTo, eventAdvances, eventDifficulty, eventShortCode, eventTypeGroup, eventTypeLabel } from './eventTypes';
import { countryCode } from './flags';
import { getEventOverride } from './adminStore';
import { getAwards, getLeague } from './providers/ftcEvents';
import { getConceptCountries, getConceptData, getConceptTeam, getEventDetail, logoExt, type ConceptData } from './conceptData';
import { CURRENT_SEASON, SEASONS, isKnownSeason, seasonInfo } from './seasons';
import { weekOf } from './seasonWeeks';
import type { MatchRecord } from './types';
import { utcMs, youtubeId } from './videoClock';
import { getNews, newsCountries, type NewsItem } from './news';

/**
 * Главная страница сайта: шаблон концепта (`src/concept/template.html`),
 * заполненный данными сезона. Своя разметка и свои скрипты целиком, без
 * оболочки старого сайта -- поэтому это route handler, а не page.tsx.
 */

const DIR = join(process.cwd(), 'src', 'concept');
let template: string | null = null;
let worlds: Record<string, { n: number }[]> = {};
let world: Record<string, string> | null = null;

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const n0 = (v: number) => v.toLocaleString('en-US');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Wherever an event is named, its name opens the event. */
const evLink = (season: number, code: string | null | undefined, name: string) => (code ? `<a class="evl" href="/en/${season}/events/${encodeURIComponent(code)}">${esc(name)}</a>` : esc(name));
const longDate = (iso: string | null) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${+d} ${MONTHS[+m - 1]} ${y}`;
};
/** A team's logo: a 96 px copy for lists (`scripts/small-logos.mjs`), the original where it stands large. */
const logo = (n: number, ext: string | null) => (ext ? `/team-logos/s/${n}.webp` : `/api/avatar/${n}`);
const logoBig = (n: number, ext: string | null) => (ext ? `/team-logos/${n}.${ext}` : `/api/avatar/${n}`);

// В разработке шаблон перечитывается, чтобы правка была видна сразу.
function load() {
  if (!template || process.env.NODE_ENV !== 'production') {
    template = readFileSync(join(DIR, 'template.html'), 'utf8');
    worlds = JSON.parse(readFileSync(join(DIR, 'worlds.json'), 'utf8'));
    world = JSON.parse(readFileSync(join(DIR, 'world.json'), 'utf8'));
  }
}

/*
 * Заголовки ответа для страниц нового дизайна. CSP: скрипты только свои и
 * three.js с jsDelivr, шрифты Google, картинки только свои; страницу нельзя
 * встроить в чужую, нельзя подменить <base> и отправить форму на чужой адрес.
 * 'unsafe-inline' нужен, пока скрипты страниц встроены в HTML.
 */
export const PAGE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
  'Content-Security-Policy': [
    "default-src 'self'",
    // The event stream window: YouTube without cookies and Twitch, nothing else may be framed.
    'frame-src https://www.youtube-nocookie.com https://player.twitch.tv',
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/three@0.172.0/ https://cdn.jsdelivr.net/npm/gsap@3.12.5/",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' blob: https://cdn.jsdelivr.net/npm/three@0.172.0/",
    "worker-src 'self' blob:",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; '),
};

export async function renderConcept(season: number): Promise<string> {
  load();
  // База бывает занята на секунды (общий пул на 5 соединений): одна повторная попытка вместо ошибки 500.
  const D = await getConceptData(season).catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(() => getConceptData(season)));
  const info = seasonInfo(season);
  // Проход по сезону не закончен: числа верные, но мир не весь.
  const partial = !!D.progress && D.progress.total > 0 && D.progress.scanned < D.progress.total * 0.95;

  // The championship of the season before the chosen one.
  const past = worlds[season - 1] ?? [], then = seasonInfo(season - 1);
  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — ${info.game} ${info.years} world rankings`),
    DESC: esc(`Every FIRST Tech Challenge team of the ${info.years} ${info.game} season, ranked on penalty-free OPR, with top matches and season records.`),
    PICK: pick(season),
    EYEBROW: `${esc(info.game)} &middot; ${esc(info.years)} season`,
    ASOF: D.empty
      ? 'This season has not been loaded into the site yet.'
      : partial
        ? `Only ${D.progress!.scanned} of this season&rsquo;s ${D.progress!.total} events are loaded so far, so this ranking is partial.`
        : `Read from FIRST&rsquo;s own event records, through the last event played on ${esc(longDate(D.asOf))}.${season === 2020 ? ' Most events were remote: one robot played alone, so its figure there is its average score.' : ''}`,
    COUNTERS: counters(D),
    LEAD: leadCard(D),
    CAPTION: esc(`The ${D.top.length} highest penalty-free OPR figures of the ${info.years} ${info.game} season, with each team's phase split, record, best match and the event the figure comes from. Every measure column can be sorted.`),
    BOARDN: D.empty ? 'No teams loaded yet' : `${n0(D.teams)} teams${partial ? ' loaded so far' : ''}`,
    PULSEARIA: esc(`Events finishing each day: ${D.pulse.map(([d, c]) => `${d}: ${c}`).join(', ')}.`),
    SEASON: String(season),
    WORLDS: `${then.game}, ${then.years}, Houston, April ${season}`,
    NAVRATING: 'aria-current="page"',
    FOOT: `<p>Every figure is read from FIRST&rsquo;s official event records, through the site&rsquo;s own database${D.asOf ? `, last event ${esc(longDate(D.asOf))}` : ''}. Team logos and robot photographs belong to the teams.</p>`,
    DATA: JSON.stringify({ ...D, hou: past.map((t) => ({ ...t, g: logoExt(t.n) })), winRate: D.leader?.winRate ?? [], awards: D.leader?.awards ?? [],
      seasons: SEASONS.map((x) => ({ y: x.season, t: x.years, g: x.game, l: x.logo })) })
      .replace(/</g, '\\u003c'),
  };

  let html = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  // Модель поля -- поле сезона 2026-27; под другим сезоном она была бы неправдой.
  // The spring of 2020 and 2021 had no championship, and FIRST's records start with 2019-20: no carousel then.
  if (!past.length) html = html.replace(/<!--WORLDS-->[\s\S]*?<!--\/WORLDS-->/, '<div id="tick" hidden><div class="tick-nav"><button id="dv-play"></button></div><div id="dvs-win"><div id="dvs"></div></div></div>');
  html = html.replace('<!--REGWR-->', () => wrDialog('Region Wrapped', `data-card="${esc(`${info.years} ${info.game}`)}"`, 'Picture of the best matches by region; the table above says the same'));
  if (season !== 2026) html = html.replace(/<!--FIELD-->[\s\S]*?<!--\/FIELD-->/, '');
  return html;
}

function pick(season: number, page = 'rating'): string {
  const cur = seasonInfo(season);
  const item = (s: (typeof SEASONS)[number]) => `
        <li role="none">
          <a role="menuitemradio" aria-checked="${s.season === season}" href="/en/${s.season}/${page}">
            <img src="${s.logo}" alt="" width="34" height="34" loading="lazy">
            <span class="yr">${esc(s.years)}</span>
            <span class="gm">${esc(s.game)}</span>
            <svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M20 6L9 17l-5-5"></path></svg>
          </a>
        </li>`;
  return `<div class="pick">
      <button type="button" id="pick-b" aria-haspopup="true" aria-expanded="false" aria-label="Season">
        <img src="${cur.logo}" alt="" width="22" height="22">
        <span>${esc(cur.years)}</span>
        <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
      </button>
      <ul class="pick-list" id="pick-l" role="menu" hidden>${SEASONS.map(item).join('')}
      </ul>
    </div>`;
}

function counters(D: ConceptData): string {
  const c = (dt: string, dd: string, small: string) =>
    `<div class="counter"><dt>${dt}</dt>${dd}${small}</div>`;
  const parts = [
    c('Teams ranked', `<dd class="nums" data-count="${D.teams}">${n0(D.teams)}</dd>`, '<small>with at least one scored match</small>'),
    c('Events counted', `<dd class="nums" data-count="${D.events}">${n0(D.events)}</dd>`, '<small>qualifiers, league play, championships</small>'),
  ];
  if (D.houston && D.houston.slots > 0) {
    const pct = Math.min(100, (D.houston.secured / D.houston.slots) * 100).toFixed(1);
    parts.push(c('Houston seats taken',
      `<dd class="nums"><span data-count="${D.houston.secured}">${D.houston.secured}</span> <em>/ ${D.houston.slots}</em></dd>`,
      `<div class="seats"><i class="grow" data-w="${pct}"></i></div>`));
  }
  return `<dl class="counters">${parts.join('')}</dl>`;
}

function leadCard(D: ConceptData): string {
  const t = D.top[0];
  if (!t) {
    // Пусто: та же карточка и тот же размер, одна понятная фраза и куда идти.
    return `<article class="lead-card lead-empty">
          <p class="le-tag">#1 in world</p>
          <p class="le-h">No ranking yet</p>
          <p class="le-p">This season&rsquo;s results are not in the site yet. The ranking appears here after the first scored event.</p>
          <a class="le-a" href="/en/2025/rating">See the 2025-26 ranking &rarr;</a>
        </article>`;
  }
  const where = [t.ct, t.s].filter(Boolean).join(', ');
  const pct = (v: number) => (t.np > 0 ? ((v / t.np) * 100).toFixed(1) : '0');
  const record = `${t.w}&ndash;${t.l}${t.t ? `&ndash;${t.t}` : ''}`;
  const shot = D.leader?.photo
    ? `<img src="${D.leader.photo}" alt="Team ${t.n}'s robot" width="1440" height="1440">`
    // Фото нет -- крупно эмблема команды, а не чужой робот.
    : `<img src="${logoBig(t.n, t.lg)}" alt="${esc(t.m)} team logo" width="240" height="240" style="object-fit:contain;padding:18%;background:rgba(255,255,255,.04)">`;
  const igIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"></rect><circle cx="12" cy="12" r="4.2"></circle><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"></circle></svg>';
  const ig = D.leader?.instagram
    ? `<a class="ig" href="${esc(D.leader.instagram)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t.m)} on Instagram">${igIcon}</a>`
    : '';
  const stat = (k: string, v: string) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const stats = [stat('Record', `<b>${record}</b>`),
    t.mx != null ? stat('Best match', String(t.mx)) : '', t.avg != null ? stat('Average', String(t.avg)) : ''].join('');
  // Карточка вокруг фото робота: фото сверху во всю ширину, под ним цифры.
  return `<article class="lead-card">
          <div class="lead-shot">${shot}<span class="lead-rank">#1 in world</span>${ig}</div>
          <div class="lead-body">
            <div class="lead-top">
              <span class="lead-crest"><img src="${logo(t.n, t.lg)}" alt="${esc(t.m)} team logo" width="46" height="46"></span>
              <div><a class="lead-name" href="/en/${D.season}/teams/${t.n}">${esc(t.m)}</a>
              <div class="lead-no"><a class="evl" href="/en/${D.season}/teams/${t.n}" tabindex="-1"><b class="t-no">${t.n}</b></a>${where ? ` &middot; ${esc(where)}` : ''}</div></div>
            </div>
            <div class="lead-figure"><span class="v" data-count="${t.np}" data-dec="1">${t.np.toFixed(1)}</span><span class="k">npOPR</span></div>
            <div class="stack" role="img" aria-label="Penalty-free OPR by phase: autonomous ${t.au}, driver-controlled ${t.te}, endgame ${t.en}">
              <i class="grow" style="background:var(--s-auto)" data-w="${pct(t.au)}"></i>
              <i class="grow" style="background:var(--s-tele)" data-w="${pct(t.te)}"></i>
              <i class="grow" style="background:var(--s-end)" data-w="${pct(t.en)}"></i>
            </div>
            <div class="legend">
              <span><i class="sw" style="background:var(--s-auto)"></i>Auto <b>${t.au}</b></span>
              <span><i class="sw" style="background:var(--s-tele)"></i>TeleOp <b>${t.te}</b></span>
              <span><i class="sw" style="background:var(--s-end)"></i>Endgame <b>${t.en}</b></span>
            </div>
            <dl class="lead-stats">${stats}</dl>
            <p class="lead-foot">${evLink(D.season, t.ec, t.ev)}${t.ed ? ` &middot; ${esc(longDate(t.ed))}` : ''}</p>
          </div>
        </article>`;
}



/* ---- Значения турнира: код типа, ставка, сила состава. Одинаковы в списке и на странице турнира. ---- */
const TYPE_CODE: Record<string, string> = { NonAdvancement: 'NA', Kickoff: 'KO', DemoExhibition: 'DE', VolunteerSignup: 'VS' };
const typeMark = (type: string | null) => {
  const label = type ? eventTypeLabel(type) : 'Other', w = eventDifficulty(type) ?? 0;
  const known = Object.entries(TYPE_CODE).find(([k]) => eventTypeLabel(k) === label)?.[1];
  return { label, code: (type && eventShortCode(type)) ?? known ?? label.slice(0, 2).toUpperCase(),
    tone: w >= 9 ? 'g' : w >= 8 ? 'h' : w >= 4 ? 'm' : 'l',
    // Premier в общем каталоге групп не назван, но места дальше раздаёт -- значит, официальный.
    group: !type ? 'other' : eventAdvances(type) ? 'official' : eventTypeGroup(type) };
};
const typeBadge = (m: ReturnType<typeof typeMark>) => `<abbr class="tyb ${m.tone}" title="${esc(m.label)}">${esc(m.code)}</abbr>`;
const star = (kind: 'team' | 'event', id: string | number, name: string) =>
  `<button class="star" type="button" data-fav="${kind}" data-id="${esc(id)}" data-name="${esc(name)}" aria-pressed="false" aria-label="Add ${esc(name)} to favourites"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z"/></svg></button>`;

/* Знаки наград: один контур на вид, чтобы их узнавали без чтения. */
const AWARD_ICON: [RegExp, string][] = [
  [/^Inspire/, 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z'],
  [/^Winning/, 'M7 4h10v5a5 5 0 01-10 0zM7 6H4a3.5 3.5 0 003.4 4.4M17 6h3a3.5 3.5 0 01-3.4 4.4M12 14v4M8 20h8'],
  [/^Finalist/, 'M8 3l4 6 4-6M12 9a5.5 5.5 0 100 11 5.5 5.5 0 000-11z'],
  [/^Control/, 'M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'],
  [/^Think/, 'M5 4h6a2 2 0 011 2v14a2 2 0 00-2-1H5zM19 4h-6a2 2 0 00-1 2v14a2 2 0 012-1h5z'],
  [/^(Connect|Reach)/, 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1'],
  [/^Motivate/, 'M4 10v4h3l8 4V6l-8 4zM18 9.5a4 4 0 010 5'],
  [/^Innovate/, 'M9 18h6M10 21h4M8.5 15a6 6 0 117 0c-.6.6-.9 1.2-1 2h-5c-.1-.8-.4-1.4-1-2z'],
  [/^Design/, 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3'],
  [/^Top Ranked/, 'M9 20V8h6v12M3 20v-7h6M21 20v-5h-6'],
  [/^Dean/, 'M12 4a4 4 0 100 8 4 4 0 000-8zM5 20a7 7 0 0114 0'],
];
const wrDialog = (title: string, data: string, alt: string) => `<dialog class="ctd wr-d" aria-label="${esc(title)}"><div class="ctd-card"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="wr" ${data}><h2>${esc(title)}</h2><canvas width="1080" height="1440" role="img" aria-label="${esc(alt)}"></canvas><div class="wr-s"><div class="wr-b"><button type="button">Download PNG</button><button type="button">Share</button></div><p aria-live="polite"></p></div></div></div></dialog>`;
/** One match: number, both scores as bars with their ranking points, then the two alliances. The winner's side is in full colour. */
const matchRow = (o: { attrs: string; no: string; res?: string | null; at?: string; pct?: number | null; r: number | null; b: number | null; rrp?: number | null; brp?: number | null; red: string; blue: string }) => {
  const done = o.r != null && o.b != null, top = Math.max(o.r ?? 0, o.b ?? 0, 1), won = (a: number | null, c: number | null) => (done && a! > c! ? ' won' : '');
  const bar = (c: 'red' | 'blue', v: number | null, w: string, rp?: number | null) => `<span class="sb ${c}${w}"><i style="width:${Math.max(3, Math.round((v ?? 0) / top * 100))}%"></i><b><span class="sr">${c === 'red' ? 'Red' : 'Blue'} </span>${v ?? '&ndash;'}</b></span><small>${rp != null ? `${rp}<span class="sr"> ranking points</span>` : ''}</small>`;
  const pc = (c: 'red' | 'blue', v: number) => `<span class="sb ${c}"><i style="width:${v}%"></i><b><span class="sr">${c === 'red' ? 'Red' : 'Blue'} </span>${v}%</b></span>`;
  return `<div class="cr-m" ${o.attrs}><span class="cr-no">${o.no}${!done && o.pct != null && o.at ? `<small>${o.at}</small>` : ''}${o.res ? `<i class="cr-res ${o.res}"></i><span class="sr">${o.res === 'W' ? 'Won' : o.res === 'L' ? 'Lost' : 'Tie'}</span>` : ''}</span>
    ${done ? `<button class="cr-sc mx-open" type="button" aria-label="Score breakdown of ${o.no}: red ${o.r}, blue ${o.b}">${bar('red', o.r, won(o.r, o.b), o.rrp)}${bar('blue', o.b, won(o.b, o.r), o.brp)}</button>` : o.pct != null ? `<span class="cr-sc cr-pc"><span class="sr">Win chance: </span>${pc('red', o.pct)}${pc('blue', 100 - o.pct)}</span>` : `<span class="cr-at">${o.at ?? 'To play'}</span>`}
    <span class="cr-al red${won(o.r, o.b)}">${o.red}</span><span class="cr-al blue${won(o.b, o.r)}">${o.blue}</span></div>`;
};
const matchHead = (rp: boolean) => `<div class="cr-hd" aria-hidden="true"><span>Match</span><span>Result${rp ? '<small>RP</small>' : ''}</span><span class="red">Red alliance</span><span class="blue">Blue alliance</span></div>`;
const awardIcon = (k: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${AWARD_ICON.find(([re]) => re.test(k))?.[1] ?? AWARD_ICON[2][1]}"/></svg>`;
const TAB_ICON: Record<string, string> = { lg: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', live: 'M12 14a2 2 0 100-4 2 2 0 000 4zM7.8 16.2a6 6 0 010-8.4M16.2 7.8a6 6 0 010 8.4M4.9 19.1a10 10 0 010-14.2M19.1 4.9a10 10 0 010 14.2', next: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', done: 'M4 12.5l5 5L20 6.5', ch: 'M7 4h10v5a5 5 0 01-10 0zM7 6H4a3.5 3.5 0 003.4 4.4M17 6h3a3.5 3.5 0 01-3.4 4.4M12 14v4M8 20h8', all: 'M4 6h16M4 12h16M4 18h16', top: 'M5 20v-7M12 20V4M19 20v-11', adv: 'M4 18L10 12l4 4 6-8M15 8h5v5', tools: 'M4 7h9M19 7h1M4 17h1M11 17h9M13.5 7a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M5.5 17a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0', rank: 'M5 20v-7M12 20V4M19 20v-11', qual: 'M6 21V4h12l-3 4.5 3 4.5H6', sc: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.3 15.3L21 21', po: 'M4 5h6v6h5M4 19h6v-8M15 11h5', al: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20a6 6 0 0112 0M16 4.5a3.5 3.5 0 010 6.3M18 14.6a6 6 0 013 5.4', aw: 'M7 4h10v5a5 5 0 01-10 0zM7 6H4a3.5 3.5 0 003.4 4.4M17 6h3a3.5 3.5 0 01-3.4 4.4M12 14v4M8 20h8' };
/** The stream FIRST lists for an event: a player for YouTube and Twitch, a plain link for anything else. */
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
export const streamEmbed = (raw: string | null | undefined): { url: string; src: string | null; site: string } | null => {
  let u: URL; try { u = new URL(raw ?? ''); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, ''), yt = /^(youtube\.com|youtu\.be)$/.test(host), tw = host === 'twitch.tv', id = youtubeId(raw);
  const vid = /^\/videos\/(\d+)/.exec(u.pathname)?.[1], ch = /^\/(\w+)\/?$/.exec(u.pathname)?.[1];
  const src = id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : tw && (vid || ch) ? `https://player.twitch.tv/?${vid ? `video=${vid}` : `channel=${ch}`}&parent={host}` : null;
  return { url: u.href, src, site: yt ? 'YouTube' : tw ? 'Twitch' : host };
};
const streamButton = (raw: string | null | undefined, name: string, live: boolean) => {
  const s = streamEmbed(raw); if (!s) return ''; const say = live ? 'Watch live' : 'Watch stream';
  return s.src ? `<button class="st-b${live ? ' on' : ''}" type="button" aria-haspopup="dialog" data-src="${esc(s.src)}">${PLAY}${say}</button><dialog class="ctd st-d" aria-label="${esc(name)}, stream"><div class="ctd-card"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2>${esc(name)}</h2><iframe title="${esc(name)}, stream" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><p>If the player stays empty, <a href="${esc(s.url)}" target="_blank" rel="noopener">open it on ${s.site}</a>.</p></div></dialog>`
    : `<a class="st-b${live ? ' on' : ''}" href="${esc(s.url)}" target="_blank" rel="noopener">${PLAY}${say}</a>`;
};
const awardTone = (k: string) => (k.startsWith('Inspire') ? 'g' : k.startsWith('Winning') ? 'h' : k.startsWith('Finalist') ? 'm' : 'l');
const awardOf = (raw: { name: string; series: number }) => {
  const b = { ...raw, name: raw.name.replace(/<[^>]+>/g, '') };
  const al = /(Winning|Finalist) Alliance/.exec(b.name), div = /^(.*?) Division /.exec(b.name)?.[1];
  const kind = al ? al[0] : b.name.replace(/ sponsored by.*$/i, '').replace(/ (2nd|3rd) Place$/, '').replace(/^Dean.s List.*$/, "Dean's List");
  const role = al ? b.name.split(' - ')[1]?.replace(/ Team Selected| Team/i, ' pick').toLowerCase() : b.series > 1 ? `${b.series === 2 ? '2nd' : b.series === 3 ? '3rd' : `${b.series}th`} place` : '';
  return { kind, note: [div ? `${div} Division` : '', role].filter(Boolean).join(', ') };
};
const awardPill = (b: { name: string; series: number }) => { const a = awardOf(b);
  return `<span class="aw-p ${awardTone(a.kind)}" data-k="${esc(a.kind)}">${awardIcon(a.kind)}<b>${esc(a.kind.replace(/ Award$/, ''))}</b>${a.note ? `<small>${esc(a.note)}</small>` : ''}</span>`; };

/**
 * Турниры сезона (концепт): календарь по неделям, фильтры и пять вкладок. Весь сезон
 * уходит в страницу одним списком, поэтому фильтры отвечают сразу, без запросов.
 */
export async function renderEvents(season: number): Promise<string> {
  load();
  const info = seasonInfo(season);
  const [list, power, stats] = await Promise.all([loadSeasonEvents(season).catch(() => null), getEventStrength(season).catch(() => new Map()), storedTeamRows(season, 'All').catch(() => null)]);
  // Лучший робот каждого турнира по npOPR: у лиговых встреч нет плей-офф и победителя.
  const best = new Map<string, { n: number; m: string; o: number }>();
  const field = new Map<string, number>(); for (const r of stats ?? []) field.set(r.eventCode, (field.get(r.eventCode) ?? 0) + 1);
  for (const r of stats ?? []) if (r.npOpr != null && r.npOpr > (best.get(r.eventCode)?.o ?? 0)) best.set(r.eventCode, { n: r.teamNumber, m: r.name ?? `Team ${r.teamNumber}`, o: r.npOpr });
  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — ${info.game} ${info.years} events`),
    DESC: esc(`Every FIRST Tech Challenge event of the ${info.years} season: live, upcoming and finished, by country, region and type.`),
    PICK: pick(season, 'events'), SEASON: String(season),
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">')).replace(/(<a class="tab" href="[^"]*#events")/, '$1 aria-current="page"');
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  // The last day is still running, but FIRST has already named the winner: the event is over. Whoever answers late counts next time.
  const over = new Set<string>();
  await Promise.race([Promise.all((list ?? []).filter((e) => e.activity === 'live').map((e) => getAwards(season, e.code).then((a) => { if (a.some((x) => /^Winning Alliance/.test(x.name))) over.add(e.code); }, () => {}))), new Promise((r) => setTimeout(r, 1200))]);
  const rows = (list ?? []).map((e) => { const m = typeMark(e.type), lv = power.get(e.code), top = best.get(e.code);
    return { k: e.code, n: e.name, t: m.label, x: m.code, o: m.tone, g: m.group, ch: /championship/i.test(e.type ?? ''), wk: weekOf(season, e.start), lv: lv?.level ?? null, av: lv ? Math.round(lv.average * 10) / 10 : null, st: streamEmbed(e.stream) ? 1 : 0, pr: lv?.provisional ? 1 : 0, b1: top ? { n: top.n, m: top.m, o: top.o.toFixed(1), g: logoExt(top.n) } : null,
      a: e.start, b: e.end, ci: e.city, s: e.state, co: e.country, c: countryCode(e.country)?.toLowerCase() ?? null, v: over.has(e.code) ? 'completed' : e.activity, tm: field.get(e.code) ?? 0 }; });
  const live = rows.filter((r) => r.v === 'live' && r.g !== 'social');
  const games = rows.filter((r) => r.g !== 'social'), where = new Set(games.map((r) => r.co).filter(Boolean)).size;
  const sel = (id: string, label: string) => `<label class="fsel"><span>${label}</span><select id="${id}" aria-label="${label}"></select></label>`;
  const body = rows.length ? `
    <section class="wrap evp">
      <div class="fp-top"><div><h1><span class="ln"><span>Events</span></span></h1><p class="lede">${n0(games.length)} events, ${where} countries</p></div>
        <div class="fp-f"><label for="ev-q">Find an event</label><input id="ev-q" type="search" placeholder="Name, code or city" autocomplete="off" spellcheck="false"></div></div>
      ${live.length ? `<div id="ev-live"><div class="lv-h"><h2>Today</h2></div><div class="lv">${live.slice(0, 2).map(() => '<a aria-hidden="true"><b class="lv-n">&nbsp;</b><span class="er-l">&nbsp;</span><div></div></a>').join('')}</div></div>` : '<div id="ev-live" hidden></div>'}
      <div class="ev-bar"><div class="ev-tabs ic" id="ev-tabs" role="tablist" aria-label="Events by state">${([['live', 'Today'], ['next', '<span class="lg">Upcoming</span><span class="sm">Next</span>'], ['done', 'Finished'], ['top', 'Ranking'], ['ch', '<span class="lg">Championships</span><span class="sm">Champs</span>'], ['all', 'All']] as const).map(([k, l]) => `<button type="button" role="tab" data-t="${k}" aria-controls="ev-list" aria-selected="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TAB_ICON[k]}"/></svg><span>${l}</span><b></b></button>`).join('')}</div></div>
      <div class="ev-f" id="ev-f" role="group" aria-label="Filters">
        ${sel('ev-co', 'Country')}${sel('ev-st', 'State or region').replace('class="fsel"', 'class="fsel" hidden')}${sel('ev-w', 'Week')}<button class="dd" id="ev-ty" type="button" aria-haspopup="dialog"></button>
        <button class="ev-tg" id="ev-fv" type="button" aria-pressed="false">Favourites <b>0</b></button>
        <button class="fclear" id="ev-clear" type="button" hidden>Clear filters</button>
      </div>
      <div id="ev-list" role="tabpanel" aria-label="Events">
        <div class="ev-rows" id="ev-rows"></div>
        <p class="ev-legend" id="ev-lg">Level runs from 1 to 10: how strong the teams were, from their npOPR. npOPR is how many points a robot adds, without fouls.</p>
        <nav class="pager" id="ev-pager" aria-label="Event pages">
          <button type="button" data-go="first" aria-label="First page">&laquo;</button><button type="button" data-go="prev" aria-label="Previous page">&larr;</button>
          <span class="pager-at">Page <b id="ev-pg">1</b> / <span id="ev-pgs">1</span></span>
          <button type="button" data-go="next" aria-label="Next page">&rarr;</button><button type="button" data-go="last" aria-label="Last page">&raquo;</button>
        </nav>
      </div>
      <script type="application/json" id="ev-data">${JSON.stringify({ season, rows }).replace(/</g, '\\u003c')}</script>
    </section>` : `<section class="wrap evp"><h1>Events</h1><p class="lede">${list ? 'FIRST has not published events for this season.' : 'The FIRST event list is not answering. Reload the page in a minute.'}</p></section>`;
  return `${head}<main id="main">${body}${footer}</main>
${shared}
${rows.length ? `<script type="module" src="${UI}/events.js"></script>` : ''}
</body>
</html>`;
}

/** Избранное (концепт): сервер отдаёт каркас, список приходит из браузера читателя. */
export function renderFavourites(season: number): string {
  load();
  const fill: Record<string, string> = { TITLE: 'FTC Analytics — favourites', DESC: 'The teams and events you follow: world rank, last event, next event and match.', PICK: pick(season, 'favourites'), SEASON: String(season) };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  return `${t.slice(0, t.indexOf('<main id="main">'))}<main id="main"><section class="wrap fp">
      <div class="fp-top"><h1><span class="ln"><span>Favourites</span></span></h1>
        <div class="fp-f"><label for="fp-q">Add a team or an event</label><input id="fp-q" type="search" placeholder="Name, number or city" autocomplete="off" spellcheck="false"><div id="fp-r"></div></div></div>
      <p id="fp-n" role="status"></p>
      <div id="fp-t"><p class="lede">Loading your teams&hellip;</p></div><div id="fp-e"></div>
      <noscript><p class="lede">Favourites are kept in the browser and need JavaScript.</p></noscript>
    </section>${t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0]}</main>
${t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0]}
<script type="module" src="${UI}/favourites.js"></script>
</body>
</html>`;
}

/** A wrong address: the usual page with its menu and search, not a bare line of text. */
export function missing(season: number, what: string): Response {
  load();
  const year = isKnownSeason(season) ? season : CURRENT_SEASON;
  const fill: Record<string, string> = { TITLE: `${esc(what)} — FTC Analytics`, DESC: 'This address leads nowhere.', PICK: pick(year, 'rating'), SEASON: String(year) };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '').replace('</head>', '<meta name="robots" content="noindex"></head>');
  const html = `${t.slice(0, t.indexOf('<main id="main">'))}<main id="main"><section class="wrap fp"><h1><span class="ln"><span>${esc(what)}</span></span></h1>
      <p class="lede">The number or the link may be wrong, or the season is a different one. Try the search, or go to the <a href="/en/${year}/rating" style="color:inherit">rating</a> or the <a href="/en/${year}/events" style="color:inherit">events</a>.</p></section>${t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0]}</main>
${t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0]}
</body>
</html>`;
  return new Response(conceptify(html, 'doc'), { status: 404, headers: { ...PAGE_HEADERS, 'Cache-Control': 'no-store' } });
}

/** Match Analysis, two matches on one clock: the frame only; the matches and the players come in the browser, nothing is asked from YouTube before the click. */
export function renderClock(season: number): string {
  load();
  const fill: Record<string, string> = { TITLE: 'Match Analysis — FTC Analytics', DESC: 'Two FIRST Tech Challenge matches side by side on one match clock. See where the points are won.', PICK: pick(season, 'clock'), SEASON: String(season) };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  return `${t.slice(0, t.indexOf('<main id="main">'))}<main id="main"><link rel="stylesheet" href="${UI}/clock.css"><section class="wrap sk">
      <div class="sk-top"><div><h1><span class="ln"><span>Match Analysis</span></span></h1><p>Two matches start on the same second. Watch where the points are won.</p></div><div class="sk-clk"><b id="sk-clk">2:30</b><span id="sk-ph">Auto</span></div></div>
      <div class="sk-duo"><article id="sk-A"></article><article id="sk-B"></article></div>
      <div class="sk-ctl"><button id="sk-play" type="button" disabled>Play both</button><button type="button" data-j="-10" aria-label="Back 10 seconds">-10 s</button><button type="button" data-j="10" aria-label="Forward 10 seconds">+10 s</button><button id="sk-link" type="button">Copy link</button></div>
      <div class="sk-trk" id="sk-trk" role="slider" tabindex="0" aria-label="Match time" aria-valuemin="0"></div><p id="sk-msg" role="status">Loading matches&hellip;</p>
      <details class="sk-sync"><summary>Videos out of step?</summary><div id="sk-sync"></div></details>
      <div id="sk-gap" hidden><h2>Where the gap is</h2><p id="sk-say"></p><ul class="sk-cmp" id="sk-cmp"></ul></div>
      <div class="sk-pick"><div class="sk-ph"><h2 id="sk-pt">Best matches with video</h2><form id="sk-f" role="search"><label for="sk-q">Find a match</label><input id="sk-q" type="search" maxlength="60" placeholder="Team or event" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="sk-r" aria-autocomplete="list"><ul id="sk-r" role="listbox" aria-label="Teams and events" hidden></ul></form></div><div class="sk-on" id="sk-on" hidden></div><ul class="sk-li" id="sk-li"></ul><button id="sk-more" type="button" hidden>Show more</button></div>
      <noscript><p class="lede">This page plays video and needs JavaScript.</p></noscript>
    </section>${t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0]}</main>
${t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0]}
<script type="module" src="${UI}/clock.js"></script>
</body>
</html>`;
}

const flagFiles = new Map<string, boolean>();
const hasFlag = (c?: string) => { if (!c) return false; if (!flagFiles.has(c)) flagFiles.set(c, existsSync(join(process.cwd(), 'public', 'flags', `${c}-960.webp`))); return flagFiles.get(c)!; };
/** The picture of a story is its result: the scoreboard of the match, or the figure itself. */
function newsArt(x: NewsItem, big = false): string {
  const faces = (tm: { n: number; g: string | null }[]) => `<span class="nw-lg">${tm.slice(0, 3).map((t) => `<img src="${(big ? logoBig : logo)(t.n, t.g)}" alt="" width="${big ? 72 : 32}" height="${big ? 72 : 32}" loading="lazy">`).join('')}</span>`;
  const m = x.match;
  if (x.kind === 'result' && m?.o) {
    const side = (red: boolean) => { const mine = (m.side === 'red') === red, a = mine ? m : m.o!; return `<span class="${red ? 'r' : 'b'}${mine ? ' won' : ''}">${faces(a.tm)}<b>${a.tot}</b></span>`; };
    return `<span class="nw-art sc" aria-hidden="true">${side(true)}${side(false)}</span>`;
  }
  // An update shows the page it is about: a real shot of it.
  if (x.kind === 'update') return `<span class="nw-art fr"><img src="/ui3/n/${x.id}-480.webp" alt="" width="480" height="270" loading="lazy"></span>`;
  // A record carries the flag of the country that holds it.
  if (x.kind === 'record' && hasFlag(x.cs[0])) return `<span class="nw-art fl${x.big?.gold ? ' gold' : ''}" aria-hidden="true"><img class="${x.cs[0]}" src="/flags/${x.cs[0]}-${big ? 960 : 480}.webp" alt="" width="960" height="640" loading="lazy"><span>${faces(x.win)}<b>${esc(x.big?.v)}</b></span></span>`;
  return `<span class="nw-art${x.big?.gold ? ' gold' : ''}${x.kind === 'week' ? ' wk' : ''}" aria-hidden="true">${x.win.length && x.kind !== 'week' ? faces(x.win) : ''}${x.big ? `<b>${esc(x.big.v)}</b>${big || x.kind === 'week' ? `<small>${esc(x.big.l)}</small>` : ''}` : '<small>Winning alliance</small>'}</span>`;
}
/** Original frames of the final board, given by hand: `<event>-<match key>.webp`, 1600 by 900. A record without one keeps the drawn picture. */
const FRAMES = new Set(['USORSFM2-qualification-0-8']);
const newsFrame = (x: NewsItem, sizes = '(max-width: 760px) 100vw, 860px') => { const f = x.match ? `${x.match.ec}-${x.match.key.replaceAll(':', '-')}` : ''; return x.kind === 'record' && FRAMES.has(f) ? `<span class="nw-art fr"><img src="/ui3/n/${f}.webp" srcset="/ui3/n/${f}-480.webp 480w, /ui3/n/${f}.webp 1600w" sizes="${sizes}" alt="Final board: ${esc(x.match!.no)}, ${esc(x.ev ?? '')}" width="1600" height="900"></span>` : null; };
const newsTags = (x: NewsItem) => [x.kind === 'result' ? 'results' : x.kind === 'record' ? 'records' : x.kind === 'update' ? 'updates' : 'weeks', x.awards.some((a) => /^Inspire/.test(a.name)) ? 'awards' : ''].filter(Boolean).join(' ');
const newsLabel = (x: NewsItem) => `<span class="nw-k${x.big?.gold ? ' gold' : ''}">${x.cs[0] ? `<img src="/flags/${x.cs[0]}-40.png" alt="" width="20" height="14" loading="lazy">` : ''}${esc(x.kind === 'result' ? 'Result' : x.kind === 'week' ? 'Week' : x.kind === 'update' ? 'Site update' : x.big?.l)}${x.place ? `<i>${esc(x.place)}</i>` : ''}</span>`;
/** The countries a story is filed under: where it was played or whose best it is. A partner from abroad does not move it; a world record is news in every country of its teams. */
const newsLands = (x: NewsItem) => (x.big?.gold ? x.cs : x.cs.slice(0, 1));
/** What the search on the News page looks through besides the headline. */
const newsData = (x: NewsItem) => `data-k="${newsTags(x)}" data-c="${newsLands(x).join(' ')}" data-q="${esc([x.ev, x.code, x.place, ...[...x.win, ...x.awards, ...(x.match?.o?.tm ?? [])].map((t) => `${t.n} ${t.m}`)].filter(Boolean).join(' ').toLowerCase())}"`;
/** In the list the day stands above its stories, elsewhere on the card. */
const newsCard = (season: number, x: NewsItem, dated = true) => `<li ${newsData(x)}${x.local ? ' data-l' : ''}><a href="/en/${season}/news/${x.id}">${newsFrame(x, '(max-width: 760px) 120px, 380px') ?? newsArt(x)}<span class="nw-t">${newsLabel(x)}<h3>${esc(x.title)}</h3><span>${esc(x.dek)}</span>${dated ? `<time datetime="${x.d}">${longDate(x.d)}</time>` : ''}</span></a></li>`;
function newsShell(season: number, title: string, desc: string, body: string): string {
  load();
  const fill: Record<string, string> = { TITLE: esc(title), DESC: esc(desc), PICK: pick(season, 'news'), SEASON: String(season) };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  return `${t.slice(0, t.indexOf('<main id="main">'))}<main id="main"><link rel="stylesheet" href="${UI}/news.css">${body}${t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0]}</main>
${t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0]}
<script type="module" src="${UI}/news.js"></script>
</body>
</html>`;
}

/** The world record leads for three weeks, then the latest story does. */
function leadStory(all: NewsItem[]): NewsItem {
  const last = all.find((x) => !x.local) ?? all[0], fresh = new Date(Date.parse(last.d) - 21 * 86400000).toISOString().slice(0, 10);
  return all.find((x) => x.big?.gold && x.d >= fresh) ?? last;
}

/** News: the season's biggest recent story large, the rest in two columns. */
export async function renderNews(season: number): Promise<string> {
  const [all, lead, countries, events] = await Promise.all([getNews(season).catch(() => null), newsCountries(season).catch(() => []), getConceptCountries(season).catch(() => []), loadSeasonEvents(season).catch(() => [])]), info = seasonInfo(season);
  const title = `FTC news, ${info.game} ${info.years} — FTC Analytics`, desc = `Winners, records and finished weeks of the FIRST Tech Challenge season ${info.years}, written from official results.`;
  if (!all?.length) return newsShell(season, title, desc, `<section class="wrap nw"><h1>News</h1><p class="lede">${all ? 'This season has no results yet.' : 'The news did not load. Reload the page in a minute.'}</p></section>`);
  const top = leadStory(all), rest = all.filter((x) => x !== top);
  const tabs = ([['', 'All'], ['results', 'Results'], ['records', 'Records'], ['awards', 'Awards'], ['updates', 'Updates']] as const).filter(([k]) => !k || all.some((x) => newsTags(x).split(' ').includes(k)));
  const days = new Map<string, NewsItem[]>(); for (const x of rest) days.set(x.d, [...(days.get(x.d) ?? []), x]);
  // The countries with news: the ten largest first, the rest by name.
  const big = new Set(lead.map((c) => c.c)), land = countries.flatMap((c) => (c.c && all.some((x) => newsLands(x).includes(c.c!.toLowerCase())) ? [{ c: c.c.toLowerCase(), name: c.name }] : []));
  const lands = [...land.filter((c) => big.has(c.c)), ...land.filter((c) => !big.has(c.c)).sort((a, b) => a.name.localeCompare(b.name))];
  // What comes next: the nearest events of the world, and of every country in the filter.
  const today = new Date().toISOString().slice(0, 10), took = new Map<string, number>();
  const next = events.filter((e) => e.start && e.start > today && eventAdvances(e.type)).sort((a, b) => a.start!.localeCompare(b.start!) || a.name.localeCompare(b.name))
    .map((e) => ({ e, c: countryCode(e.country)?.toLowerCase() ?? '' })).filter(({ c }, i) => { const n = took.get(c) ?? 0; took.set(c, n + 1); return i < 5 || (n < 5 && land.some((l) => l.c === c)); });
  const run = all.filter((x) => x.big?.gold).slice(0, 5);
  return newsShell(season, title, desc, `<section class="wrap nw">
      <div class="nw-head"><h1><span class="ln"><span>News</span></span></h1>
        <label class="nw-q"><span>Find news</span><input id="nw-q" type="search" maxlength="60" placeholder="Team or event" autocomplete="off" spellcheck="false"></label>
        <label class="fsel nw-co"><span>Country</span><select id="nw-co" aria-label="Country"><option value="">World</option>${lands.map((c) => `<option value="${c.c}">${esc(c.name === 'United States' ? 'USA' : c.name)}</option>`).join('')}</select></label></div>
      <div class="nw-bar"><div class="nw-f" role="group" aria-label="Show">${tabs.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${!k}">${l}</button>`).join('')}</div><p class="nw-n"><span id="nw-n" role="status"></span><button id="nw-x" type="button" hidden>Clear</button></p></div>
      <a class="nw-top" ${newsData(top)} href="/en/${season}/news/${top.id}">${newsFrame(top) ?? newsArt(top, true)}<span class="nw-t">${newsLabel(top)}<h2>${esc(top.title)}</h2><span>${esc(top.body[0])}</span><time datetime="${top.d}">${longDate(top.d)}</time></span></a>
      <div class="nw-g"><div id="nw-l">${[...days].map(([d, list]) => `<section class="nw-d"><h2><time datetime="${d}">${longDate(d).replace(/ \d+$/, '')}</time></h2><ul class="nw-l">${list.map((x) => newsCard(season, x, false)).join('')}</ul></section>`).join('')}
        <button class="nw-more" id="nw-more" type="button" hidden>Show more</button></div>
        <aside>${next.length ? `<section id="nw-up"><h2>Next events</h2><ul>${next.map(({ e, c }) => `<li data-c="${c}"><a href="/en/${season}/events/${encodeURIComponent(e.code)}"><time datetime="${e.start}">${longDate(e.start).replace(/^(\d+) (\w{3})\w* .*/, '$1 $2')}</time><span><b>${esc(e.name)}</b><small>${c ? `<img src="/flags/${c}-40.png" alt="" width="20" height="14" loading="lazy">` : ''}${esc(e.city ?? e.country ?? '')}</small></span></a></li>`).join('')}</ul><a class="nw-all" href="/en/${season}/events">All events</a></section>` : ''}
          ${run.length ? `<section><h2>World record</h2><ul class="nw-r">${run.map((x) => `<li><a href="/en/${season}/news/${x.id}"><b>${x.big!.v}</b><span><b>${esc(x.win.map((t) => t.m).join(' and '))}</b><small>${longDate(x.d)}</small></span></a></li>`).join('')}</ul></section>` : ''}</aside></div>
    </section>`);
}

/** One story. */
export async function renderNewsItem(season: number, id: string): Promise<string | null> {
  const all = await getNews(season), x = all.find((i) => i.id === id); if (!x) return null;
  const m = x.match, team = (t: { n: number; m: string; g: string | null }) => `<li><a href="/en/${season}/teams/${t.n}"><img src="${logo(t.n, t.g)}" alt="" width="40" height="40"><b>${esc(t.m)}</b><span>${t.n}</span></a></li>`;
  const sides = m?.o ? [m.side === 'red' ? m : m.o, m.side === 'red' ? m.o : m] : null;
  const byKind = new Map<string, NewsItem['awards']>();
  for (const a of x.awards) if (!/ Alliance/.test(a.name)) byKind.set(awardOf(a).kind, [...(byKind.get(awardOf(a).kind) ?? []), a]);
  const judged = [...byKind].map(([k, list]) => ({ k, list: list.sort((a, b) => a.series - b.series) })).sort((a, b) => Number(b.k.startsWith('Inspire')) - Number(a.k.startsWith('Inspire')) || a.k.localeCompare(b.k));
  const line = all.filter((i) => i === x || !i.local), at = line.indexOf(x), newer = line[at - 1], older = line[at + 1];
  const more = all.filter((i) => i !== x && i !== newer && i !== older && (!i.local || x.local) && (!x.cs.length || newsLands(i).some((c) => newsLands(x).includes(c)))).slice(0, 4);
  return newsShell(season, `${x.title} — FTC Analytics`, x.body[0], `<article class="wrap nw nw-a"><p class="nw-b"><a href="/en/${season}/news">All news</a></p>
      ${newsLabel({ ...x, place: '' })}<h1>${esc(x.title)}</h1><p class="nw-w"><time datetime="${x.d}">${longDate(x.d)}</time>${x.place ? `, ${esc(x.place)}` : ''}</p>
      ${x.kind === 'update' ? '' : newsFrame(x) ?? newsArt(x, true)}<div class="nw-c"><div>${x.body.map((p) => `<p>${esc(p)}</p>`).join('')}
        <p class="nw-go"${m ? ` data-ec="${esc(m.ec)}" data-key="${esc(m.key)}" data-title="${esc(`${m.no}, ${x.ev}`)}"` : ''}>${x.go ? `<a class="st-b" href="${x.go.href}">${esc(x.go.label)}</a>` : x.code ? `<a class="st-b" href="/en/${season}/events/${encodeURIComponent(x.code)}">Open the event</a>` : `<a class="st-b" href="/en/${season}/events">All events</a>`}</p>
        ${judged.length ? `<h2>Awards</h2><dl class="nw-aw">${judged.map(({ k, list }) => `<div><dt>${esc(k)}</dt><dd>${list.map((a) => `<a href="/en/${season}/teams/${a.n}">${esc(a.m)}</a>`).join(', ')}</dd></div>`).join('')}</dl>` : ''}</div>
        ${sides ? `<aside><h2>${esc(m!.no)}</h2>${sides.map((a, i) => `<h3 class="${i ? 'b' : 'r'}">${i ? 'Blue' : 'Red'} alliance<b>${a.tot ?? a.p}</b></h3><ul>${a.tm.map(team).join('')}</ul>`).join('')}</aside>` : !x.win.length ? '' : `<aside><h2>${x.kind === 'week' ? 'Best alliance of the week' : 'Winning alliance'}</h2><ul>${x.win.map(team).join('')}</ul></aside>`}</div>
      ${x.kind === 'update' ? '' : '<p class="mx-src">Written by the site from FIRST Tech Challenge Events API results.</p>'}
      <nav class="nw-nb" aria-label="More stories">${[[older, 'Older'], [newer, 'Newer']].map(([i, l]) => (i ? `<a href="/en/${season}/news/${(i as NewsItem).id}"><small>${l}</small><b>${esc((i as NewsItem).title)}</b></a>` : '<span></span>')).join('')}</nav>
      <h2>More news</h2><ul class="nw-l">${more.map((i) => newsCard(season, i)).join('')}</ul></article>`);
}

/** Three stories for the front page: the leading one, the latest final and the latest site update. News that is still being gathered does not hold the page: it is there on the next visit. */
export async function newsStrip(season: number): Promise<string> {
  const all = await Promise.race([getNews(season).catch(() => []), new Promise<NewsItem[]>((r) => { setTimeout(r, 300, []); })]);
  const kinds = (k: NewsItem['kind']) => all.filter((x) => x.kind === k && !x.local).slice(0, 1);
  const three = all.length ? [...new Set([leadStory(all), ...kinds('result'), ...kinds('update'), ...all.filter((x) => !x.local)])].slice(0, 3) : [];
  return three.length ? `<link rel="stylesheet" href="${UI}/news.css"><section class="wrap nw nw-s"><div class="nw-h"><h2>News</h2><a href="/en/${season}/news">All news</a></div><ul class="nw-l">${three.map((x) => newsCard(season, x)).join('')}</ul></section>` : '';
}

/** A long country name gives way to its usual short form on phones. */
const BRIEF: Record<string, string> = { 'United States': 'USA', 'United Arab Emirates': 'UAE', 'United Kingdom': 'UK' };
const nation = (name: string) => (BRIEF[name] ? `<span class="lg">${esc(name)}</span><span class="sm">${BRIEF[name]}</span>` : esc(name));

/** Страница турнира (концепт): таблица, матчи по стадиям, альянсы и награды из тех же данных FIRST, что и рабочая страница. */
export async function renderEvent(season: number, code: string): Promise<string | null> {
  load();
  const [page, power, official, detail, season_, cast, mine] = await Promise.all([getEventPage(season, code).catch(() => null), getEventStrength(season).catch(() => new Map()), getOfficialAdvancement(season, code).catch(() => null), getEventDetail(season, code).catch(() => null), loadSeasonEvents(season).catch(() => []), getSeasonForecast(season).catch(() => null), getEventOverride(code)]);
  if (!page) return null;
  // On a division's own page its winners need no "Marie Curie Division" in front.
  const P = DIVISION.test(page.event.name) ? { ...page, awards: page.awards.map((a) => ({ ...a, name: a.name.replace(/^.* Division (?=(Winning|Finalist) Alliance)/, '') })) } : { ...page };
  const seasonRows = (await storedTeamRows(season, 'All').catch(() => null)) ?? [];
  // A remote event of 2020-21 has no matches between alliances to count from: its figures are the ones the season load stored.
  if (season === 2020 && !P.matches.length) {
    const own = new Map(seasonRows.filter((r) => r.eventCode === P.event.code).map((r) => [r.teamNumber, r]));
    P.teams = P.teams.map((x) => { const r = own.get(x.teamNumber); return r ? { ...x, opr: r.npOpr, autoOpr: r.autoOpr, teleOpr: r.teleOpr, endgameOpr: r.endgameOpr, maxScore: r.npMax } : x; });
  }
  const e = P.event.activity === 'live' && P.awards.some((a) => /Winning Alliance/.test(a.name)) ? { ...P.event, activity: 'completed' as const } : P.event, info = seasonInfo(season), m0 = typeMark(e.type), m = m0.label === 'National Championship' && countryCode(e.country) === 'US' ? { ...m0, label: 'State Championship' } : m0, lv = power.get(e.code), up = e.activity === 'upcoming';
  const fill: Record<string, string> = {
    TITLE: esc(`${e.name} — FTC Analytics`), DESC: esc(`${e.name}, ${m.label} of the ${info.years} FIRST Tech Challenge season: rankings, matches, alliances and awards.`),
    PICK: pick(season, 'events'), SEASON: String(season),
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">')).replace(/(<a class="tab" href="[^"]*#events")/, '$1 aria-current="page"');
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const names = new Map<number, string>();
  for (const x of P.matches) for (const q of x.participants) if (q.teamName) names.set(q.teamNumber, q.teamName);
  for (const x of P.teams) if (x.name) names.set(x.teamNumber, x.name);
  const nm = (n: number) => names.get(n) ?? `Team ${n}`;
  const link = (n: number, size = 28) => `<a href="/en/${season}/teams/${n}"><img src="${logo(n, logoExt(n))}" alt="" width="${size}" height="${size}" loading="lazy"><span><b>${esc(nm(n))}</b><em>${n}</em></span></a>`;
  const d0 = e.startDate?.slice(0, 10) ?? null, d1 = e.endDate?.slice(0, 10) ?? d0, wk = weekOf(season, d0);
  const f1 = (v: number | null) => (v == null ? '&ndash;' : v.toFixed(1));
  const matches = P.matches.filter((x) => x.level !== 'practice');
  const qual = matches.filter((x) => x.level === 'qualification'), po = matches.filter((x) => x.level !== 'qualification');
  // FIRST sends some US cities with the state in them ("Wylie, Texas"); the state follows anyway.
  const place1 = e.state ? e.city?.split(',')[0] : e.city;
  // The final between divisions is one series, so its matches differ only by number.
  const oneSeries = new Set(po.map((x) => x.series)).size === 1;
  const keyOf = (x: MatchRecord) => `${x.level === 'qualification' ? 'qualification' : 'playoff'}:${x.series ?? 0}:${x.matchNumber}`;
  /** Red's win chance: the one made before a played match, or today's for a match to come. */
  const chance = (x: MatchRecord) => {
    if (!cast) return null;
    const side = (k: 'red' | 'blue') => x.participants.filter((y) => y.alliance === k).map((y) => cast.now[y.teamNumber]);
    return x.played ? cast.before[`${e.code}|${keyOf(x)}`]?.[0] ?? null : redChance(side('red'), side('blue'));
  };
  const expected = (x: MatchRecord) => x.played ? cast?.before[`${e.code}|${keyOf(x)}`]?.slice(1) : (['red', 'blue'] as const).map((k) => Math.max(0, Math.round(x.participants.filter((y) => y.alliance === k).reduce((a, y) => a + (cast?.now[y.teamNumber]?.[0] ?? 0), 0))));
  const castNote = (list: MatchRecord[]) => {
    if (!cast?.of) return '';
    const said = list.filter((x) => x.played && x.red.total != null && x.blue.total != null && x.red.total !== x.blue.total && ![null, 50].includes(chance(x))), hit = said.filter((x) => chance(x)! > 50 === x.red.total! > x.blue.total!).length;
    const share = Math.round(cast.right / cast.of * 100);
    if (!said.length) return list.some((x) => !x.played && chance(x) !== null) ? `<p class="sc-n">Win chance is our estimate from earlier matches this season. It has named ${share}% of winners so far.</p>` : '';
    return `<p class="sc-n">Our forecast named the winner in <b>${hit} of ${said.length}</b> matches here, ${share}% across the season. It uses only matches played before.</p>`;
  };
  const row = (x: MatchRecord) => {
    const q = x.level === 'qualification', no = q ? `Q${x.matchNumber}` : `P${(!oneSeries && x.series) || x.matchNumber}`, side = (c: 'red' | 'blue') => x.participants.filter((y) => y.alliance === c).sort((a, b) => a.station - b.station).map((y) => link(y.teamNumber, 34)).join('');
    const key = keyOf(x), pct = chance(x), rp = q ? detail?.matches[key] : undefined;
    return matchRow({ attrs: `data-ec="${esc(e.code)}" data-key="${key}"${pct != null ? ` data-win="${pct}"` : ''} data-title="${q ? 'Qualification' : 'Playoff match'} ${no.slice(1)}, ${esc(e.name)}"`, no, pct, at: x.scheduledAt ? esc(x.scheduledAt.slice(11, 16)) : undefined,
      r: x.played ? x.red.total : null, b: x.played ? x.blue.total : null, rrp: rp?.red?.rp, brp: rp?.blue?.rp, red: side('red'), blue: side('blue') }); };
  const played = P.teams.some((x) => x.matchesPlayed > 0);
  // A division's name continues the name of its championship; the championship itself holds only the final between them.
  const DIV = DIVISION, base = e.name.replace(DIV, ''), divs = season_.filter((x) => DIV.test(x.name) && x.name.replace(DIV, '') === base).sort((a, b) => a.name.localeCompare(b.name));
  const main = divs.length ? season_.find((x) => x.name === base) : undefined, finals = !played && po.some((x) => x.played);
  const divName = (x: { name: string }) => DIV.exec(x.name)![1], divPages = finals ? (await Promise.all(divs.map((x) => getEventPage(season, x.code).catch(() => null)))).filter((x) => x != null) : [];
  const place = (n: number | null) => (n == null ? '&ndash;' : String(n));
  const sorts = [['Rank', 1], ['npOPR', 5], ['Auto', 6], ['TeleOp', 7], ['Best score', 9]] as const;
  const table = !P.teams.length ? '' : played ? `<div class="sg-r"><span>${P.teams.length} teams</span><div class="seg" role="group" aria-label="Sort teams by">${sorts.map(([l, c], i) => `<button type="button" data-c="${c}" aria-pressed="${!i}">${l}</button>`).join('')}</div></div><div class="et-w"><table class="tt et" data-c="1"><thead><tr><th class="et-p">Rank</th><th>Team</th><th class="r">Ranking score</th><th class="r">Record</th><th class="r">npOPR</th><th class="r">Auto</th><th class="r">TeleOp</th><th class="r">Endgame</th><th class="r">Best</th><th></th></tr></thead><tbody>${P.teams.map((x) => `<tr>
      <td class="et-p">${place(x.rank)}</td><td>${link(x.teamNumber)}</td><td class="r">${x.rankingPoints.toFixed(2)}</td><td class="r">${x.wins}&ndash;${x.losses}${x.ties ? `&ndash;${x.ties}` : ''}</td>
      <td class="r"><b>${f1(x.opr)}</b></td><td class="r">${f1(x.autoOpr)}</td><td class="r">${f1(x.teleOpr)}</td><td class="r">${f1(x.endgameOpr)}</td><td class="r">${place(x.maxScore)}</td><td class="et-f">${star('team', x.teamNumber, nm(x.teamNumber))}</td></tr>`).join('')}</tbody></table></div>`
    : `<ul class="et-l">${P.teams.map((x) => `<li class="tt">${link(x.teamNumber)}${star('team', x.teamNumber, nm(x.teamNumber))}</li>`).join('')}</ul>`;
  /* League: standings over all its meets. FIRST gives a meet's rank, ranking score and record for the whole league too. */
  const own0 = season_.find((x) => x.code === e.code), meet = e.type === 'League Meet', lg = own0?.league && own0.region ? await getLeague(season, own0.region, own0.league).catch(() => null) : null;
  const counted = Math.max(0, ...(lg?.rankings.map((x) => x.matchesCounted ?? 0) ?? [])), best10 = counted ? ` FIRST counts the best ${counted} matches of each team.` : '';
  const scope = !played ? '' : meet ? `<p class="sc-n">Rank, ranking score and record are for the whole league.${best10} npOPR, Auto, TeleOp, Endgame and Best are from this meet.</p>` : e.type === 'League Tournament' ? '<p class="sc-n">Ranking score and record include the league meets. npOPR, Auto, TeleOp, Endgame and Best are from this tournament.</p>' : '';
  const league = lg ? `<p class="sc-n">${esc(lg.name)} league, all meets so far.${best10}</p><div class="et-w"><table class="tt lgt"><thead><tr><th class="et-p">Rank</th><th>Team</th><th class="r"><span class="lg">Ranking score</span><span class="sm">RS</span></th><th class="r">Record</th><th class="r">Played</th></tr></thead><tbody>${lg.rankings.map((x) => { if (x.teamName && !names.has(x.teamNumber)) names.set(x.teamNumber, x.teamName); return `<tr><td class="et-p">${x.rank}</td><td>${link(x.teamNumber)}</td><td class="r"><b>${x.sortOrder1.toFixed(2)}</b></td><td class="r">${x.wins}&ndash;${x.losses}${x.ties ? `&ndash;${x.ties}` : ''}</td><td class="r">${x.matchesPlayed}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  const al = P.alliances.length ? `<div class="et-w"><table class="tt"><thead><tr><th class="et-p">Seed</th><th>Captain</th><th>Picks</th></tr></thead><tbody>${P.alliances.map((a) => `<tr><td class="et-p">${a.number}</td><td>${a.captain ? link(a.captain) : '&ndash;'}</td><td><span class="et-k">${[...a.picks, a.backup].filter((x): x is number => !!x).map((x) => link(x)).join('') || '&ndash;'}</span></td></tr>`).join('')}</tbody></table></div>` : '';
  const staged = finals && P.awards.some((a) => / Division (Winning|Finalist) Alliance/.test(a.name));
  const side1 = (stage: string, k: string) => P.awards.filter((a) => a.name.startsWith(`${stage}${k}`)).sort((a, b) => a.series - b.series).map((a) => link(a.teamNumber)).join('') || '&ndash;';
  const stages = !staged ? '' : `<div class="et-w et-g"><p class="ed-w">Each division plays its own qualification and playoffs. The winners of the divisions meet in the final. The awards and the places at the next level are for the whole championship.</p><table class="tt"><thead><tr><th>Stage</th><th>Winners</th><th>Finalists</th></tr></thead><tbody>${[['Final', '', ''], ...divs.map((x) => [`${divName(x)} Division`, `${divName(x)} Division `, x.code])].map(([l, p, c]) => `<tr><td><b>${evLink(season, c, l)}</b></td><td><span class="et-k">${side1(p, 'Winning Alliance')}</span></td><td><span class="et-k">${side1(p, 'Finalist Alliance')}</span></td></tr>`).join('')}</tbody></table></div>`;
  const kinds = [...new Set(P.awards.map((a) => awardOf(a).kind))].filter((k) => !staged || !k.endsWith('Alliance')).sort((a, b) => 'ghml'.indexOf(awardTone(a)) - 'ghml'.indexOf(awardTone(b)));
  const many = (k: string) => P.awards.some((a) => awardOf(a).kind === k && a.series > 1);
  const aw = P.awards.length ? `<div class="et-a">${kinds.map((k) => `<section><h3 class="aw-p ${awardTone(k)}">${awardIcon(k)}<b>${esc(k)}</b></h3><div class="tt">${P.awards.filter((a) => awardOf(a).kind === k).sort((a, b) => a.series - b.series).map((a) => `<div class="et-o">${link(a.teamNumber)}<small>${esc(a.person ?? (awardOf(a).note || (many(k) || DIV.test(e.name) ? '1st place' : '')))}</small></div>`).join('')}</div></section>`).join('')}</div>` : '';
  /* Advance: FIRST gives the places by points (manual, section 4). How many places there are and who already has one comes from FIRST's own report; without it only the points are shown. */
  // Divisions of one championship share its places: the list is counted once for all of them, and a division shows its own teams from it.
  const inDiv = played && main ? main : null;
  const [parent, sibs, report] = inDiv ? await Promise.all([getEventPage(season, inDiv.code).catch(() => null), Promise.all(divs.map((x) => getEventPage(season, x.code).catch(() => null))), getOfficialAdvancement(season, inDiv.code).catch(() => null)]) : [null, [], official];
  const pages = inDiv ? sibs.filter((x) => x != null) : finals ? divPages : [];
  const ready = pages.length === divs.length && (!inDiv || parent?.awards.some((a) => /^Winning Alliance/.test(a.name)));
  const every = !eventAdvances(e.type) ? [] : played && !inDiv ? eventPoints([P]) : ready ? eventPoints(pages, inDiv ? parent : P) : [];
  const own1 = new Set(P.teams.map((x) => x.teamNumber)), pts = inDiv ? every.filter((x) => own1.has(x.teamNumber)) : every, spot1 = new Map(every.map((x, i) => [x.teamNumber, i + 1]));
  // A championship sends teams to two places; FIRST publishes how many go to each. Who goes where is decided later, from the lists of wishes the teams send in.
  const share = pts.length && /championship/i.test(e.type ?? '') ? (await getEventQuotas(season).catch(() => null))?.get(inDiv?.code ?? e.code) : undefined;
  const slots = report?.slots ?? mine.slots ?? 0, next = advancesTo(e.type, countryCode(e.country)), had = report?.alreadyAdvanced ?? new Set<number>(), going = new Set(every.filter((x) => !had.has(x.teamNumber)).slice(0, slots).map((x) => x.teamNumber)), through = new Set(pts.filter((x) => going.has(x.teamNumber)).map((x) => x.teamNumber));
  const split = share && share.total === slots && share.houston < slots ? share : null;
  // Who goes through stands first; the table under it shows where the points came from.
  const goers = pts.filter((x) => through.has(x.teamNumber)), goNo = new Map([...going].map((n, i) => [n, i + 1]));
  const goList = goers.length ? `<ol class="ad-g">${goers.map((x) => `<li><i>${goNo.get(x.teamNumber)}</i>${link(x.teamNumber, 32)}<b>${x.total}</b></li>`).join('')}</ol>` : '';
  const adv = !pts.length ? '' : `<div class="ad"><p class="av-t">${slots ? `<b>${inDiv ? `${through.size} of the ${going.size} advancing teams played in this division` : `${through.size} team${through.size === 1 ? '' : 's'} advance${through.size === 1 ? 's' : ''}${split ? '' : next ? ` to the ${esc(next)}` : ''}`}</b>${split ? ` ${split.houston} places are at the FIRST Championship and ${slots - split.houston} at Premier Events. Teams list the events they want, then FIRST assigns them.` : ''}` : `<b>Advancement points${next ? ` for the ${esc(next)}` : ''}</b> FIRST has not published how many teams go through.`} The most points go first.${finals || inDiv ? ' Rank is the place in the team&rsquo;s own division.' : ''}${had.size && pts.some((x) => had.has(x.teamNumber)) ? ' A team that already has a place does not take another.' : ''}</p>${goList}</div>${goList ? '<h3 class="ad-h">Points of every team</h3>' : ''}
    <div class="et-w"><table class="tt av"><thead><tr><th class="et-p"></th><th>Team</th><th class="r">Rank</th><th class="r"><span class="lg">Qualification</span><span class="sm">Qual</span></th><th class="r"><span class="lg">Alliance</span><span class="sm">All.</span></th><th class="r"><span class="lg">Playoffs</span><span class="sm">PO</span></th><th class="r"><span class="lg">Awards</span><span class="sm">Aw.</span></th><th class="r">Total</th><th>${slots ? 'Result' : ''}</th></tr></thead><tbody>${pts.map((x) => { const go = through.has(x.teamNumber), had1 = had.has(x.teamNumber), v = (n: number | null) => (n ? String(n) : '<i>0</i>');
      return `<tr${go ? ' class="go"' : ''}><td class="et-p">${spot1.get(x.teamNumber)}</td><td>${link(x.teamNumber)}${go || had1 ? `<small class="av-s">${go ? 'Advances' : 'Already in'}</small>` : ''}</td><td class="r">${place(x.qualRank)}</td><td class="r">${v(x.qual)}</td><td class="r">${v(x.alliance)}</td><td class="r">${v(x.playoff)}</td><td class="r">${v(x.award)}</td><td class="r"><b>${x.total}</b></td><td class="av-r">${go ? 'Advances' : had1 ? '<span>Already in</span>' : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  /* Scouting: what each team brought to the event, what it did here, and the matches worth watching. */
  const before = new Map<number, { n: number; top: (typeof seasonRows)[number] }>();
  if (d0) for (const r of seasonRows) if (r.npOpr != null && r.eventCode !== e.code && r.eventStart && r.eventStart.slice(0, 10) < d0) { const b = before.get(r.teamNumber); before.set(r.teamNumber, { n: (b?.n ?? 0) + 1, top: b && b.top.npOpr! >= r.npOpr ? b.top : r }); }
  const known = P.teams.filter((x) => before.has(x.teamNumber)).sort((a, b) => before.get(b.teamNumber)!.top.npOpr! - before.get(a.teamNumber)!.top.npOpr!), fresh = P.teams.length - known.length;
  const pre = known.length ? `<p class="sc-n">Best event of each team this season, before this one.${fresh ? ` ${fresh} of ${P.teams.length} teams had no npOPR yet.` : ''}</p><div class="et-w"><table class="tt sc"><thead><tr><th class="et-p"></th><th>Team</th><th class="r">npOPR</th><th class="r">Auto</th><th class="r">TeleOp</th><th class="r">Endgame</th><th class="r">Events</th><th>Best event</th></tr></thead><tbody>${known.map((x, i) => { const { n, top } = before.get(x.teamNumber)!; return `<tr><td class="et-p">${i + 1}</td><td>${link(x.teamNumber)}</td><td class="r"><b>${f1(top.npOpr)}</b></td><td class="r">${f1(top.autoOpr)}</td><td class="r">${f1(top.teleOpr)}</td><td class="r">${f1(top.endgameOpr)}</td><td class="r">${n}</td><td class="sc-e"><a href="/en/${season}/events/${encodeURIComponent(top.eventCode)}">${esc(top.eventName)}</a></td></tr>`; }).join('')}</tbody></table></div>` : '';
  const stage = (list: MatchRecord[]) => {
    const T = new Map<number, { k: number; w: number; us: number; them: number; best: number }>();
    for (const x of list) if (x.played && x.red.total != null && x.blue.total != null) for (const y of x.participants) {
      const [us, them] = y.alliance === 'red' ? [x.red.total, x.blue.total] : [x.blue.total, x.red.total], o = T.get(y.teamNumber) ?? { k: 0, w: 0, us: 0, them: 0, best: 0 };
      T.set(y.teamNumber, { k: o.k + 1, w: o.w + (us > them ? 1 : 0), us: o.us + us, them: o.them + them, best: Math.max(o.best, us) });
    }
    return T.size ? `<p class="sc-n">Points of the team&rsquo;s alliance, fouls included.</p><div class="et-w"><table class="tt sc"><thead><tr><th class="et-p"></th><th>Team</th><th class="r">Average</th><th class="r">Against</th><th class="r">Best</th><th class="r">Won</th></tr></thead><tbody>${[...T].sort((a, b) => b[1].us / b[1].k - a[1].us / a[1].k).map(([n, o], i) => `<tr><td class="et-p">${i + 1}</td><td>${link(n)}</td><td class="r"><b>${(o.us / o.k).toFixed(1)}</b></td><td class="r">${(o.them / o.k).toFixed(1)}</td><td class="r">${o.best}</td><td class="r">${o.w} of ${o.k}</td></tr>`).join('')}</tbody></table></div>` : '';
  };
  const high = (x: MatchRecord) => Math.max(x.red.total ?? 0, x.blue.total ?? 0), topM = matches.filter((x) => x.played).sort((a, b) => high(b) - high(a)).slice(0, 10);
  const sc = ([['pre', 'Pre-event', pre], ['q', 'Qualification', stage(qual)], ['p', 'Playoffs', finals ? '' : stage(po)], ['top', 'Top matches', topM.length && !finals ? matchHead(false) + topM.map(row).join('') : '']] as const).filter((x) => x[2]);
  const scout = sc.length ? `<div class="sg-r"><span>${P.teams.length} teams</span><div class="seg sc-t"${sc.length < 2 ? ' hidden' : ''} role="tablist" aria-label="Scouting">${sc.map(([k, l], i) => `<button type="button" role="tab" id="st-${k}" data-p="sc-${k}" aria-controls="sc-${k}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${l}</button>`).join('')}</div></div>${sc.map(([k, , h], i) => `<div id="sc-${k}" role="tabpanel" aria-labelledby="st-${k}"${i ? ' hidden' : ''}>${h}</div>`).join('')}` : '';
  /* Tools: a match simulator and the choice of a partner. Phases are from each team's best event, the seed is the alliance it really played in. */
  const bestRow = new Map<number, (typeof seasonRows)[number]>();
  for (const r of seasonRows) if (r.npOpr != null && r.npOpr > (bestRow.get(r.teamNumber)?.npOpr ?? -1)) bestRow.set(r.teamNumber, r);
  const phases = (n: number) => { const b = bestRow.get(n); return b && b.autoOpr != null && b.teleOpr != null && b.endgameOpr != null ? [b.autoOpr, b.teleOpr, b.endgameOpr] : null; };
  const seedOf = (n: number) => P.alliances.find((a) => [a.captain, ...a.picks, a.backup].includes(n))?.number ?? null;
  const rated = cast ? P.teams.map((x) => ({ n: x.teamNumber, m: nm(x.teamNumber), r: cast.now[x.teamNumber], rk: qual.some((y) => y.played) ? x.rank : null, p: phases(x.teamNumber), s: seedOf(x.teamNumber), src: logo(x.teamNumber, logoExt(x.teamNumber)) })).filter((x) => x.r).sort((a, b) => a.n - b.n) : [];
  const first = [...rated].sort((a, b) => b.r[0] - a.r[0]).slice(0, 4).map((x) => x.n);
  const simSide = (c: 'red' | 'blue', from: number) => `<section class="${c}"><h3>${c === 'red' ? 'Red' : 'Blue'} alliance</h3>${[0, 1].map((k) => `<div class="fsel"><select aria-label="${c === 'red' ? 'Red' : 'Blue'} team ${k + 1}">${rated.map((x) => `<option value="${x.n}"${x.n === first[from + k] ? ' selected' : ''}>${x.n} ${esc(nm(x.n))}</option>`).join('')}</select></div><small class="sim-t"></small>`).join('')}</section>`;
  const sim = first.length === 4 ? `<div id="sim"><div class="sx"><p class="sm-i">Choose two teams for each alliance. The score and the chances change at once.</p>
      <div class="sm-g">${simSide('red', 0)}<div class="sm-s"><span>Expected score</span><p aria-live="polite"><b class="sim-p r"></b><i>&ndash;</i><b class="sim-p b"></b></p><small>without penalties</small></div>${simSide('blue', 2)}</div>
      <div class="sm-w"><h3>Win chance</h3><p><b class="r"></b><span aria-hidden="true"><i></i></span><b class="b"></b></p></div>
      <div class="cf-v"><h3>Where the points come from</h3>${['Auto', 'TeleOp', 'Endgame'].map((k) => `<div><b></b><i class="r"></i><span>${k}</span><i class="b"></i><b></b></div>`).join('')}</div></div>
    <p class="sc-n"><span class="sim-y" data-hits="${JSON.stringify(cast!.hits)}"></span> The score comes from the matches these teams have played, the split from the best event of each team this season.${rated.length < P.teams.length ? ` ${P.teams.length - rated.length} of ${P.teams.length} teams have no matches yet and are not in the list.` : ''}</p>
    <script type="application/json">${JSON.stringify(rated).replace(/</g, '\\u003c')}</script></div>` : '';
  /* Match forecast: every match of the event with the chance made before it and what came of it. */
  const castRow = (x: MatchRecord) => {
    const q = x.level === 'qualification', no = q ? `Q${x.matchNumber}` : `P${(!oneSeries && x.series) || x.matchNumber}`, pct = chance(x), pts = expected(x), nums = (c: 'red' | 'blue') => x.participants.filter((y) => y.alliance === c).sort((a, b) => a.station - b.station).map((y) => y.teamNumber);
    const red = nums('red'), blue = nums('blue'), done = x.played && x.red.total != null && x.blue.total != null, gap = done ? x.red.total! - x.blue.total! : 0, hit = pct == null || !gap || pct === 50 ? null : pct > 50 === gap > 0;
    const bar = (c: 'red' | 'blue', v: number, p?: number) => `<span class="sb ${c}"><i style="width:${v}%"></i><b><span class="sr">${c === 'red' ? 'Red' : 'Blue'} </span>${v}%</b></span><small>${p ?? ''}<span class="sr"> expected points</span></small>`;
    const four = [...red, ...blue], ready = red.length === 2 && blue.length === 2 && four.every((n) => rated.some((y) => y.n === n));
    return `<div class="cr-m fc" data-t="${four.join(' ')}" data-ec="${esc(e.code)}" data-key="${keyOf(x)}"${pct != null ? ` data-win="${pct}"` : ''} data-title="${q ? 'Qualification' : 'Playoff match'} ${no.slice(1)}, ${esc(e.name)}"><span class="cr-no">${no}</span>${pct != null ? `<span class="cr-sc cr-pc">${bar('red', pct, pts?.[0])}${bar('blue', 100 - pct, pts?.[1])}</span>` : '<span class="cr-at">No earlier matches</span>'}
      <span class="cr-al red${gap > 0 ? ' won' : ''}">${red.map((n) => link(n, 34)).join('')}</span><span class="cr-al blue${gap < 0 ? ' won' : ''}">${blue.map((n) => link(n, 34)).join('')}</span>
      ${done ? `<button class="fc-r mx-open" type="button" aria-label="Score breakdown of ${no}"><b>${x.red.total}&ndash;${x.blue.total}</b>${hit == null ? '' : `<small class="${hit ? 'ok' : 'no'}">${hit ? 'Right' : 'Wrong'}</small>`}</button>` : `<span class="fc-r">${x.scheduledAt ? `<b>${esc(x.scheduledAt.slice(11, 16))}</b>` : ''}${ready ? `<button type="button" class="fc-go" data-t="${four}">Simulate</button>` : ''}</span>`}</div>`;
  };
  // While qualification runs, the list says how many matches a chosen team waits for: public/ui3/queue.js.
  const line = e.activity === 'live' && e.timezone && qual.some((x) => x.played) && qual.some((x) => !x.played) ? qual.map((x) => [x.matchNumber, utcMs(x.scheduledAt, e.timezone) ?? 0, utcMs(x.actualStart, e.timezone) ?? 0, Number(x.played)]).sort((a, b) => a[0] - b[0]) : null;
  const forecast = !cast || !matches.some((x) => chance(x) !== null) ? '' : `<div class="fc-t">${castNote(matches)}<div class="fsel"><select id="fc-team" aria-label="Show matches of"><option value="">All teams</option>${[...P.teams].sort((a, b) => a.teamNumber - b.teamNumber).map((x) => `<option value="${x.teamNumber}">${x.teamNumber} ${esc(nm(x.teamNumber))}</option>`).join('')}</select></div></div>${line ? `<p class="fc-q" data-z="${esc(e.timezone!)}" data-q="${JSON.stringify(line)}" aria-live="polite" hidden></p>` : ''}<div class="fc-l"><div class="cr-hd fc" aria-hidden="true"><span>Match</span><span>Win chance<small>Points</small></span><span class="red">Red alliance</span><span class="blue">Blue alliance</span><span>Result</span></div>${matches.map(castRow).join('')}</div>`;
  const partner = !sim || finals ? '' : `<div id="pk" data-n="${P.teams.length}"><div class="pk-h"><div class="fsel"><span>Your team</span><select aria-label="Your team">${rated.map((x) => `<option value="${x.n}"${x.n === first[0] ? ' selected' : ''}>${x.n} ${esc(nm(x.n))}</option>`).join('')}</select></div><p aria-live="polite"></p></div>
    <div class="et-w"><table class="tt pk-t"><thead><tr><th class="et-p"></th><th>Partner</th><th class="r">Expected points</th><th class="r">Win chance</th><th class="r">Auto</th><th class="r">TeleOp</th><th class="r">Endgame</th><th></th></tr></thead><tbody></tbody></table></div><p class="pk-g"></p>
    <p class="sc-n">Expected points are for the two teams together, without penalties. Win chance is against the strongest pair left among the other teams. Auto, TeleOp and Endgame are OPR from the team&rsquo;s best event this season.</p></div>`;
  const tl = ([['cast', 'Match forecast', forecast], ['sim', 'Simulator', sim], ['pick', 'Alliance pick', partner]] as const).filter((x) => x[2]);
  const tools = !tl.length ? '' : `<div class="sg-r"><span>${P.teams.length} teams</span><div class="seg sc-t"${tl.length < 2 ? ' hidden' : ''} role="tablist" aria-label="Tools">${tl.map(([k, l], i) => `<button type="button" role="tab" id="st-${k}" data-p="tl-${k}" aria-controls="tl-${k}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${l}</button>`).join('')}</div></div>${tl.map(([k, , h], i) => `<div id="tl-${k}" role="tabpanel" aria-labelledby="st-${k}"${i ? ' hidden' : ''}>${h}</div>`).join('')}`;
  /* The bracket: who met whom, and where the winner went. Every box opens the score window. */
  const tree = finals ? null : buildBracket(po, P.alliances);
  const bracket = () => {
    if (!tree) return '';
    const gap = 3.4, w = (100 - gap * (tree.cols - 1)) / tree.cols, x = (k: number) => +(k * (w + gap)).toFixed(2), at = (n: number) => tree.matches.find((m) => m.n === n)!, end = tree.matches.at(-1)!;
    const side = (m: (typeof tree.matches)[number], k: 'red' | 'blue') => { const o = m[k]; return `<div class="bk-s ${k}${o.won ? ' won' : ''}${m[k === 'red' ? 'blue' : 'red'].won ? ' lost' : ''}"${o.a ? ` data-a="${o.a}"` : ''}>${o.a ? `<i title="Alliance ${o.a}">${o.a}</i><span>${o.teams.map((n) => `<span><img src="${logo(n, logoExt(n))}" alt="" width="18" height="18" loading="lazy">${esc(nm(n))}</span>`).join('')}</span>` : `<span class="bk-w">${o.wait}</span>`}${o.score != null ? `<b>${o.score}</b>` : ''}</div>`; };
    const box = (m: (typeof tree.matches)[number]) => `<div class="bk-m" style="--x:${x(m.col)}%;--y:${m.y}px"${m.key && m.red.score != null ? ` data-ec="${esc(e.code)}" data-key="${m.key}" data-title="${m.title}, ${esc(e.name)}"` : ''}><p>${m.title}${m.replayed ? ', replayed after a tie' : ''}${m.champion ? `<em>Alliance ${(m.red.won ? m.red : m.blue).a} wins</em>` : ''}</p><div class="bk-b">${side(m, 'red')}${side(m, 'blue')}${m.key && m.red.score != null ? `<button class="mx-open" type="button" aria-label="Score breakdown of ${m.title}: red ${m.red.score}, blue ${m.blue.score}"></button><div class="al red" hidden>${m.red.teams.map((n) => link(n, 34)).join('')}</div><div class="al blue" hidden>${m.blue.teams.map((n) => link(n, 34)).join('')}</div>` : ''}</div></div>`;
    const part = (k: 'up' | 'low' | 'final') => tree.matches.filter((m) => m.part === k).map(box).join('');
    return `<div class="bk" style="--h:${tree.height}px;--bw:${w.toFixed(2)}%"><svg viewBox="0 0 100 ${tree.height}" preserveAspectRatio="none" aria-hidden="true">${tree.lines.map((l) => { const a = at(l.from), b = at(l.to), y1 = a.y + BOX / 2, y2 = b.y + BOX / 2, x1 = x(a.col) + w, x2 = x(b.col); return `<path d="M${x1.toFixed(2)} ${y1}H${(x2 - gap / 2).toFixed(2)}V${y2}H${x2}"/>`; }).join('')}</svg>
      <section><h3>Upper bracket</h3>${part('up')}</section><section style="--t:${tree.lowY}px"><h3>Lower bracket <small>one more loss and the alliance is out</small></h3>${part('low')}</section><section class="bk-f"><h3>Final</h3>${part('final')}</section></div><h3 class="bk-l">All playoff matches</h3>`;
  };
  const allTabs = ([['rank', played ? '<span class="lg">Rankings</span><span class="sm">Rank</span>' : 'Teams', P.teams.length, scope + table], ['lg', 'League', lg?.rankings.length ?? 0, league], ['qual', '<span class="lg">Qualification</span><span class="sm">Quals</span>', qual.length, qual.length ? castNote(qual) + matchHead(!!detail) + qual.map(row).join('') : ''], ['sc', 'Scouting', scout ? P.teams.length : 0, scout], ['tools', 'Tools', rated.length * Number(!!tools), tools], ['po', finals ? 'Final' : 'Playoffs', po.length, po.length ? bracket() + castNote(po) + matchHead(false) + po.map(row).join('') : ''], ['al', 'Alliances', finals ? 0 : P.alliances.length, al], ['adv', 'Advance', adv ? (through.size || pts.length) : 0, adv], ['aw', 'Awards', staged ? P.awards.filter((a) => !/ Alliance\b/.test(a.name)).length : P.awards.length, aw]] as [string, string, number, string][]).filter((x) => x[2] > 0);
  // Only a final was played here: it comes first, the list of teams last.
  const tabs = finals ? [...allTabs.filter((x) => !['rank', 'sc', 'tools'].includes(x[0])), ...allTabs.filter((x) => ['rank', 'sc', 'tools'].includes(x[0]))] : allTabs;
  const c = countryCode(e.country)?.toLowerCase(), best = P.statistics.highestScore;
  /* Event Wrapped: the event on one picture. Places further on come from FIRST's own advancement report; without it only the points are shown. */
  const eventWrapped = () => {
    if (e.activity !== 'completed' || !played || !matches.some((x) => x.played)) return '';
    const T = (n: number) => ({ n, m: nm(n), src: logoBig(n, logoExt(n)) }), seed = (n?: number) => P.alliances.find((a) => [a.captain, ...a.picks, a.backup].includes(n ?? -1))?.number ?? null;
    const of = (k: string) => P.awards.filter((a) => awardOf(a).kind === k && !a.person).sort((a, b) => a.series - b.series);
    const side = (k: string) => { const t = [...new Set(of(k).map((a) => a.teamNumber))].slice(0, 3); return t.length ? { title: k, seed: seed(t[0]), t: t.map(T) } : null; };
    const go = slots ? pts.filter((x) => through.has(x.teamNumber)).slice(0, inDiv && (side('Winning Alliance')?.t.length ?? 0) < 3 ? 10 : 6) : pts.slice(0, 4);
    const top = P.teams.filter((x) => x.opr != null).sort((a, b) => b.opr! - a.opr!).slice(0, 10), hi = matches.filter((x) => x.played && x.red.total != null && x.blue.total != null).sort((a, b) => Math.max(b.red.total!, b.blue.total!) - Math.max(a.red.total!, a.blue.total!))[0];
    const al = (c: 'red' | 'blue') => ({ s: hi[c].total, t: hi.participants.filter((y) => y.alliance === c).sort((a, b) => a.station - b.station).slice(0, 2).map((y) => T(y.teamNumber)) });
    const div = DIVISION.exec(e.name);
    const data = { kind: 'event', n: e.code, m: div ? `${div[1]} Division` : e.name, title: 'Event Wrapped', em: `/ui3/s/mark-${season}.png`, flag: c ? `/flags/${c.toLowerCase()}-80.png` : null,
      where: [...new Set([place1, e.state, e.country].filter(Boolean))].join(', '), when: [d0 ? longDate(d0) : '', div ? e.name.slice(0, div.index) : m.label].filter(Boolean).join(', '),
      count: `${P.teams.length} teams, ${matches.filter((x) => x.played).length} matches`,
      sides: [side('Winning Alliance'), side('Finalist Alliance')].filter(Boolean), inspire: of('Inspire Award').slice(0, 3).map((a) => [a.series, T(a.teamNumber)]),
      go: go.length ? { title: split ? `To Worlds or Premier Events${through.size > go.length ? `, ${go.length} of ${through.size}` : ''}` : slots ? `${slots > go.length ? `First ${go.length} of ${slots} to` : 'To'} the ${next ?? 'next level'}` : 'Most advancement points', rows: go.map((x) => [T(x.teamNumber), x.total, slots ? [...going].indexOf(x.teamNumber) + 1 : spot1.get(x.teamNumber)]) } : null,
      top: top.map((x, i) => [T(x.teamNumber), x.opr!.toFixed(1), i + 1]),
      best: hi ? { no: hi.level === 'qualification' ? `Q${hi.matchNumber}` : `P${hi.series || hi.matchNumber}`, red: al('red'), blue: al('blue') } : null };
    return wrDialog('Event Wrapped', `data-w="${esc(JSON.stringify(data))}"`, `${e.name}: winners, advancing teams and the best npOPR`);
  };
  const wr = eventWrapped();
  const days = d0 && d1 ? Math.round((Date.parse(d1) - Date.parse(d0)) / 864e5) + 1 : 0;
  /* Who won, before anything else: a finished event answers that first. */
  const own = P.awards.some((a) => /^(Winning|Finalist) Alliance/.test(a.name)) ? P.awards.filter((a) => !/ Division (Winning|Finalist) Alliance/.test(a.name)) : P.awards;
  const wins = (k: string) => [...new Set(own.filter((a) => awardOf(a).kind === k && !a.person).sort((a, b) => a.series - b.series).map((a) => a.teamNumber))].slice(0, 3);
  const sum = (k: string, l: number[]) => (l.length ? `<section><h2>${k}</h2>${l.map((n) => link(n, 32)).join('')}</section>` : '');
  const inspire = wins('Inspire Award').slice(0, 3), withV = (n: number, v: string) => link(n, 32).replace('</a>', `<i>${v}</i></a>`);
  const topRobots = P.teams.filter((x) => x.opr != null).sort((a, b) => b.opr! - a.opr!).slice(0, 3);
  const peak = best && matches.find((x) => x.key === best.matchKey);
  const peakGo = !peak ? '' : `<button class="ed-go" type="button" data-key="${keyOf(peak)}">${peak.level === 'qualification' ? `Qualification ${peak.matchNumber}` : `Playoff match ${(!oneSeries && peak.series) || peak.matchNumber}`}</button>`;
  const result = played || (finals && !staged) ? [sum('Winners', wins('Winning Alliance')), sum('Finalists', wins('Finalist Alliance')), inspire.length ? `<section><h2>Inspire Award</h2>${inspire.map((n, i) => withV(n, ['1st', '2nd', '3rd'][i])).join('')}</section>` : '', best ? `<section><h2>Highest score <b>${best.points}</b></h2>${best.teams.map((n) => link(n, 32)).join('')}${peakGo}</section>` : '', topRobots.length ? `<section><h2>Best npOPR</h2>${topRobots.map((x) => withV(x.teamNumber, f1(x.opr))).join('')}</section>` : ''].filter(Boolean) : [];
  const meta = [`<span>${c ? `<img src="/flags/${c.toLowerCase()}-80.png" alt="" width="24" height="16">` : ''}${esc([e.venue, place1, e.state].filter(Boolean).join(', ') || (e.country ?? ''))}</span>`,
    `<span>${d0 ? longDate(d0) : 'Date to come'}${days > 1 ? `, ${days} days` : ''}</span>`, `<span>${typeBadge(m)}${esc(m.label)}</span>`, P.teams.length ? `<span>${P.teams.length} teams</span>` : '', lv ? `<span><i class="lvl l${lv.level}">${lv.level}</i>level of 10</span>` : '', e.activity === 'live' ? '<span class="live">Live now</span>' : up ? '<span>Upcoming</span>' : ''].filter(Boolean).join('');
  // The link typed in on /admin wins over FIRST's; without either, the search opens on YouTube.
  const stream = streamButton(mine.stream || own0?.stream, e.name, e.activity === 'live') || (up ? '' : `<a class="st-b" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`FTC ${e.name} ${info.years}`)}" target="_blank" rel="noopener">${PLAY}Find on YouTube</a>`);
  const spot = (cityCoords.coords as Record<string, number[]>)[`${e.city}|${e.state}|${e.country}`];
  const body = `<section class="wrap evp ed" data-co="${esc(e.country ?? '')}" data-c="${esc(c ?? '')}"${spot ? ` data-at="${spot.join(',')}" data-city="${esc(e.city ?? '')}"` : ''}>
      <a class="tp-back" href="/en/${season}/events">&larr; All events</a>
      <div class="ed-h"><h1><span class="ln"><span>${esc(e.name).replace(' - FIRST Tech Challenge - ', '<span class="lg">$&</span><span class="sm">, </span>')}</span></span></h1>${star('event', e.code, e.name)}${wr || stream ? `<div class="ed-b">${stream}${wr ? `<button class="sw-b" type="button" aria-haspopup="dialog">Event Wrapped</button>${wr}` : ''}</div>` : ''}</div>
      <div class="ed-m">${meta}</div>
      ${divs.length ? `<nav class="ed-dv" aria-label="Final and divisions">${[...(main ? [[main.code, 'Final and awards']] : []), ...divs.map((x) => [x.code, `${DIV.exec(x.name)![1]} Division`])].map(([k, l]) => `<a href="/en/${season}/events/${encodeURIComponent(k)}"${k === e.code ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>` : ''}
      ${stages}
      ${result.length ? `<div class="ed-s" style="--n:${result.length}">${result.join('')}</div>` : ''}
      ${tabs.length ? `<div class="ev-bar"><div class="ev-tabs ic" role="tablist" aria-label="Event sections">${tabs.map(([k, l, n], i) => `<button type="button" role="tab" id="et-${k}" data-p="ed-${k}" aria-controls="ed-${k}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TAB_ICON[k]}"/></svg><span>${l}</span>${k === 'tools' ? '' : `<b>${n}</b>`}</button>`).join('')}</div></div>
      ${tabs.map(([k, , , html], i) => `<div class="ed-p" id="ed-${k}" role="tabpanel" aria-labelledby="et-${k}"${i ? ' hidden' : ''}>${html}</div>`).join('')}` : '<p class="ev-none">FIRST has not published teams or matches for this event yet.</p>'}
    </section>`;
  return `${head}<main id="main">${body}${footer}</main>\n${shared}\n</body>\n</html>`;
}

/**
 * Страница Countries в том же дизайне: шапка, поиск и меню сезонов -- из
 * шаблона главной (до <main> и блок SHARED), содержимое -- своё.
 */
export async function renderCountries(season: number): Promise<string> {
  load();
  const info = seasonInfo(season);
  const [C, quota] = await Promise.all([getConceptCountries(season), getWorldsQuotas(season).catch(() => new Map<string, WorldsQuota>())]);
  // Места на FIRST Championship: официальная страница продвижения FIRST; нет страны в списке -- нет и числа.
  const seats = (name: string) => (quota.get(name) ?? quota.get(({ 'United States': 'USA', 'Türkiye': 'Turkey' } as Record<string, string>)[name] ?? ''))?.houston;
  const teams = C.reduce((a, c) => a + c.n, 0);
  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — teams by country, ${info.game} ${info.years}`),
    DESC: esc(`Every country in FIRST Tech Challenge ${info.years}: how many teams it has, its best teams and its place in the world top 100.`),
    PICK: pick(season, 'countries'), SEASON: String(season), NAVCOUNTRIES: 'aria-current="page"',
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">'));
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const top = C[0]?.n ?? 1;
  // Карта: Natural Earth 1:110m (world-atlas), заранее переведённая в SVG (src/concept/world.json).
  const MAPNAME: Record<string, string> = { 'United States': 'United States of America', 'Türkiye': 'Turkey', 'Czech Republic': 'Czechia' };
  const byMap = new Map(C.map((c, i) => [MAPNAME[c.name] ?? c.name, i]));
  const lt = Math.log(top + 1);
  const map = `<svg class="wmap" viewBox="0 0 1000 440" role="img" aria-label="Map of the countries with ranked teams">${
    Object.entries(world!).map(([name, d]) => {
      const i = byMap.get(name);
      if (i == null) return `<path d="${d}"/>`;
      const c = C[i];
      return `<path class="on" d="${d}" data-i="${i}" style="--a:${(0.25 + 0.75 * Math.log(c.n + 1) / lt).toFixed(2)};--d:${Math.min(i, 30) * 45}ms"><title>${esc(c.name)}: ${n0(c.n)} teams</title></path>`;
    }).join('')}</svg>`;
  const flagImg = (c: string | null) => (c ? `<img src="/flags/${c.toLowerCase()}-40.png" alt="" width="20" height="14" loading="lazy">` : '<span class="nf"></span>');
  const rows = C.map((c, i) => {
    const b = c.best[0];
    return `
      <details class="cy" id="cy-${i}" style="--i:${Math.min(i, 24)}" data-i="${i}" data-name="${esc(c.name)}" data-q="${esc(c.name.toLowerCase())}${BRIEF[c.name] ? ` ${BRIEF[c.name].toLowerCase()}` : ''}"${seats(c.name) == null ? '' : ` data-ws="${seats(c.name)}"`}>
        <summary>
          <span class="cy-r">${i + 1}</span>
          <span class="cy-f">${flagImg(c.c)}</span>
          <span class="cy-n">${nation(c.name)}</span>
          <span class="cy-bar"><i style="--w:${Math.max(3, (Math.log(c.n + 1) / Math.log(top + 1)) * 100).toFixed(1)}%"></i></span>
          <span class="cy-v"><b>${n0(c.n)}</b></span>
          <span class="cy-t" title="${c.top100} of ${esc(c.name)}&rsquo;s teams are in the world top 100">${c.top100
      ? `<b>${c.top100}</b><span class="cy-tb"><i style="--w:${c.top100}%"></i></span>` : '<span class="z">&ndash;</span>'}</span>
          <span class="cy-s">${seats(c.name) == null ? '<span class="z">&ndash;</span>' : `<b>${seats(c.name)}</b>`}</span>
          <span class="cy-b">${b ? `<img src="${logo(b.n, b.g)}" alt="" width="22" height="22" loading="lazy"><span>${esc(b.m)}</span><em>#${n0(b.r)}</em>` : ''}</span>
          <svg class="cy-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
        </summary>
        <ol class="cy-list">${c.best.map((x, k) => `
          <li><span class="k">${k + 1}</span><img src="${logo(x.n, x.g)}" alt="" width="24" height="24" loading="lazy">
            <a href="/en/${season}/teams/${x.n}">${esc(x.m)}</a><span class="no">${x.n}</span>
            <span class="wld">#${n0(x.r)} world</span><b>${x.v.toFixed(1)} <small>npOPR</small></b></li>`).join('')}
        </ol>
      </details>`;
  }).join('');
  const body = C.length ? `
    <section class="cyo">
      <div class="wrap">
        <p class="eyebrow"><i></i>${esc(info.game)} &middot; ${esc(info.years)} season</p>
        <h1><span class="ln"><span>Where the teams</span></span><span class="ln"><span><span class="acc">come from.</span></span></span></h1>
        <div class="cyo-row"><dl class="counters">
          <div class="counter"><dt><span class="lg">Countries with ranked teams</span><span class="sm">Countries</span></dt><dd class="nums" data-count="${C.length}">${C.length}</dd></div>
          <div class="counter"><dt>Teams ranked</dt><dd class="nums" data-count="${teams}">${n0(teams)}</dd></div>
          <div class="counter"><dt>Most teams</dt><dd style="font-size:24px;white-space:nowrap">${nation(C[0].name)}</dd><small>${n0(C[0].n)} teams</small></div>
        </dl></div>
        <div class="wmap-box">${map}<div class="wtip" id="wtip" hidden></div></div>
      </div>
    </section>
    <section class="wrap cys">
      <div class="cy-tools"><label class="cy-find"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="cy-q" type="search" placeholder="Filter countries" autocomplete="off" aria-label="Filter countries"></label>
        <p class="cy-h"><b>World top 100</b> &mdash; how many of a country&rsquo;s teams rank among the best 100 in the world.</p></div>
      <div class="cy-head" aria-hidden="true"><span>#</span><span></span><span>Country</span><span>Teams, log scale</span><span class="r">Teams</span><span class="r" title="How many of the country's teams are in the world top 100">World top 100</span><span class="r cy-s">Worlds seats</span><span>Best team</span><span></span></div>
      <div class="cy-all" id="cy-all">${rows}</div>
      <p class="cy-none" id="cy-none" hidden>No country by that name.</p>
    </section>` : `<section class="cyo"><div class="wrap"><h1>Not loaded yet.</h1><p class="lede">This season&rsquo;s teams are not in the site yet.</p></div></section>`;
  return `${head}<main id="main">${body}${footer}</main>
${shared}
<script>
  const q = document.getElementById('cy-q'), all = [...document.querySelectorAll('.cy')], none = document.getElementById('cy-none');
  q && q.addEventListener('input', () => {
    const w = q.value.trim().toLowerCase(); let n = 0;
    for (const d of all) { const on = !w || d.dataset.q.includes(w); d.hidden = !on; n += on; }
    none.hidden = n > 0;
  });
  // Карта и список подсвечивают друг друга; клик по стране на карте открывает её строку.
  const tip = document.getElementById('wtip'), box = document.querySelector('.wmap-box');
  // Подсказка двигается раз в кадр и через transform: на каждое событие мыши
  // с пересчётом left/top карта подлагивала при быстром движении.
  let mx = 0, my = 0, raf = 0, boxR = null;
  const moveTip = () => { raf = 0; boxR = boxR || box.getBoundingClientRect(); tip.style.transform = 'translate(' + (mx - boxR.left + 14) + 'px,' + (my - boxR.top + 14) + 'px)'; };
  addEventListener('scroll', () => { boxR = null; }, { passive: true }); addEventListener('resize', () => { boxR = null; });
  const hl = (i, on) => { document.querySelectorAll('[data-i="' + i + '"]').forEach((el) => el.classList.toggle('hl', on)); };
  document.querySelectorAll('.wmap path.on').forEach((p) => {
    const i = p.dataset.i, row = document.getElementById('cy-' + i);
    p.addEventListener('pointerenter', () => { hl(i, true); tip.hidden = false;
      tip.innerHTML = row.querySelector('.cy-f').innerHTML + '<b>' + row.dataset.name + '</b><span>' + row.querySelector('.cy-v b').textContent + ' teams</span>'; });
    p.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; if (!raf) raf = requestAnimationFrame(moveTip); });
    p.addEventListener('pointerleave', () => { hl(i, false); tip.hidden = true; });
    p.addEventListener('click', () => { row.open = true; row.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  });
  all.forEach((d) => { d.addEventListener('pointerenter', () => hl(d.dataset.i, true)); d.addEventListener('pointerleave', () => hl(d.dataset.i, false)); });
  // Счётчики считают вверх один раз.
  if (!matchMedia('(prefers-reduced-motion: reduce), (max-width: 700px)').matches) document.querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count, t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
</script>
</body>
</html>`;
}

/** Профиль команды в дизайне главной. null -- такой команды в сезоне нет. */
export async function renderTeam(season: number, team: number, concept = false): Promise<string | null> {
  load();
  const info = seasonInfo(season);
  const P = await getConceptTeam(season, team);
  if (!P) return null;
  const r = P.row;
  const fill: Record<string, string> = {
    TITLE: esc(`${P.m} · Team ${P.n} — FTC Analytics ${info.years}`),
    DESC: esc(`${P.m}, FIRST Tech Challenge team ${P.n}: world rank, penalty-free OPR, every event and match of the ${info.years} season, and its history.`),
    PICK: pick(season, `teams/${team}`), SEASON: String(season), NAVRATING: 'aria-current="page"',
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">'));
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const flagImg = (c: string | null) => (c ? `<img src="/flags/${c.toLowerCase()}-40.png" alt="" width="20" height="14">` : '');
  const where = [P.city, P.state, P.country].filter(Boolean).map((x) => nation(x!)).join(', ');
  const chip = (place: number | null, of: number, label: string) => place
    ? `<div class="tp-rk"><b>#${n0(place)}</b><span>${label}</span><small>of ${n0(of)}</small></div>` : '';
  // Телефон: вместо карточки с фото робота -- число и места одним блоком.
  const ICO = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${d}</svg>`;
  const nowRow = (label: string, place: number | null, of: number) => (place ? `<div><dt>${label}</dt><dd><b>#${n0(place)}</b><small>of ${n0(of)}</small></dd></div>` : '');
  const dayOf = (d: string | null, year?: 'numeric') => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year, timeZone: 'UTC' }) : '');
  // The event the npOPR comes from: a team's figure is the one from its best event.
  const bestEv = P.events.find((e) => e.name === r?.ev), bestCode = bestEv?.matches[0]?.ec;
  // FIRST gives a championship's judged awards to the whole event, while a team plays in one of its divisions: such an award stands by the division row.
  const wonAt = (name?: string) => P.banners.filter((b) => b.season === season && (b.event === name || (!!name?.startsWith(`${b.event} - `) && !P.events.some((e) => e.name === b.event))));
  type Won = (typeof P.banners)[number];
  const awardsAt = (name?: string) => wonAt(name).sort((x, y) => 'ghml'.indexOf(awardTone(awardOf(x).kind)) - 'ghml'.indexOf(awardTone(awardOf(y).kind)));
  const bestAw = awardsAt(r?.ev);
  // Alliance awards by their usual codes: WAC and FAC are captains, WAP and FAP are picks.
  const awTag = (b: { name: string; series: number }) => { const a = awardOf(b), al = /^(Winning|Finalist) Alliance/.exec(a.kind);
    return `<abbr title="${esc([a.kind, a.note].filter(Boolean).join(', '))}">${al ? `${al[1][0]}A${b.series <= 1 ? 'C' : 'P'}` : esc(a.kind.replace(/ Award$/, '') + (b.series > 1 ? ` ${b.series === 2 ? '2nd' : '3rd'}` : ''))}</abbr>`; };
  const from = r?.ev ? `<div class="np-w">${bestCode ? `<a href="/en/${season}/events/${encodeURIComponent(bestCode)}">${esc(r.ev)}</a>` : `<span>${esc(r.ev)}</span>`}${bestAw.map(awTag).join('')}${bestEv?.start ? `<time>${dayOf(bestEv.start, 'numeric')}</time>` : ''}</div>` : '';
  const phoneCard = concept && r ? `<div class="tp-now"><dl><div class="np-m"><dt>npOPR</dt><dd><b>${r.np.toFixed(1)}</b><small>points a match</small></dd></div>${nowRow(ICO('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>') + 'World', P.rank.world, P.rank.worldOf)}${nowRow(flagImg(P.c) + nation(P.country ?? 'Country'), P.rank.country, P.rank.countryOf)}${nowRow(ICO('<path d="M12 21s7-6.2 7-11.5a7 7 0 00-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>') + esc(P.state ?? 'State'), P.rank.state, P.rank.stateOf)}</dl>${from}</div>` : '';
  // The same block on a computer, opposite the name; a team with a robot photo keeps its photo card there.
  const wideCard = P.photo ? '' : phoneCard.replace('class="tp-now"', 'class="tp-now wide"');
  const games = r ? r.w + r.l + r.t : 0;
  const pct = (v: number) => (r && r.np > 0 ? ((v / r.np) * 100).toFixed(1) : '0');
  // Сезон без строк в базе: события, рекорд и процент побед -- из истории команды.
  const past = !r ? P.career.find((c) => c.season === season) : undefined;
  // Сайт и Instagram -- отдельными кнопками. «Сайт», который на деле Instagram, идёт в Instagram.
  const siteIsIg = !!P.info.website && /instagram\.com\//i.test(P.info.website);
  const igUrl = P.instagram ?? (siteIsIg ? P.info.website : null);
  const siteUrl = siteIsIg ? null : P.info.website;
  const links = siteUrl || igUrl ? `<div class="tp-links">${siteUrl ? `<a class="tp-link" href="${esc(siteUrl)}" target="_blank" rel="noopener noreferrer nofollow">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
      <span>${esc(siteUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span>${concept ? '<b>Website</b>' : ''}</a>` : ''}${igUrl ? `<a class="tp-link ig2" href="${esc(igUrl)}" target="_blank" rel="noopener noreferrer nofollow">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"/></svg>
      <span>@${esc(igUrl.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, ''))}</span>${concept ? '<b>Instagram</b>' : ''}</a>` : ''}</div>` : '';
  const card = r ? `<article class="lead-card">
          ${P.photo ? `<div class="lead-shot"><img src="${P.photo}" alt="Team ${P.n}'s robot" width="1440" height="1440">${r.r <= 10 ? `<span class="lead-rank">#${r.r} in world</span>` : ''}</div>` : ''}
          <div class="lead-body">
            <div class="lead-figure"><span class="v" data-count="${r.np}" data-dec="1">${r.np.toFixed(1)}</span><span class="k">npOPR &middot; best event</span></div>
            <p class="lead-foot">${evLink(season, r.ec, r.ev)}${r.ed ? ` &middot; ${esc(longDate(r.ed))}` : ''}</p>
          </div>
        </article>` : `<article class="lead-card lead-empty"><p class="le-tag">${esc(info.years)}</p>${past
          ? `<p class="le-h">OPR not loaded yet</p><p class="le-p">This season&rsquo;s match results are not in the site yet. The record, events and awards below come from FIRST.</p>`
          : `<p class="le-h">No scored match yet</p><p class="le-p">${esc(P.m)} has not played a scored match this season.</p>`}</article>`;
  const stat = (k: string, v: string, sub = '') => `<div class="tp-st"><dt>${k}</dt><dd>${v}</dd>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const pg = past ? past.w + past.l + past.t : 0;
  const nEvents = P.events.length || past?.events || P.apiEvents.length;
  const stats = r || !past ? `<dl class="tp-stats">
      ${stat('Events', String(nEvents))}
      ${stat('Record', r ? `<span style="color:${r.l === 0 && games ? 'var(--good)' : 'var(--ink)'}">${r.w}&ndash;${r.l}${r.t ? '&ndash;' + r.t : ''}</span>` : '&ndash;', 'qualification')}
      ${stat('Win rate', games ? `${Math.round((r!.w / games) * 100)}%` : '&ndash;', games ? `of ${games} qualification` : '')}
      ${stat('Best match', r?.mx != null ? String(r.mx) : '&ndash;', 'penalty-free')}
      ${stat('Average', r?.avg != null ? String(r.avg) : '&ndash;', 'at best event')}
    </dl>` : `<dl class="tp-stats">
      ${stat('Events', String(nEvents))}
      ${stat('Record', `${past.w}&ndash;${past.l}${past.t ? '&ndash;' + past.t : ''}`, 'all matches')}
      ${stat('Win rate', pg ? `${Math.round((past.w / pg) * 100)}%` : '&ndash;', pg ? `of ${pg} matches` : '')}
      ${stat('Best rank', past.peak ? String(past.peak) : '&ndash;', 'at an event')}
      ${stat('Awards', String(P.banners.filter((b) => b.season === season).length), 'this season')}
    </dl>`;
  const team1 = (x: { n: number; m: string; g: string | null }) =>
    `<a class="tp-mt" href="/en/${season}/teams/${x.n}" title="${esc(x.m)}"><img src="${logo(x.n, x.g)}" alt="" width="20" height="20" loading="lazy"><span>${esc(x.m)}</span></a>`;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const short = (iso: string | null) => (iso ? `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}` : '');
  // События в стиле FTSee: шапка с полосками результатов, матчи -- альянсы карточками.
  const me = { n: P.n, m: P.m, g: P.g };
  const tcard = (t: { n: number; m: string; g: string | null }, mine: boolean) =>
    `<a class="ec${mine ? ' me' : ''}" href="/en/${season}/teams/${t.n}" title="${esc(t.m)}"><img src="${logo(t.n, t.g)}" alt="" width="28" height="28" loading="lazy"><span><b>${t.n}</b><small>${esc(t.m)}</small></span></a>`;
  const segs = (list: { res: string | null }[]) => `<span class="sg">${list.map((m) => `<i class="${m.res === 'W' ? 'w' : m.res === 'L' ? 'l' : 't'}"></i>`).join('') || '<i class="e"></i>'}</span>`;
  // Концепт: та же строка матча, что в Top Matches; своя команда выделена, рядом RP и исход.
  const cTeam = (t: { n: number; m: string; g: string | null }) =>
    `<a class="${t.n === P.n ? 'me' : ''}" href="/en/${season}/teams/${t.n}"><img src="${logo(t.n, t.g)}" alt="" width="26" height="26" loading="lazy"><span><b>${esc(t.m)}</b><em>${t.n}</em></span></a>`;
  const cRow = (m: (typeof P.events)[number]['matches'][number], event: string) => {
    const ours = [me, ...m.with], isRed = m.side === 'red', red = isRed ? ours : m.vs, blue = isRed ? m.vs : ours;
    const rs = isRed ? m.tot : m.opp, bs = isRed ? m.opp : m.tot, q = m.no.startsWith('Q');
    return matchRow({ attrs: `data-ec="${esc(m.ec)}" data-key="${esc(m.key)}" data-title="${q ? 'Qualification' : 'Playoff match'} ${m.no.slice(1)}, ${esc(event)}"`, no: m.no, res: m.res, r: rs, b: bs, rrp: q ? (isRed ? m.rp : m.orp) : null, brp: q ? (isRed ? m.orp : m.rp) : null, red: red.map(cTeam).join(''), blue: blue.map(cTeam).join('') });
  };
  type Ev = (typeof P.events)[number];
  /* Wrapped: одна плотная картинка за турнир или сезон, её рисует public/ui3/wrapped.js. */
  const src = (t: { n: number; m: string; g: string | null }) => ({ n: t.n, m: t.m, src: logoBig(t.n, t.g) });
  const rec = (x: { res: string | null }[]) => { const c = (r: string) => x.filter((m) => m.res === r).length; return `${c('W')}\u2013${c('L')}${c('T') ? `\u2013${c('T')}` : ''}`; };
  const mostMate = (ms: Ev['matches']) => matesOf(ms).sort((a, b) => b.k - a.k || b.w - a.w)[0];
  const matesOf = (ms: Ev['matches']) => {
    const mates = new Map<number, { t: Ev['matches'][number]['with'][number]; k: number; w: number; s: number }>();
    for (const m of ms) for (const x of m.with) { const v = mates.get(x.n) ?? { t: x, k: 0, w: 0, s: 0 }; v.k++; if (m.res === 'W') v.w++; v.s += m.tot!; mates.set(x.n, v); }
    return [...mates.values()];
  };
  // Лучший матч без фолов считается вместе с плей-офф, как и рекорд.
  const bestP = (evs: Ev[]) => { const v = evs.flatMap((e) => [e.mx, ...e.matches.map((m) => m.p)]).filter((x): x is number => x != null); return v.length ? Math.max(...v) : null; };
  // Awards as pennants: the winning alliance's captain is WAC, its pick WAP.
  const tagsOf = (name: string) => [...new Map(wonAt(name).map((b) => { const a = awardOf(b), k = a.kind === 'Winning Alliance' ? (/captain/.test(a.note) ? 'WAC' : 'WAP') : a.kind === 'Finalist Alliance' ? (/captain/.test(a.note) ? 'FAC' : 'FAP') : a.kind.replace(/ Award$/, '').toUpperCase();
    return [k, [k, k === 'INSPIRE' || b.series > 1 && !/Alliance/.test(a.kind) ? ['1ST', '2ND', '3RD'][b.series - 1] ?? '' : '', k === 'INSPIRE' ? 1 : 0]] as const; })).values()].sort((a, b) => +b[2] - +a[2]);
  const wlOf = (x: { res: string | null }[]) => ['W', 'L', 'T'].map((c) => x.filter((m) => m.res === c).length);
  const bestOf = (ms: Ev['matches'], label: string, note: string) => {
    if (!ms.length) return null;
    const b = ms.reduce((x, y) => (y.p > x.p ? y : x)), mine = { s: b.tot, t: [me, ...b.with].map(src) }, other = { s: b.opp, t: b.vs.map(src) }, red = b.side === 'red';
    return { label, note: `${b.no}, ${note}`, ec: b.ec, key: b.key, red: red ? mine : other, blue: red ? other : mine, win: b.tot === b.opp ? '' : (b.tot! > b.opp!) === red ? 'red' : 'blue' };
  };
  const avgOf = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const wrCard = (d: object) => {
    const country = (P.country ?? '').length > 13 && P.c ? P.c.toUpperCase() : P.country ?? 'Country';
    const places = ([['World', P.places.np?.[0], P.rank.worldOf], [country, P.places.np?.[1], P.rank.countryOf], [/^\d+$/.test(P.state ?? '') ? 'Province' : P.state, P.places.np?.[2], P.rank.stateOf]] as const).filter((x) => x[1]).map(([k, v, of]) => [k, n0(v!), n0(of)]);
    // FIRST's full season logo in its own colours; those with dark lettering carry a white contour to read on black.
    return `data-w="${esc(JSON.stringify({ ...src(me), flag: P.c ? `/flags/${P.c.toLowerCase()}-80.png` : null, st: (/^\d+$/.test(P.state ?? '') ? null : P.state) ?? P.country ?? '', em: `/ui3/s/mark-${season}.png`, places, season_: season, parts: [], figures: [], mates: [], tags: [], ...d }))}"`;
  };
  const seqOf = (ms: Ev['matches']) => ms.map((m) => [m.res, m.tot]);
  // A place belongs to the season's best figure, so it stands only beside that very figure.
  const worldOf = (k: string, v: number) => (P.places[k]?.[0] && Math.abs((P.metrics.find((x) => x.k === k)?.v ?? v) - v) < 0.06 ? n0(P.places[k][0]!) : null);
  const wrapped = (e: Ev) => {
    const ms = e.matches.filter((m) => m.tot != null && m.opp != null); if (!ms.length) return '';
    const q = ms.filter((m) => m.no.startsWith('Q')), po = ms.filter((m) => !m.no.startsWith('Q')), avg = (v: Ev['matches']) => Math.round(avgOf(v.map((m) => m.tot!)));
    const rps = q.map((m) => m.rp).filter((v): v is number => v != null), pals = [...new Map(po.flatMap((m) => m.with).map((t) => [t.n, t])).values()].slice(0, 2);
    const role = wonAt(e.name).map(awardOf).find((a) => / Alliance/.test(a.kind)), best = e.np != null && e.np === r?.np;
    const data = wrCard({
      title: [e.name, dayOf(e.start, 'numeric')].filter(Boolean).join(', '), hero: e.np != null ? [best ? 'Best npOPR this season' : 'npOPR at this event', e.np.toFixed(1)] : ['Average score', avg(ms)],
      // Places are for the season's best npOPR, so they stand here only when it was set at this event.
      ...(best ? {} : { places: [e.rank && e.of ? ['Rank', n0(e.rank), n0(e.of)] : null, e.oprRank && e.oprOf ? ['npOPR rank', n0(e.oprRank), n0(e.oprOf)] : null, r ? ['Season best', r.np.toFixed(1), null] : null].filter(Boolean) }),
      phase: e.np != null && e.au != null && e.te != null ? [[e.au, best ? worldOf('au', e.au) : null], [e.te + (e.en ?? 0), best ? worldOf('te', e.te + (e.en ?? 0)) : null]] : null,
      card: 'Team Event Wrapped', parts: ([['Qualification', q], ['Playoffs', po]] as const).filter((v) => v[1].length).map(([title, v]) => ({ title, wl: wlOf(v), seq: seqOf(v) })),
      figures: [e.rank && best ? ['Rank', `#${e.rank}`, e.of ? `of ${e.of}` : ''] : null, e.oprRank && best ? ['npOPR rank', `#${e.oprRank}`, e.oprOf ? `of ${e.oprOf}` : ''] : null, rps.length ? ['Average RP', avgOf(rps).toFixed(1)] : null, ['Average score', avg(ms)]].filter(Boolean),
      best: bestOf(ms, 'Best match', `${Math.max(...ms.map((m) => m.p))} without fouls`), tags: tagsOf(e.name),
      mates: ((a) => { const o = q.length ? q.reduce((x, y) => (y.p > x.p ? y : x)) : null, w = o?.with[0], solo = a && w && a.t.n === w.n; return solo && (po.length || a.k > 1) ? [[`${po.length ? 'Playoff' : 'Most frequent'} and best qualification partner`, src(a.t), `${o!.tot} points, won ${a.w} of ${a.k}`]] : [a && (po.length || a.k > 1) ? [po.length ? 'Playoff partner' : 'Most matches together', src(a.t), `won ${a.w} of ${a.k}`] : null, w ? ['Best qualification with', src(w), `${o!.tot} points`] : null].filter(Boolean); })(mostMate(po.length ? po : ms)),
    });
    return wrDialog('Team Event Wrapped', data, `${P.m} at ${e.name}: record ${rec(ms)}, npOPR ${e.np ?? 'not known'}`);
  };
  /* То же за сезон: кнопка у списка турниров. */
  const seasonWrapped = () => {
    const evs = P.events.filter((e) => e.matches.some((m) => m.tot != null && m.opp != null)); if (!concept || !r || !evs.length) return '';
    const ms = evs.flatMap((e) => e.matches).filter((m) => m.tot != null && m.opp != null);
    const top = ms.reduce((a, b) => (b.p > a.p ? b : a)), te = P.metrics.find((v) => v.k === 'te')?.v, ranks = evs.map((e) => e.rank).filter((v): v is number => v != null);
    const often = mostMate(ms), wl = wlOf(ms), brief = evs.length > 3;
    const data = wrCard({
      card: 'Season Wrapped', title: `Season ${info.years}`, hero: ['Best npOPR this season', r.np.toFixed(1)], phase: te != null ? [[r.au, worldOf('au', r.au)], [te, worldOf('te', te)]] : null,
      season: { facts: [['Record', wl[2] ? wl : wl.slice(0, 2)], ['Matches won', `${+(wl[0] / ms.length * 100).toFixed(1)}%`], ['Points scored', n0(ms.reduce((a, m) => a + m.tot!, 0))], ranks.length ? ['Best rank', `#${Math.min(...ranks)}`] : ['Events', evs.length]],
        bars: evs.filter((e) => e.np != null).slice(-6).map((e) => ({ m: brief ? dayOf(e.start) : e.name, v: e.np, wl: wlOf(e.matches), rank: e.rank, tags: tagsOf(e.name) })) },
      best: bestOf(ms, 'Best match', evs.find((e) => e.matches.includes(top))!.name),
      mates: (top.with[0] && often?.t.n === top.with[0].n ? [['Best partner and most matches together', src(often.t), `${top.tot} points, won ${often.w} of ${often.k}`]] : [top.with[0] ? ['Best partner', src(top.with[0]), `${top.tot} points`] : null, often && often.k > 1 ? ['Most matches together', src(often.t), `won ${often.w} of ${often.k}`] : null]).filter(Boolean),
    });
    return wrDialog('Season Wrapped', data, `${P.m}, season ${info.years}: npOPR ${r.np.toFixed(1)}, record ${rec(ms)}`);
  };
  const cEvent = (e: Ev, q: Ev['matches'], po: Ev['matches'], i: number) => {
    const list = (x: Ev['matches']) => (x.length ? matchHead(x === q) + x.map((m) => cRow(m, e.name)).join('') : '');
    const t = ([['Qualification', list(q)], ['Playoffs', list(po)]] as [string, string][]).filter((x) => x[1]), w = wrapped(e);
    return `<div class="et"><div class="et-h"><div class="ev-tabs" role="tablist" aria-label="${esc(e.name)}">${t.map(([l], k) => `<button type="button" role="tab" id="t${i}-${k}" data-p="p${i}-${k}" aria-controls="p${i}-${k}" aria-selected="${!k}" tabindex="${k ? -1 : 0}"><span>${l}</span></button>`).join('')}</div>${w ? `<button class="sw-b" type="button" aria-haspopup="dialog">Team Event Wrapped</button>${w}` : ''}</div>
      ${t.map(([, html], k) => `<div class="ed-p" id="p${i}-${k}" role="tabpanel" aria-labelledby="t${i}-${k}"${k ? ' hidden' : ''}>${html}</div>`).join('')}</div>`;
  };
  // The season as one table. A row answers three things: which event, how it went, what was won. The rest waits in the opened row.
  const erHead = P.events.length ? '<div class="er er-h" aria-hidden="true"><span>Date</span><span>Event</span><span></span><span>Rank</span><span>Record</span><span>npOPR</span><span></span></div>' : '';
  const erName = (name: string, start: string | null, where: string | null | undefined, href: string | null) => {
    const [title, ...rest] = name.replace(' - FIRST Tech Challenge', '').split(/ - (?=[^-]* Division$)/), at = (where ?? '').split(', '), st = at.at(-1) ?? '';
    // A two-letter state helps the reader; FIRST's three-letter region codes do not.
    const city = at.length > 1 ? [at.at(-2), /^[A-Z]{2}$/.test(st) ? st : ''].filter(Boolean).join(', ') : st;
    return `<time class="er-d"><b>${short(start).split(' ')[0]}</b> ${short(start).split(' ')[1] ?? ''}</time><div class="er-n">${href ? `<a class="ev2-n" href="${href}">${esc(title)}</a>` : `<span class="ev2-n">${esc(title)}</span>`}<small>${esc([...rest, city].filter(Boolean).join(', '))}</small></div>`;
  };
  const evHref = (code: string) => `/en/${season}/events/${encodeURIComponent(code)}`;
  // The same code twice is a division and the whole event, both won: one tag with a count.
  const tagged = (name: string) => { const g = new Map<string, Won[]>(); for (const b of awardsAt(name)) { const k = awTag(b).replace(/<[^>]*>/g, ''); g.set(k, [...(g.get(k) ?? []), b]); }
    // The same objects as in the Awards strip above: a pennant for an Inspire or a winning alliance, a trophy for the rest.
    const pic = (b: Won) => { const k = awardOf(b).kind; return k === 'Winning Alliance' || (k === 'Inspire Award' && b.series <= 1) ? `<i class="${k === 'Inspire Award' ? 'i' : ''}"></i>` : `<img src="/ui3/aw/${/ Alliance$/.test(k) ? 'alliance' : 'judged'}.webp" alt="" height="40" loading="lazy">`; };
    return [...g.values()].map((x) => `<span>${pic(x[0])}${awTag(x[0])}${x.length > 1 ? `<small>&times;${x.length}</small>` : ''}</span>`).join(''); };
  const npTop = Math.max(...P.events.map((e) => e.np ?? 0), 0);
  const events = P.events.slice().reverse().map((e, i) => {
    const q = e.matches.filter((m) => m.no.startsWith('Q')), po = e.matches.filter((m) => m.no.startsWith('P'));
    const pw = po.filter((m) => m.res === 'W').length, pl = po.filter((m) => m.res === 'L').length;
    const [w, l, t] = wlOf(e.matches), some = (v: string | number | null | undefined) => (v == null || v === '' ? '&ndash;' : v);
    const more = ([['Quals', q.length ? `${e.w}&ndash;${e.l}${e.t ? `&ndash;${e.t}` : ''}` : ''], ['Playoffs', po.length ? `${pw}&ndash;${pl}` : ''], ['R<i>anking </i>S<i>core</i>', e.rs?.toFixed(2)], ['Best<i> score</i>', bestP([e])], ['Auto<i> OPR</i>', e.au?.toFixed(1)], ['TeleOp<i> OPR</i>', e.te?.toFixed(1)], ['Endgame<i> OPR</i>', e.en?.toFixed(1)]] as const).filter(([, v]) => v != null && v !== '');
    const rows = [...po.slice().reverse(), ...q.slice().reverse()].map((m) => {
      const ours = [me, ...m.with], red = m.side === 'red' ? ours : m.vs, blue = m.side === 'red' ? m.vs : ours;
      const rs = m.side === 'red' ? m.tot : m.opp, bs = m.side === 'red' ? m.opp : m.tot, mx = Math.max(rs ?? 0, bs ?? 0, 1);
      const title = m.no.startsWith('Q') ? `Qualification ${m.no.slice(1)}` : `Playoff match ${m.no.slice(1)}`;
      return `<tr class="${m.res === 'W' ? 'w' : m.res === 'L' ? 'l' : ''}" data-ec="${esc(m.ec)}" data-key="${esc(m.key)}" data-title="${esc(title)} &middot; ${esc(e.name)}">
          <td class="mn mx-open" role="button" tabindex="0" title="Score breakdown">${m.no}${m.res === 'W' ? '<i>&#10003;</i>' : m.res === 'L' ? '<i class="x">&#10007;</i>' : ''}</td>
          <td class="rs mx-open" role="button" tabindex="0" title="Score breakdown"><span class="r" style="--w:${((rs ?? 0) / mx * 100).toFixed(0)}%">${rs ?? '&ndash;'}${(m.side === 'red' ? m.rp : m.orp) != null ? `<em>${m.side === 'red' ? m.rp : m.orp}</em>` : ''}</span><span class="b" style="--w:${((bs ?? 0) / mx * 100).toFixed(0)}%">${bs ?? '&ndash;'}${(m.side === 'red' ? m.orp : m.rp) != null ? `<em>${m.side === 'red' ? m.orp : m.rp}</em>` : ''}</span></td>
          <td class="al red${m.side === 'red' ? ' ours' : ''}">${red.map((t) => tcard(t, t.n === P.n)).join('')}</td>
          <td class="al blue${m.side === 'blue' ? ' ours' : ''}">${blue.map((t) => tcard(t, t.n === P.n)).join('')}</td>
        </tr>`; }).join('');
    return `
      <details class="ev2" style="--i:${i}">
        <summary>
          <div class="er">${erName(e.name, e.start, e.where, evHref(e.matches[0]?.ec ?? e.code))}<div class="er-a">${tagged(e.name)}</div>
            <div class="er-c"><span>Rank</span><b>${e.rank ? `${e.rank}${e.of ? `<small>of ${e.of}</small>` : ''}` : e.lr ? `${e.lr}<small>league</small>` : '&ndash;'}</b></div><div class="er-c"><span>Record</span><b>${w + l + t ? `${w}&ndash;${l}${t ? `&ndash;${t}` : ''}` : '&ndash;'}</b></div><div class="er-c np${e.np != null && e.np === npTop && P.events.length > 1 ? ' top' : ''}"><span>npOPR</span><b>${some(e.np?.toFixed(1))}</b>${e.np != null && e.np === npTop && P.events.length > 1 ? '<em>season best</em>' : ''}</div>
            <svg class="tp-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></div>
        </summary>
        ${more.length ? `<dl class="er-m">${more.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
        ${concept && e.matches.length ? cEvent(e, q, po, i) : rows ? `<table class="ev2-t"><thead><tr><th>Match</th><th>Score &middot; RP</th><th class="rh">Red alliance</th><th class="bh">Blue alliance</th></tr></thead><tbody>${rows}</tbody></table>`
          : '<p class="tp-none" style="padding:0 16px 14px">Match list for this event is not loaded yet.</p>'}
      </details>`; }).join('');
  const upcoming = P.upcoming.map((u) => `
      <div class="ev2 up"><a class="ev2-h er" href="${evHref(u.code)}">${erName(u.name, u.start, u.where, null)}<span class="tag-up">Upcoming</span></a></div>`).join('');
  // Награды: одинаковые -- одной плашкой с числом.
  const awardChips = (list: string[]) => {
    const m = new Map<string, number>();
    for (const a of list) m.set(a, (m.get(a) ?? 0) + 1);
    return [...m].map(([a, k]) => `<span class="tp-aw${/^Inspire/.test(a) ? ' i' : /Winning Alliance/.test(a) ? ' w' : ''}">${esc(a)}${k > 1 ? ` <b>&times;${k}</b>` : ''}</span>`).join('');
  };
  const career = P.career.filter((c) => c.events > 0 || c.w + c.l + c.t > 0);
  // --- Выбор сезона: только сезоны, в которых команда играла.
  const pills = P.seasons.length > 1 ? `<nav class="tp-pills" aria-label="Season">${P.seasons.map((y) => {
    const si = seasonInfo(y);
    return `<a class="tp-pill${y === season ? ' on' : ''}" href="/en/${y}/teams/${P.n}"${y === season ? ' aria-current="page"' : ''}>
      <img src="${si.logo}" alt="" width="22" height="22" loading="lazy">${concept ? `<img class="em" src="/ui3/s/${y}.png" alt="" width="44" height="44">` : ''}<span>${esc(si.years.slice(0, 4))}</span></a>`; }).join('')}</nav>` : '';
  // --- Места в мире по цифрам + радар сильных сторон (доля команд ниже).
  const byK = Object.fromEntries(P.metrics.map((m) => [m.k, m]));
  const axes = (['np', 'au', 'te', 'en'] as const).map((k, i) => ({ k, i, label: ({ np: 'npOPR', au: 'Auto', te: 'TeleOp', en: 'Endgame' })[k], pct: byK[k]?.pct ?? 0 }));
  const pt = (i: number, r: number) => { const a = -Math.PI / 2 + i * Math.PI / 2; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r].map((v) => v.toFixed(1)).join(','); };
  const radar = P.metrics.length ? `<svg class="tp-radar" viewBox="-26 -6 252 212" role="img" aria-label="${axes.map((a) => `${a.label}: better than ${a.pct}% of teams`).join(', ')}">
      ${[25, 50, 75, 100].map((r) => `<polygon class="g" points="${axes.map((a) => pt(a.i, r * .8)).join(' ')}"/>`).join('')}
      ${axes.map((a) => `<line class="g" x1="100" y1="100" x2="${pt(a.i, 80).split(',')[0]}" y2="${pt(a.i, 80).split(',')[1]}"/>`).join('')}
      <polygon class="shape" points="${axes.map((a) => pt(a.i, Math.max(4, a.pct) * .8)).join(' ')}"/>
      ${axes.map((a) => `<circle class="dot" cx="${pt(a.i, Math.max(4, a.pct) * .8).split(',')[0]}" cy="${pt(a.i, Math.max(4, a.pct) * .8).split(',')[1]}" r="3.5"/>`).join('')}
      ${axes.map((a) => { const [x, y] = pt(a.i, 95).split(','); return `<text x="${x}" y="${(+y + 3).toFixed(1)}" text-anchor="middle">${a.label}</text>`; }).join('')}
    </svg>` : '';
  const topPct = (m: { rank: number; of: number }) => { const t = (m.rank / m.of) * 100; return t < 1 ? Math.max(0.1, +t.toFixed(1)).toString() : String(Math.ceil(t)); };
  const thisSeason = P.banners.filter((b) => b.season === season);
  const tile = (k: string, c: string) => { const m = byK[k]; if (!m) return '';
    return `<div class="wt" style="--c:${c}"><span class="tp-ml">${m.label}${k === 'te' ? ' <small>incl. endgame</small>' : ''}</span><b class="wt-v">${m.v}</b>
      <span class="tp-mr"><b class="${m.rank <= 3 ? 'hot' : ''}">#${n0(m.rank)}</b> in world${m.rank === 1 ? ' &middot; <span class="tp-best">best of all</span>' : ` &middot; beats ${m.pct.toFixed(2)}%`}</span>
      <span class="wt-b"><i style="--w:${m.pct}%"></i></span></div>`; };
  const metricsBlock = P.metrics.length ? `
    <section class="wrap tp-sec">
      <div class="sec-head"><h2>Against the world</h2><span class="rule"></span><span class="note">Each figure is the team&rsquo;s best this season, ranked among ${n0(P.metrics[0].of)} teams</span></div>
      <div class="tp-world">${tile('np', 'var(--accent)')}${tile('au', 'var(--s-auto)')}${tile('te', 'var(--s-tele)')}${tile('en', 'var(--s-end)')}</div>
      ${thisSeason.length && !concept ? `<div class="aws"><span class="tp-ml">Awards this season</span>${thisSeason.map((b) => {
        const k = /^Inspire/.test(b.name) ? 'o' : /Winning Alliance/.test(b.name) ? 'b' : /Finalist/.test(b.name) ? 'g' : 't';
        return `<span class="aw1 ${k}">${esc(b.name)} &middot; ${esc(b.event)}</span>`; }).join('')}</div>` : ''}
    </section>` : '';
  // --- Награды-вымпелы: цвет по виду, роль в альянсе, место, турнир.
  const banner = (b: { season: number; name: string; series: number; event: string }, i: number) => {
    const alliance = /(Winning|Finalist) Alliance/.exec(b.name);
    const kind = /^Inspire/.test(b.name) ? 'insp' : alliance?.[1] === 'Winning' ? 'win' : alliance ? 'fin' : /Dean.s List/.test(b.name) ? 'dean' : 'other';
    const role = alliance ? `${alliance[1][0]}A${/Captain/.test(b.name) ? 'C' : 'P'}` : '';
    const division = /^(.*?) Division /.exec(b.name)?.[1];
    const title = alliance ? `${alliance[1]} Alliance` : b.name.replace(/ Award.*$/, '').replace(/ (2nd|3rd) Place$/, '');
    const place = !alliance && b.series > 1 ? (b.series === 2 ? '2nd' : b.series === 3 ? '3rd' : `${b.series}th`) : '';
    return `<div class="bn ${kind}${i >= 14 ? ' more' : ''}" style="--i:${Math.min(i, 30)}" title="${esc(b.name)} · ${esc(b.event)}">
        <span class="bn-y">${b.season}</span>
        <span class="bn-t">${esc(title)}${kind === 'insp' || (!alliance && kind !== 'dean') ? ' Award' : ''}</span>
        ${role || place || division ? `<span class="bn-r">${[division, role, place].filter(Boolean).map((x) => esc(x!)).join(' &middot; ')}</span>` : ''}
        <span class="bn-e">${esc(b.event)}</span>
      </div>`;
  };
  const banners = P.banners.length ? `
    <section class="wrap tp-sec">
      <div class="sec-head"><h2>Awards</h2><span class="rule"></span><span class="note">${P.banners.length} awards, every season</span></div>
      <div class="bns" id="bns">${P.banners.map(banner).join('')}</div>
      ${P.banners.length > 14 ? `<button class="bn-all" type="button" aria-controls="bns" aria-expanded="false" onclick="const b=document.getElementById('bns'),on=b.classList.toggle('all');this.setAttribute('aria-expanded',on);this.textContent=on?'Show fewer':'Show all ${P.banners.length} awards'">Show all ${P.banners.length} awards</button>` : ''}
    </section>` : '';
  const played = P.partners.length ? `<div><div class="sec-head"><h2>Played with</h2><span class="rule"></span><span class="note">partners this season</span></div>
      <div class="lst">${P.partners.map((t) => `<a class="lr" href="/en/${season}/teams/${t.n}"><img src="${logo(t.n, t.g)}" alt="" width="26" height="26" loading="lazy">
        <span class="lr-n">${esc(t.m)}<small>${t.n}</small></span><span class="lr-c">${t.games} match${t.games === 1 ? '' : 'es'}</span><span class="lr-r ${t.l ? '' : 'g'}">${t.w}&ndash;${t.l}</span></a>`).join('')}</div></div>` : '';
  const hist = career.length ? `<div><div class="sec-head"><h2>Seasons</h2><span class="rule"></span><span class="note">record by season</span></div>
      <div class="lst">${career.slice().reverse().map((c) => { const g = c.w + c.l + c.t;
        return `<a class="lr" href="/en/${c.season}/teams/${P.n}"><img src="${seasonInfo(c.season).logo}" alt="" width="26" height="26" loading="lazy" style="object-fit:contain">
          <span class="lr-n">${esc(seasonInfo(c.season).years)}<small>${esc(seasonInfo(c.season).game)}</small></span><span class="lr-c">${c.events} events</span>
          <span class="lr-r">${c.w}&ndash;${c.l}${c.t ? '&ndash;' + c.t : ''}${g ? ` &middot; ${Math.round((c.w / g) * 100)}%` : ''}</span></a>`; }).join('')}</div></div>` : '';
  const against = P.rivals.length ? `<div><div class="sec-head"><h2>Played against</h2><span class="rule"></span><span class="note">most faced this season</span></div>
      <div class="lst">${P.rivals.map((t) => `<a class="lr" href="/en/${season}/teams/${t.n}"><img src="${logo(t.n, t.g)}" alt="" width="26" height="26" loading="lazy">
        <span class="lr-n">${esc(t.m)}<small>${t.n}</small></span><span class="lr-c">${t.games} match${t.games === 1 ? '' : 'es'}</span><span class="lr-r ${t.l ? (t.w ? '' : 'r') : 'g'}">${t.w}&ndash;${t.l}</span></a>`).join('')}</div></div>` : '';
  // С кем / против кого -- всегда парой (как на Dotabuff); сезоны -- своей строкой ниже.
  const seasons = (played || against ? `<section class="wrap tp-sec"><div class="two-c">${played}${against}</div></section>` : '')
    + (hist ? `<section class="wrap tp-sec">${hist}</section>` : '');
  /* ---- Концепт: награды списком по сезонам и турнирам, партнёры и соперники со средним счётом, сезоны таблицей ---- */
  // As on FIRST's own team page, a banner is for an Inspire Award (first place) or a Winning Alliance. Other awards go in the list below.
  const tier = (b: Won) => { const t = (b.type ?? '').toLowerCase().replace(/[^a-z]/g, ''); return t === 'firstchampionship' ? 'FIRST Championship' : t.startsWith('premier') ? 'Premier Event' : ''; };
  const place = (b: Won) => { const div = /[^-,]*? Division$/.exec(b.event)?.[0].trim(), name = b.event.replace(/ - [^-]* Division$/, '');
    if (tier(b) === 'FIRST Championship') return [/Houston|Detroit|St\. Louis/.exec(name)?.[0], div].filter(Boolean).join(', ') || 'World final';
    return [tier(b) ? name.replace(/ Premier Event.*$/, '') : name, div].filter(Boolean).join(', '); };
  const isWin = (b: Won) => { const k = awardOf(b).kind; return k === 'Winning Alliance' || (k === 'Inspire Award' && b.series <= 1); };
  const weight = (b: Won) => (tier(b) === 'FIRST Championship' ? (place(b) === 'World final' ? -1 : 0) : isWin(b) ? (awardOf(b).kind === 'Inspire Award' ? 1 : 2) : /^Inspire/.test(b.name) ? 3 : /Finalist/.test(b.name) ? 4 : 5);
  const div = (b: Won) => /[^-,]*? Division$/.exec(b.event)?.[0].trim() ?? /^[^,]* Division/.exec(awardOf(b).note)?.[0] ?? '';
  const nth = (b: Won) => (/ Alliance$/.test(awardOf(b).kind) || b.series < 2 ? '' : b.series === 2 ? ' 2nd' : ' 3rd');
  /** Worlds and Premier Events hang as banners that open large; every other win is a pennant, as on the official site; the rest are trophies. */
  const winBanner = (b: Won) => {
    const { kind } = awardOf(b), years = seasonInfo(b.season).years, say = `${kind}${nth(b)}, ${b.event}, ${years}`;
    if (tier(b)) return `<li><button class="abn" type="button" aria-haspopup="dialog" aria-label="${esc(say)}" data-name="${esc(`${P.n}-${b.season}-${kind}${nth(b)}-${b.event}`)}">${awardBanner({ worlds: tier(b) === 'FIRST Championship', event: b.event.replace(/ Premier Event.*$/, '').replace(' - ', ' '), division: div(b) || (tier(b) === 'FIRST Championship' && / Alliance$/.test(kind) ? 'World Final' : ''), award: `${kind}${nth(b)}`, years })}</button></li>`;
    const [open, shut] = b.ec ? [`a href="/en/${b.season}/events/${encodeURIComponent(b.ec)}"`, 'a'] : ['div', 'div'];
    if (!isWin(b)) return `<li><${open} class="trp" title="${esc(say)}"><img src="/ui3/aw/${/ Alliance$/.test(kind) ? 'alliance' : 'judged'}.webp" alt="" width="300" height="${/ Alliance$/.test(kind) ? 480 : 320}" loading="lazy"><strong>${esc(kind.replace(/ Award$/, ''))}${nth(b)}</strong><span>${esc(b.event.replace(/ - [^-]* Division$/, ''))}</span><b>${esc(years)}</b></${shut}></li>`;
    return `<li><${open} class="bnr${kind === 'Inspire Award' ? ' i' : ''}" title="${esc(say)}"><b>${esc(years)}</b><strong>${esc(kind.replace(/ Award$/, '').toUpperCase())}</strong><span>${esc(b.event.replace(/ - [^-]* Division$/, ''))}${div(b) ? `, ${esc(div(b))}` : ''}</span></${shut}></li>`;
  };
  const big = P.banners.filter((b) => b.season === season).sort((a, b) => Number(!tier(a)) - Number(!tier(b)) || Number(isWin(b)) - Number(isWin(a)) || weight(a) - weight(b));
  const topAwards = big.length ? `<section class="wrap tp-sec" id="top-aw"><div class="ta-p"><div class="sec-head"><h2>Awards</h2><span class="rule"></span></div><ul class="bnr-w" tabindex="0" aria-label="Awards this season">${big.map(winBanner).join('')}</ul></div></section>` : '';
  const bannerWin = P.banners.some((b) => tier(b)) ? `<dialog class="ctd abn-d" aria-label="Banner"><div class="ctd-card"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="abn-v"></div><button class="abn-s" type="button">Save PNG</button></div></dialog>` : '';
  /* Карьера по сезонам: сезон раскрывается, внутри его награды. */
  const played2 = P.events.flatMap((e) => e.matches), cnt = (x: string) => played2.filter((m) => m.res === x).length;
  const years = new Map(career.map((c) => [c.season, { events: c.events, w: c.w, l: c.l, t: c.t }]));
  if (P.events.length) years.set(season, { events: P.events.length, w: cnt('W'), l: cnt('L'), t: cnt('T') });
  for (const b of P.banners) if (!years.has(b.season)) years.set(b.season, { events: 0, w: 0, l: 0, t: 0 });
  const line = [...years].sort((a, b) => a[0] - b[0]).map(([y, v]) => { const g = v.w + v.l + v.t; return { y, ...v, g, pc: g ? Math.round((v.w / g) * 100) : null, si: seasonInfo(y), aw: P.banners.filter((b) => b.season === y).sort((a, b) => weight(a) - weight(b)) }; });
  const wins2 = line.reduce((a, v) => a + v.w, 0), of = (n: number, w: string) => `${n0(n)} ${w}${n === 1 ? '' : 's'}`;
  const count = (f: (b: Won) => boolean) => P.banners.filter(f).length;
  const sums = [[P.banners.length, 'Awards'], [count((b) => isWin(b) && awardOf(b).kind === 'Inspire Award'), 'Inspire Award'], [count((b) => awardOf(b).kind === 'Winning Alliance'), 'Winning Alliance'], [count((b) => tier(b) === 'FIRST Championship'), 'At the FIRST Championship'], [line.every((v) => v.g) ? wins2 : 0, 'Matches won']] as const;
  /* World rank season by season. The scale is by tens, so a move from 60 to 6 is as tall as one from 600 to 60. */
  const rk = P.ranks.map((x) => (x.season === CURRENT_SEASON && season === x.season && r ? { ...x, rank: P.rank.world, of: P.rank.worldOf } : x));
  const rankChart = () => {
    if (rk.length < 2) return '';
    const lg = (n: number) => Math.log10(n), lo = Math.floor(lg(Math.min(...rk.map((x) => x.rank)))), hi = Math.max(lo + 1, Math.ceil(lg(Math.max(...rk.map((x) => x.rank)))));
    const X = (i: number) => +((i + .5) / rk.length * 100).toFixed(2), Y = (n: number) => +((lg(n) - lo) / (hi - lo) * 100).toFixed(2);
    const best = rk.reduce((a, x) => (x.rank < a.rank ? x : a)), top = (x: (typeof rk)[number]) => { const p = x.rank / x.of * 100; return p < 1 ? Math.max(.1, Math.ceil(p * 10) / 10) : Math.ceil(p); };
    return `<div class="wrk"><div class="wrk-h"><h3>World rank by season</h3><p>Best <b>#${n0(best.rank)}</b> in ${esc(seasonInfo(best.season).years)}</p></div>
      <div class="wrk-c" style="--n:${rk.length}"><div class="wrk-p">${Array.from({ length: hi - lo + 1 }, (_, k) => `<i style="top:${k / (hi - lo) * 100}%"><span>#${n0(10 ** (lo + k))}</span></i>`).join('')}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${rk.slice(1).map((x, i) => `<path d="M${X(i)} ${Y(rk[i].rank)}L${X(i + 1)} ${Y(x.rank)}"${x.season - rk[i].season > 1 ? ' class="gap"' : ''}/>`).join('')}</svg>
        ${rk.map((x, i) => `<span class="wrk-d${x.season === season ? ' on' : ''}${[rk[i - 1], rk[i + 1]].every((o) => !o || o.rank < x.rank) ? ' low' : ''}" style="left:${X(i)}%;top:${Y(x.rank)}%" aria-hidden="true"><b>#${n0(x.rank)}</b></span>`).join('')}</div>
      <ol>${rk.map((x) => `<li${x.season === season ? ' class="on"' : ''}><b>${x.season}<i>${esc(seasonInfo(x.season).years.slice(4))}</i></b><span class="sr">, number ${n0(x.rank)} </span><span class="wrk-of">of ${n0(x.of)}</span><small>top <span>${top(x)}%</span></small></li>`).join('')}</ol></div>
      <p class="wrk-s">Place by the best npOPR of the season. Past seasons from <a href="https://ftcscout.org/teams/${P.n}" target="_blank" rel="noopener noreferrer">FTCScout</a>.</p></div>`;
  };
  const cCareer = line.length ? `
    <div id="aw-sec">
      <details class="fd" id="career"><summary>Career</summary><dl>${sums.filter(([n]) => n).map(([n, k]) => `<div><dt>${k}</dt><dd>${n0(n)}</dd></div>`).join('')}</dl>
      ${rankChart()}
      <div class="cz-l">${line.slice().reverse().map((v) => { const wins = v.aw.filter(isWin), others = v.aw.filter((b) => !isWin(b)), how = [v.events ? of(v.events, 'event') : ''].filter(Boolean).join(', '); return `
      <details class="cz">
        <summary><img src="/ui3/s/mark-${v.y}-s.webp" alt="" width="64" height="44" loading="lazy"><span class="cz-n"><b>${esc(v.si.game)}</b><small>${esc(v.si.years)}${how ? `, ${how}` : ''}</small></span>${v.g ? `<span class="cz-r"><span><b>${v.w}&ndash;${v.l}${v.t ? `&ndash;${v.t}` : ''}</b> ${v.pc}% won</span></span>` : '<span></span>'}<em>${v.aw.length ? of(v.aw.length, 'award') : 'No awards'}</em>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></summary>
        <div class="cz-d">${wins.length ? `<ul class="bnr-w">${wins.map(winBanner).join('')}</ul>` : ''}${others.length ? `<ul class="cz-o">${others.map((b) => { const a = awardOf(b); return `<li><b>${esc(a.kind)}${a.note ? `, ${esc(a.note)}` : ''}</b><span>${evLink(b.season, b.ec, place(b))}</span></li>`; }).join('')}</ul>` : ''}${v.aw.length ? '' : '<p>No awards in this season.</p>'}${v.y !== season && v.events ? `<a class="cc-btn" href="/en/${v.y}/teams/${P.n}">Open ${esc(v.si.years)}</a>` : ''}</div>
      </details>`; }).join('')}</div></details>
    </div>` : '';
  const cCompare = r ? `<section class="wrap tp-sec" id="vs-sec" data-n="${P.n}" hidden>
      <div class="sec-head"><h2>Compare</h2><span class="rule"></span></div>
      <div class="vs-pick"><label for="vs-q">Other team</label><input id="vs-q" type="search" autocomplete="off" spellcheck="false" placeholder="Name or number&hellip;" list="vs-l"><datalist id="vs-l"></datalist></div>
      <div class="vs" aria-live="polite"></div>
    </section>` : '';
  const body = `
    <section class="tp-o">
      <img class="tp-bg" src="${logoBig(P.n, P.g)}" alt="" aria-hidden="true">
      <div class="tp-hud" aria-hidden="true"></div>
      <div class="wrap tp-grid">
        <div>
          <a class="tp-back" href="/en/${season}/rating">&larr; World rankings</a>
          <p class="eyebrow"><i></i>Team ${P.n} &middot; ${esc(info.game)} ${esc(info.years)}</p>
          <div class="tp-id">
            <span class="tp-crest"><img src="${logoBig(P.n, P.g)}" alt="${esc(P.m)} team logo" width="72" height="72"></span>
            <h1><span class="ln"><span>${esc(P.m)}</span></span></h1>${concept ? star('team', P.n, P.m) : ''}
          </div>
          <p class="tp-where">${concept ? `<b>${P.n}</b>` : ''}${flagImg(P.c)}<span>${where}</span></p>
          ${phoneCard}
          <p class="tp-info">${[
            P.info.rookie ? `<span>${concept ? '<em>Rookie year</em>' : ''}<u>Rookie </u><b>${P.info.rookie}</b></span>` : '',
            P.info.school ? `<span>${concept ? '<em>School</em>' : ''}${esc(P.info.school)}</span>` : '',
            P.info.sponsors.length ? `<span>${concept ? '<em>Sponsors</em>' : ''}<u>Sponsors: </u>${P.info.sponsors.map((x) => esc(x)).join(', ')}</span>` : '',
          ].filter(Boolean).join('<i>&middot;</i>')}</p>
          ${links}
          ${pills}
          <div class="tp-rks">${chip(P.rank.world, P.rank.worldOf, 'World')}${chip(P.rank.country, P.rank.countryOf, esc(P.country ?? 'Country'))}${chip(P.rank.state, P.rank.stateOf, esc(P.state ?? 'State'))}</div>
        </div>
        ${wideCard || card}
      </div>
    </section>
    <section class="wrap tp-sec">${stats}</section>
    ${metricsBlock}
    ${concept ? topAwards + bannerWin : ''}
    <section class="wrap tp-sec">
      <div class="sec-head"><h2>Events this season</h2><span class="rule"></span><span class="note">${P.events.length || P.apiEvents.length} events${P.events.length ? ` &middot; ${P.events.reduce((a, e) => a + e.matches.length, 0)} matches` : ''}</span></div>
      ${concept ? cCareer : ''}<div class="tp-evs">${erHead}${upcoming}${events || (P.apiEvents.length ? P.apiEvents.slice().sort((x, y) => String(y.start).localeCompare(String(x.start))).map((e, i) => `
        <div class="ev2 up" style="--i:${i}"><a class="ev2-h er" href="${evHref(e.code)}">${erName(e.name, e.start, null, null)}</a></div>`).join('')
        + '<p class="tp-none">Results for this season are not loaded into the site yet &mdash; the events are listed from FIRST.</p>'
        : '<p class="tp-none">No events this season yet.</p>')}</div>
    </section>
    ${concept ? '' : banners + seasons}`;
  const page = `${head}<main id="main">${body}${footer}</main>
${shared}
<script>
  if (!matchMedia('(prefers-reduced-motion: reduce), (max-width: 700px)').matches) document.querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count, dp = +(el.dataset.dec || 0), t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 1000), e = 1 - Math.pow(1 - k, 3);
      el.textContent = (to * e).toFixed(dp); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  setTimeout(() => document.querySelectorAll('.grow').forEach((g, i) => setTimeout(() => { g.style.width = g.dataset.w + '%'; }, i * 120)), 250);
  // Блоки ниже первого экрана оживают, когда до них докрутили.
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .2 });
  document.querySelectorAll('.tp-world, .bns').forEach((el) => io.observe(el));
</script>
</body>
</html>`;
  if (!concept) return page;
  // Плей-офф в базе лежит отдельно от квалификации: рекорд и процент побед концепт считает по обоим.
  const po = P.events.flatMap((e) => e.matches).filter((m) => m.no.startsWith('P') && m.res);
  const won = (x: string) => po.filter((m) => m.res === x).length;
  const [pw, pl, pt2] = [won('W'), won('L'), won('T')];
  const wlt = (w: number, l: number, ti: number) => `${w}&ndash;${l}${ti ? `&ndash;${ti}` : ''}`;
  const all = r ? games + po.length : 0;
  // Одна полоса вместо двух блоков: npOPR уже стоит в шапке, число событий -- у их списка.
  const cell = (k: string, v: string, sub: string, c = '', unit = '') => `<div><dt>${c ? `<i style="background:var(${c})"></i>` : ''}${k}</dt><dd>${v}${unit && v !== '&ndash;' ? `<em>${unit}</em>` : ''}</dd><small>${sub}</small></div>`;
  const share = (w: number, of: number) => (of ? `${Math.round((w / of) * 100)}% won` : 'no matches');
  const world = (k: string, c: string) => { const m = byK[k]; return m ? cell(k === 'te' ? 'TeleOp + End' : m.label, String(m.v), `<b${m.rank <= 3 ? ' class="hot"' : ''}>#${n0(m.rank)}</b> in world`, c, '<span>best </span>OPR') : ''; };
  const cells = r ? cell('Record', `<span>${wlt(r.w + pw, r.l + pl, r.t + pt2)}</span>`, share(r.w + pw, all))
      + cell('Best match', bestP(P.events) != null ? String(bestP(P.events)) : '&ndash;', 'without fouls', '', 'points') + cell('Average score', r.avg != null ? String(r.avg) : '&ndash;', 'at best event', '', 'points')
      + world('au', '--s-auto') + world('te', '--s-tele') + world('en', '--s-end')
    : past ? cell('Record', wlt(past.w, past.l, past.t), share(past.w, pg)) + cell('Best rank', past.peak ? String(past.peak) : '&ndash;', 'at an event') + cell('Awards', String(thisSeason.length), 'this season') : '';
  const sw = seasonWrapped(), home = (cityCoords.coords as Record<string, number[]>)[`${P.city}|${P.state}|${P.country === 'United States' ? 'USA' : P.country}`];
  // Концепт: тот же профиль, честный пустой сезон и плашка; вид -- правила html.concept в шаблоне.
  return page
    .replace('<section class="tp-o">', () => `<section class="tp-o">${P.c && P.country ? `<div class="tp-map" id="tp-map" data-co="${esc(P.country)}" data-c="${esc(P.c)}"${home ? ` data-at="${home}" data-city="${esc([P.city, P.state].filter(Boolean).join(', '))}"` : ''}></div>` : ''}`)
    .replace(`<section class="wrap tp-sec">${stats}</section>`, () => (cells ? `<section class="wrap ts-w"><dl class="ts">${cells}</dl></section>` : ''))
    .replace(metricsBlock, '')
    .replace('</main>', () => `${sw}</main>`)
    .replace(/<span class="note">\d+ events[^<]*<\/span>/, () => (sw || cCareer ? `<div class="ed-b">${cCareer ? '<button class="st-b" id="go-career" type="button" aria-expanded="false" aria-controls="career">Career</button>' : ''}${sw ? '<button class="sw-b" type="button" aria-haspopup="dialog">Season Wrapped</button>' : ''}</div>` : ''))
    .replace('<p class="le-h">No scored match yet</p>', '<p class="le-h">No match data yet</p>')
    .replace(`${esc(P.m)} has not played a scored match this season.`, `FIRST lists ${P.apiEvents.length || P.events.length} event${(P.apiEvents.length || P.events.length) === 1 ? '' : 's'} for ${esc(P.m)} this season, but no scored match.`)
    .replace('Results for this season are not loaded into the site yet &mdash; the events are listed from FIRST.', 'FIRST has no scored match of this team this season. Events and awards below come from FIRST.');
}

/* ---------------------------------------------------------------------- *
 * Текстовые страницы: About, Legal & Privacy, Terms of Use, Cookies.
 * Написаны людьми, которые делают сайт, а не юристом -- так и сказано.
 * ---------------------------------------------------------------------- */
const UPDATED = '26 December 2026';
const MAIL = '<a href="mailto:ftcanalytics.kz@gmail.com">ftcanalytics.kz@gmail.com</a>';
const API = '<a href="https://ftc-events.firstinspires.org/services/API" target="_blank" rel="noopener noreferrer">FIRST Tech Challenge Events API</a>';
const DOCS: Record<string, { title: string; eyebrow: string; sections: [string, string][] }> = {
  about: { title: 'About FTC Analytics', eyebrow: 'About', sections: [
    ['What this is', `<p>A statistics site for the <i>FIRST</i>&reg; Tech Challenge: every team ranked on penalty-free OPR, the season&rsquo;s highest scores and records, every country, and a profile for every team with its events and matches.</p>`],
    ['Who makes it', `<p>FTC Analytics is built by FTC team <a href="/en/2026/teams/32728">32728 Celestial</a> from Shuchinsk, Kazakhstan. It is independent and non-commercial: no ads, no accounts, nothing for sale.</p>`],
    ['Where the numbers come from', `<p>Team, event, match and award records come from the ${API}, <i>FIRST</i>&rsquo;s official public API. Everything calculated from them &mdash; OPR, npOPR (OPR with penalties taken out), rankings, records &mdash; is computed here and is not provided or checked by <i>FIRST</i>.</p><p>World rank in past seasons, team websites, sponsors and some team logos come from <a href="https://ftcscout.org" target="_blank" rel="noopener noreferrer">FTCScout</a>, an independent community project.</p><p>Robot photographs are shown only when a team has given us its own.</p>`],
    ['Get in touch', `<p>A wrong number, a team that wants its photo added or removed, an idea: ${MAIL}, or <a href="https://www.instagram.com/ftcanalytics/" target="_blank" rel="noopener noreferrer">@ftcanalytics</a> on Instagram.</p>`],
    ['Site admin', `<p><a href="/en/admin">Admin</a>, for the people who run the site. Password needed.</p>`],
  ] },
  legal: { title: 'Legal & Privacy', eyebrow: 'Legal', sections: [
    ['Not affiliated with FIRST', `<p>FTC Analytics is an independent, non-commercial project. It is not produced, endorsed, sponsored by or affiliated with <i>FIRST</i>&reg;. &ldquo;<i>FIRST</i>&rdquo;, &ldquo;<i>FIRST</i> Tech Challenge&rdquo;, &ldquo;FTC&rdquo; and related marks belong to <i>FIRST</i>. Team names and logos belong to their teams.</p>`],
    ['Data accuracy', `<p>Competition records come from the ${API}. Statistics derived from them are calculated independently and are <b>not official results</b>. Data is cached and refreshed as events run, so it can lag, be incomplete or be wrong. Check official <i>FIRST</i> sources before relying on a number here for a competition decision.</p>`],
    ['No warranty', `<p>The site is provided &ldquo;as is&rdquo;, without warranty of any kind, including accuracy, availability or fitness for a purpose. To the extent the law allows, its authors are not liable for any loss arising from use of, or reliance on, the site or its data.</p>`],
    ['What we collect', `<ul><li><b>No accounts, no analytics, no advertising.</b> There is no Google Analytics, no tracking pixel and no third-party advertising script.</li><li><b>Server logs.</b> The hosting platform records standard request data (IP address, browser, time) for security and abuse prevention. It is not used to build profiles and is not sold or shared.</li><li><b>Preferences.</b> A few small cookies remember settings you choose &mdash; see the <a href="/en/cookies">Cookies</a> page.</li><li><b>Favourite teams.</b> The team numbers you star are kept on our server next to a random code from your browser, with no name or email.</li><li><b>What you send us.</b> If you email us, we keep the message only to answer it.</li></ul>`],
    ['Third parties', `<p>Pages load fonts from Google Fonts and animation libraries from jsDelivr. An event stream you open plays from YouTube or Twitch, which may set their own cookies. These services see a normal request from your browser, including its IP address. Links to <i>FIRST</i> sites and team social accounts lead to sites with their own privacy practices.</p>`],
    ['Your requests', `<p>To correct or remove something about your team, or to ask what we hold about a message you sent, write to ${MAIL}. Corrections to competition data itself belong with <i>FIRST</i>, since this site reports what their API returns.</p>`],
    ['This page', `<p>Last revised ${UPDATED}. It describes how the site works today and is written by the people who build it, not by a lawyer.</p>`],
  ] },
  terms: { title: 'Terms of Use', eyebrow: 'Terms', sections: [
    ['Using the site', `<p>You may browse, share links to and quote figures from FTC Analytics for personal, team and educational use. By using the site you agree to these terms.</p>`],
    ['No commercial use of the data', `<p>Competition data on this site comes from the ${API}, which may not be used for commercial purposes. Do not resell, republish in bulk or build a commercial product from data taken from this site.</p>`],
    ['Fair use of the service', `<ul><li>No automated bulk downloading or scraping that puts load on the site; for data at scale, use the ${API} directly.</li><li>No attempts to break, overload, probe for weaknesses in, or get around the security of the site.</li><li>No uploads or messages that are unlawful, abusive or infringe someone else&rsquo;s rights.</li></ul>`],
    ['Names, logos and photos', `<p><i>FIRST</i> marks belong to <i>FIRST</i>; team names, logos and robot photographs belong to their teams. A team that wants its logo or photo changed or removed can write to ${MAIL} and we will do it.</p>`],
    ['Changes and availability', `<p>The site can change, pause or stop at any time. These terms can change too; the date below shows the last revision.</p>`],
    ['Contact', `<p>${MAIL}. Last revised ${UPDATED}.</p>`],
  ] },
  cookies: { title: 'Cookies', eyebrow: 'Cookies', sections: [
    ['In short', `<p>No tracking cookies, no advertising cookies, no analytics. The site works without cookies; the few it sets remember choices you make.</p>`],
    ['Cookies we may set', `<ul><li><code>ftc_season</code> &mdash; the season you picked, until you close the browser.</li><li><code>ftc_theme</code> &mdash; light or dark theme, if you choose one.</li><li><code>ftc_lang</code> &mdash; the language, if you choose one.</li><li><code>ftc_watchlist</code> &mdash; the team numbers you follow, a plain list of numbers.</li><li><code>ftc_events</code> &mdash; the events you follow, a plain list of event codes.</li><li><code>ftc_session</code> &mdash; a random code that keeps your favourite teams on our server, for 180 days.</li><li><code>ftc_admin</code> &mdash; only for people who sign in to run the site.</li></ul><p>They are first-party and are never shared.</p>`],
    ['In your browser only', `<p>Some pages keep small things such as recent searches in your browser&rsquo;s local storage. They never leave your device.</p>`],
    ['Turning them off', `<p>You can block or delete cookies in your browser settings. The site still works; it just will not remember your choices.</p>`],
  ] },
};

export function renderDoc(kind: string): string | null {
  const D = DOCS[kind];
  if (!D) return null;
  load();
  const season = SEASONS[0]?.season ?? 2026;
  const fill: Record<string, string> = { TITLE: esc(`${D.title} — FTC Analytics`), DESC: esc(`${D.title}: FTC Analytics, an independent FIRST Tech Challenge statistics site.`),
    PICK: pick(season), SEASON: String(season) };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">'));
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const body = `<section class="wrap doc">
      <p class="eyebrow"><i></i>${D.eyebrow}</p>
      <h1><span class="ln"><span>${esc(D.title)}</span></span></h1>
      ${kind === 'about' ? '' : `<p class="upd">Last revised ${UPDATED}</p>`}
      <div class="doc-body">${D.sections.map(([h, html], i) => `<section class="doc-s" style="--i:${i}"><h2>${h}</h2>${html}</section>`).join('')}</div>
    </section>`;
  return `${head}<main id="main">${body}${footer}</main>\n${shared}\n</body>\n</html>`;
}
