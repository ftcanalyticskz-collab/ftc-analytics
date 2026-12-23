import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSeasonEvents } from './eventList';
import { getEventPage } from './event';
import { getEventStrength } from './eventStrength';
import { eventAdvances, eventDifficulty, eventShortCode, eventTypeGroup, eventTypeLabel } from './eventTypes';
import { countryCode } from './flags';
import { getConceptCountries, getConceptData, getConceptTeam, logoExt, type ConceptData } from './conceptData';
import { SEASONS, seasonInfo } from './seasons';
import { weekOf } from './seasonWeeks';
import type { MatchRecord } from './types';

/**
 * Главная страница сайта: шаблон концепта (`src/concept/template.html`),
 * заполненный данными сезона. Своя разметка и свои скрипты целиком, без
 * оболочки старого сайта -- поэтому это route handler, а не page.tsx.
 */

const DIR = join(process.cwd(), 'src', 'concept');
let template: string | null = null;
let hou: string | null = null;
let world: Record<string, string> | null = null;

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const n0 = (v: number) => v.toLocaleString('en-US');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso: string | null) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${+d} ${MONTHS[+m - 1]} ${y}`;
};
const logo = (n: number, ext: string | null) => (ext ? `/team-logos/${n}.${ext}` : `/api/avatar/${n}`);

// В разработке шаблон перечитывается, чтобы правка была видна сразу.
function load() {
  if (!template || process.env.NODE_ENV !== 'production') {
    template = readFileSync(join(DIR, 'template.html'), 'utf8');
    hou = readFileSync(join(DIR, 'hou.json'), 'utf8');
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
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' blob: https://cdn.jsdelivr.net",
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

  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — ${info.game} ${info.years} world rankings`),
    DESC: esc(`Every FIRST Tech Challenge team of the ${info.years} ${info.game} season, ranked on penalty-free OPR, with top matches and season records.`),
    PICK: pick(season),
    EYEBROW: `${esc(info.game)} &middot; ${esc(info.years)} season`,
    ASOF: D.empty
      ? 'This season has not been loaded into the site yet.'
      : partial
        ? `Only ${D.progress!.scanned} of this season&rsquo;s ${D.progress!.total} events are loaded so far, so this ranking is partial.`
        : `Read from FIRST&rsquo;s own event records, through the last event played on ${esc(longDate(D.asOf))}.`,
    COUNTERS: counters(D),
    LEAD: leadCard(D),
    CAPTION: esc(`The ${D.top.length} highest penalty-free OPR figures of the ${info.years} ${info.game} season, with each team's phase split, record, best match and the event the figure comes from. Every measure column can be sorted.`),
    BOARDN: D.empty ? 'No teams loaded yet' : `${n0(D.teams)} teams${partial ? ' loaded so far' : ''}`,
    PULSEARIA: esc(`Events finishing each day: ${D.pulse.map(([d, c]) => `${d}: ${c}`).join(', ')}.`),
    LATESTN: `${D.latest.length} of ${n0(D.events)}`,
    SEASON: String(season),
    NAVRATING: 'aria-current="page"',
    FOOT: `<p>Every figure is read from FIRST&rsquo;s official event records, through the site&rsquo;s own database${D.asOf ? `, last event ${esc(longDate(D.asOf))}` : ''}. Team emblems are as FIRST publishes them; robot photographs are the teams&rsquo; own.</p>`,
    DATA: JSON.stringify({ ...D, hou: JSON.parse(hou!), winRate: D.leader?.winRate ?? [], awards: D.leader?.awards ?? [],
      seasons: SEASONS.map((x) => ({ y: x.season, t: x.years, g: x.game, l: x.logo })) })
      .replace(/</g, '\\u003c'),
  };

  let html = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  // Модель поля -- поле сезона 2026-27; под другим сезоном она была бы неправдой.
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
    : `<img src="${logo(t.n, t.lg)}" alt="${esc(t.m)} team logo" width="240" height="240" style="object-fit:contain;padding:18%;background:rgba(255,255,255,.04)">`;
  const igIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"></rect><circle cx="12" cy="12" r="4.2"></circle><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"></circle></svg>';
  const ig = D.leader?.instagram
    ? `<a class="ig" href="${esc(D.leader.instagram)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t.m)} on Instagram">${igIcon}</a>`
    : '';
  const stat = (k: string, v: string) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const stats = [stat('Record', `<b style="color:var(--good)">${record}</b>`),
    t.mx != null ? stat('Best match', String(t.mx)) : '', t.avg != null ? stat('Average', String(t.avg)) : ''].join('');
  // Карточка вокруг фото робота: фото сверху во всю ширину, под ним цифры.
  return `<article class="lead-card">
          <div class="lead-shot">${shot}<span class="lead-rank">#1 in world</span>${ig}</div>
          <div class="lead-body">
            <div class="lead-top">
              <span class="lead-crest"><img src="${logo(t.n, t.lg)}" alt="${esc(t.m)} team logo" width="46" height="46"></span>
              <div><a class="lead-name" href="/en/${D.season}/teams/${t.n}">${esc(t.m)}</a>
              <div class="lead-no">${t.n}${where ? ` &middot; ${esc(where)}` : ''}</div></div>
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
            <p class="lead-foot">${esc(t.ev)}${t.ed ? ` &middot; ${esc(longDate(t.ed))}` : ''}</p>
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
const awardIcon = (k: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${AWARD_ICON.find(([re]) => re.test(k))?.[1] ?? AWARD_ICON[2][1]}"/></svg>`;
const awardTone = (k: string) => (k.startsWith('Inspire') ? 'g' : k.startsWith('Winning') ? 'h' : k.startsWith('Finalist') ? 'm' : 'l');
const awardOf = (b: { name: string; series: number }) => {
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
  const [list, power] = await Promise.all([loadSeasonEvents(season).catch(() => null), getEventStrength(season).catch(() => new Map())]);
  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — ${info.game} ${info.years} events`),
    DESC: esc(`Every FIRST Tech Challenge event of the ${info.years} season: live, upcoming and finished, by country, region and type.`),
    PICK: pick(season, 'events'), SEASON: String(season),
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">')).replace(/(<a class="tab" href="[^"]*#events")/, '$1 aria-current="page"');
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const rows = (list ?? []).map((e) => { const m = typeMark(e.type), lv = power.get(e.code);
    return { k: e.code, n: e.name, t: m.label, x: m.code, o: m.tone, g: m.group, ch: /championship/i.test(e.type ?? ''), wk: weekOf(season, e.start), lv: lv?.level ?? null, pr: lv?.provisional ? 1 : 0,
      a: e.start, b: e.end, ci: e.city, s: e.state, co: e.country, c: countryCode(e.country)?.toLowerCase() ?? null, v: e.activity }; });
  const games = rows.filter((r) => r.g !== 'social'), where = new Set(games.map((r) => r.co).filter(Boolean)).size;
  const tab = (k: string, label: string) => `<button type="button" role="tab" data-v="${k}" aria-selected="false" aria-controls="ev-list" tabindex="-1"><b>0</b><span>${label}</span></button>`;
  const sel = (id: string, label: string) => `<label class="fsel"><span>${label}</span><select id="${id}" aria-label="${label}"></select></label>`;
  const body = rows.length ? `
    <section class="wrap evp">
      <div class="ev-top">
        <div><h1>Events</h1><p class="lede">${n0(games.length)} competitions in ${where} countries on the <span>${esc(info.years)}</span> calendar.</p></div>
        <div class="ev-cal"><p class="ev-key"><b>Events a week</b><span>Finished</span><span class="now">This week</span><span class="next">Upcoming</span></p>
          <div class="ev-weeks" id="ev-weeks" role="group" aria-label="Events by week. Pick a week to show only its events."></div><div class="ev-months" id="ev-months" aria-hidden="true"></div></div>
      </div>
      <div class="ev-bar" id="ev-bar">
        <div class="ev-tabs" id="ev-tabs" role="tablist" aria-label="Which events">${tab('live', 'Live now')}${tab('upcoming', 'Upcoming')}${tab('completed', 'Finished')}${tab('ch', 'Championships')}${tab('all', 'All events')}</div>
        <button class="ev-fv" id="ev-fv" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z"/></svg>Favourites <b>0</b></button>
        <button class="fclear" id="ev-clear" type="button" hidden>Clear filters</button><span class="ev-note" id="ev-n" aria-live="polite"></span>
      </div>
      <div class="fbar" role="group" aria-label="Filters">
        ${sel('ev-season', 'Season')}${sel('ev-co', 'Country')}${sel('ev-st', 'State or region')}
        <div class="fsel"><span>Event type</span><button class="dd" id="ev-ty" type="button" aria-haspopup="dialog"></button></div>
        <label class="fsel" for="ev-q"><span>Event</span><span class="fsearch"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path></svg>
          <input id="ev-q" type="search" placeholder="Name, code or city" autocomplete="off"></span></label>
      </div>
      <div id="ev-list" role="tabpanel">
        <h2 class="sr" id="ev-h"></h2>
        <div class="ev-head" aria-hidden="true"><span></span><span>Date</span><span>Event</span><span>Type</span><span title="How strong the teams there are, 1 to 10, from their npOPR">Level</span><span>Location</span><span>Teams</span><span>Status</span></div>
        <div class="ev-rows" id="ev-rows"></div>
        <p class="ev-legend">Level is how strong the field was, 1 to 10, from the npOPR of the teams that played. It appears after the first results.</p>
        <nav class="pager" id="ev-pager" aria-label="Event pages">
          <button type="button" data-go="first" aria-label="First page">&laquo;</button><button type="button" data-go="prev" aria-label="Previous page">&larr;</button>
          <span class="pager-at">Page <b id="ev-pg">1</b> / <span id="ev-pgs">1</span></span>
          <button type="button" data-go="next" aria-label="Next page">&rarr;</button><button type="button" data-go="last" aria-label="Last page">&raquo;</button>
        </nav>
      </div>
      <script type="application/json" id="ev-data">${JSON.stringify({ season, rows, seasons: SEASONS.map((x) => ({ y: x.season, t: `${x.years} ${x.game}`, l: x.logo })) }).replace(/</g, '\\u003c')}</script>
    </section>` : `<section class="wrap evp"><h1>Events</h1><p class="lede">${list ? 'FIRST has not published events for this season.' : 'The FIRST event list is not answering. Reload the page in a minute.'}</p></section>`;
  return `${head}<main id="main">${body}${footer}</main>
${shared}
${rows.length ? '<script type="module" src="/ui3/events.js"></script>' : ''}
</body>
</html>`;
}

/** Страница турнира (концепт): таблица, матчи по стадиям, альянсы и награды из тех же данных FIRST, что и рабочая страница. */
export async function renderEvent(season: number, code: string): Promise<string | null> {
  load();
  const [P, power] = await Promise.all([getEventPage(season, code).catch(() => null), getEventStrength(season).catch(() => new Map())]);
  if (!P) return null;
  const e = P.event, info = seasonInfo(season), m = typeMark(e.type), lv = power.get(e.code), up = e.activity === 'upcoming';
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
  const row = (x: MatchRecord) => {
    const q = x.level === 'qualification', no = q ? `Q${x.matchNumber}` : `P${x.series || x.matchNumber}`, side = (c: 'red' | 'blue') => x.participants.filter((y) => y.alliance === c).sort((a, b) => a.station - b.station).map((y) => link(y.teamNumber, 26)).join('');
    const r = x.red.total, b = x.blue.total, done = x.played && r != null && b != null;
    const mark = (us: number | null, them: number | null) => (!done || us === them ? '' : us! > them! ? ' won' : ' lost');
    const mid = done
      ? `<button class="cm-sc mx-open" type="button" aria-label="Score breakdown of ${no}"><b class="red${r! > b! ? ' w' : ''}">${r}</b><b class="blue${b! > r! ? ' w' : ''}">${b}</b></button>`
      : `<span class="cr-at">${x.scheduledAt ? esc(x.scheduledAt.slice(11, 16)) : 'To play'}</span>`;
    return `<div class="cr-m all" data-ec="${esc(e.code)}" data-key="${q ? 'qualification' : 'playoff'}:${x.series ?? 0}:${x.matchNumber}" data-title="${q ? 'Qualification' : 'Playoff match'} ${no.slice(1)}, ${esc(e.name)}">
      <span class="cr-l"><span class="cr-no">${no}</span>${mid}</span><span class="cm-al al red${mark(r, b)}">${side('red')}</span><span class="cm-al al blue${mark(b, r)}">${side('blue')}</span></div>`; };
  const played = P.teams.some((x) => x.matchesPlayed > 0);
  const place = (n: number | null) => (n == null ? '&ndash;' : String(n));
  const table = !P.teams.length ? '' : played ? `<div class="et-w"><table class="tt et"><thead><tr><th class="et-p">Rank</th><th>Team</th><th class="r">Ranking score</th><th class="r">Record</th><th class="r">npOPR</th><th class="r">Auto</th><th class="r">TeleOp</th><th class="r">Endgame</th><th class="r">Best</th><th></th></tr></thead><tbody>${P.teams.map((x) => `<tr>
      <td class="et-p">${place(x.rank)}</td><td>${link(x.teamNumber)}</td><td class="r">${x.rankingPoints.toFixed(2)}</td><td class="r">${x.wins}&ndash;${x.losses}${x.ties ? `&ndash;${x.ties}` : ''}</td>
      <td class="r"><b>${f1(x.opr)}</b></td><td class="r">${f1(x.autoOpr)}</td><td class="r">${f1(x.teleOpr)}</td><td class="r">${f1(x.endgameOpr)}</td><td class="r">${place(x.maxScore)}</td><td class="et-f">${star('team', x.teamNumber, nm(x.teamNumber))}</td></tr>`).join('')}</tbody></table></div>`
    : `<ul class="et-l">${P.teams.map((x) => `<li class="tt">${link(x.teamNumber)}${star('team', x.teamNumber, nm(x.teamNumber))}</li>`).join('')}</ul>`;
  const al = P.alliances.length ? `<div class="et-w"><table class="tt"><thead><tr><th class="et-p">Seed</th><th>Captain</th><th>Picks</th></tr></thead><tbody>${P.alliances.map((a) => `<tr><td class="et-p">${a.number}</td><td>${a.captain ? link(a.captain) : '&ndash;'}</td><td><span class="et-k">${[...a.picks, a.backup].filter((x): x is number => !!x).map((x) => link(x)).join('') || '&ndash;'}</span></td></tr>`).join('')}</tbody></table></div>` : '';
  const kinds = [...new Set(P.awards.map((a) => awardOf(a).kind))].sort((a, b) => 'ghml'.indexOf(awardTone(a)) - 'ghml'.indexOf(awardTone(b)));
  const aw = P.awards.length ? `<div class="et-a">${kinds.map((k) => `<section><h3 class="aw-p ${awardTone(k)}">${awardIcon(k)}<b>${esc(k)}</b></h3><div class="tt">${P.awards.filter((a) => awardOf(a).kind === k).sort((a, b) => a.series - b.series).map((a) => `<div class="et-o">${link(a.teamNumber)}<small>${esc(a.person ?? awardOf(a).note)}</small></div>`).join('')}</div></section>`).join('')}</div>` : '';
  const tabs = ([['rank', played ? 'Rankings' : 'Teams', P.teams.length, table], ['qual', 'Qualification', qual.length, qual.map(row).join('')], ['po', 'Playoffs', po.length, po.map(row).join('')], ['al', 'Alliances', P.alliances.length, al], ['aw', 'Awards', P.awards.length, aw]] as [string, string, number, string][]).filter((x) => x[2] > 0);
  const c = countryCode(e.country)?.toLowerCase(), best = P.statistics.highestScore;
  const fact = (k: string, v: string, sm = '') => `<div><dt>${k}</dt><dd>${v}${sm ? `<small>${sm}</small>` : ''}</dd></div>`;
  const days = d0 && d1 ? Math.round((Date.parse(d1) - Date.parse(d0)) / 864e5) + 1 : 0;
  const body = `<section class="wrap evp ed">
      <a class="tp-back" href="/en/${season}/events">&larr; All events</a>
      <div class="ed-h"><h1>${esc(e.name)}</h1>${star('event', e.code, e.name)}</div>
      <p class="ed-w">${c ? `<img src="/flags/${c}-80.png" alt="" width="24" height="16">` : ''}<span>${esc([e.venue, e.city, e.state].filter(Boolean).join(', ') || (e.country ?? ''))}</span></p>
      <dl class="ed-f">
        ${fact('Date', d0 ? longDate(d0) : 'To come', [wk != null ? `Week ${wk}` : '', days > 1 ? `${days} days` : ''].filter(Boolean).join(', '))}
        ${fact('Type', typeBadge(m), esc(m.label))}
        ${fact('Teams', P.teams.length ? String(P.teams.length) : '&ndash;')}
        ${lv ? fact('Level', `<i class="lvl l${lv.level}">${lv.level}</i>`, 'of 10') : ''}
        ${best ? fact('Best score', String(best.points)) : ''}
        ${fact('Status', e.activity === 'live' ? '<span class="live">Live now</span>' : up ? 'Upcoming' : 'Finished')}
      </dl>
      ${tabs.length ? `<div class="ev-bar"><div class="ev-tabs" role="tablist" aria-label="Event sections">${tabs.map(([k, l, n], i) => `<button type="button" role="tab" id="et-${k}" data-p="ed-${k}" aria-controls="ed-${k}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}"><b>${n}</b><span>${l}</span></button>`).join('')}</div></div>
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
  const C = await getConceptCountries(season);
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
      <details class="cy" id="cy-${i}" style="--i:${Math.min(i, 24)}" data-i="${i}" data-q="${esc(c.name.toLowerCase())}">
        <summary>
          <span class="cy-r">${i + 1}</span>
          <span class="cy-f">${flagImg(c.c)}</span>
          <span class="cy-n">${esc(c.name)}</span>
          <span class="cy-bar"><i style="--w:${Math.max(3, (Math.log(c.n + 1) / Math.log(top + 1)) * 100).toFixed(1)}%"></i></span>
          <span class="cy-v"><b>${n0(c.n)}</b></span>
          <span class="cy-t" title="${c.top100} of ${esc(c.name)}&rsquo;s teams are in the world top 100">${c.top100
      ? `<b>${c.top100}</b><span class="cy-tb"><i style="--w:${c.top100}%"></i></span>` : '<span class="z">&ndash;</span>'}</span>
          <span class="cy-b">${b ? `<img src="${logo(b.n, b.g)}" alt="" width="22" height="22" loading="lazy"><span>${esc(b.m)}</span><em>#${n0(b.r)}</em>` : ''}</span>
          <svg class="cy-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
        </summary>
        <ol class="cy-list">${c.best.map((x, k) => `
          <li><span class="k">${k + 1}</span><img src="${logo(x.n, x.g)}" alt="" width="24" height="24" loading="lazy">
            <a href="/en/${season}/teams/${x.n}">${esc(x.m)}</a><span class="no">${x.n}</span>
            <span class="wr">#${n0(x.r)} world</span><b>${x.v.toFixed(1)}</b></li>`).join('')}
        </ol>
      </details>`;
  }).join('');
  const body = C.length ? `
    <section class="cyo">
      <div class="wrap">
        <p class="eyebrow"><i></i>${esc(info.game)} &middot; ${esc(info.years)} season</p>
        <h1><span class="ln"><span>Where the teams</span></span><span class="ln"><span><span class="acc">come from.</span></span></span></h1>
        <div class="cyo-row"><dl class="counters">
          <div class="counter"><dt>Countries</dt><dd class="nums" data-count="${C.length}">${C.length}</dd></div>
          <div class="counter"><dt>Teams ranked</dt><dd class="nums" data-count="${teams}">${n0(teams)}</dd></div>
          <div class="counter"><dt>Most teams</dt><dd style="font-size:22px;white-space:nowrap">${esc(C[0].name)}</dd><small>${n0(C[0].n)} teams</small></div>
        </dl></div>
        <div class="wmap-box">${map}<div class="wtip" id="wtip" hidden></div></div>
      </div>
    </section>
    <section class="wrap cys">
      <div class="cy-tools"><label class="cy-find">${'&#8981;'}<input id="cy-q" type="search" placeholder="Filter countries" autocomplete="off" aria-label="Filter countries"></label>
        <p class="cy-h"><b>World top 100</b> &mdash; how many of a country&rsquo;s teams rank among the best 100 in the world.</p></div>
      <div class="cy-head" aria-hidden="true"><span>#</span><span></span><span>Country</span><span>Teams, log scale</span><span class="r">Teams</span><span class="r" title="How many of the country's teams are in the world top 100">World top 100</span><span>Best team</span><span></span></div>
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
      tip.innerHTML = row.querySelector('.cy-f').innerHTML + '<b>' + row.querySelector('.cy-n').textContent + '</b><span>' + row.querySelector('.cy-v b').textContent + ' teams</span>'; });
    p.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; if (!raf) raf = requestAnimationFrame(moveTip); });
    p.addEventListener('pointerleave', () => { hl(i, false); tip.hidden = true; });
    p.addEventListener('click', () => { row.open = true; row.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  });
  all.forEach((d) => { d.addEventListener('pointerenter', () => hl(d.dataset.i, true)); d.addEventListener('pointerleave', () => hl(d.dataset.i, false)); });
  // Счётчики считают вверх один раз.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll('[data-count]').forEach((el) => {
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
  const where = [P.city, P.state, P.country].filter(Boolean).map((x) => esc(x)).join(', ');
  const chip = (place: number | null, of: number, label: string) => place
    ? `<div class="tp-rk"><b>#${n0(place)}</b><span>${label}</span><small>of ${n0(of)}</small></div>` : '';
  // Телефон: вместо карточки с фото робота -- число и места одним блоком.
  const nowRow = (label: string, place: number | null, of: number) => (place ? `<div><dt>${label}</dt><dd><b>#${n0(place)}</b> of ${n0(of)}</dd></div>` : '');
  const phoneCard = concept && r ? `<div class="tp-now"><p><b>${r.np.toFixed(1)}</b><span>npOPR</span></p><dl>${nowRow('World', P.rank.world, P.rank.worldOf)}${nowRow(esc(P.country ?? 'Country'), P.rank.country, P.rank.countryOf)}${nowRow(esc(P.state ?? 'State'), P.rank.state, P.rank.stateOf)}</dl></div>` : '';
  const games = r ? r.w + r.l + r.t : 0;
  const pct = (v: number) => (r && r.np > 0 ? ((v / r.np) * 100).toFixed(1) : '0');
  const shot = P.photo
    ? `<img src="${P.photo}" alt="Team ${P.n}'s robot" width="1440" height="1440">`
    : `<img src="${logo(P.n, P.g)}" alt="${esc(P.m)} team logo" width="240" height="240" style="object-fit:contain;padding:14%;background:rgba(255,255,255,.03)">`;
  const ig = P.instagram ? `<a class="ig" href="${esc(P.instagram)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(P.m)} on Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"></rect><circle cx="12" cy="12" r="4.2"></circle><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"></circle></svg></a>` : '';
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
          <div class="lead-shot">${shot}${r.r <= 10 ? `<span class="lead-rank">#${r.r} in world</span>` : ''}${ig}</div>
          <div class="lead-body" style="margin-top:-22px">
            <div class="lead-figure"><span class="v" data-count="${r.np}" data-dec="1">${r.np.toFixed(1)}</span><span class="k">npOPR &middot; best event</span></div>
            <div class="stack" role="img" aria-label="Penalty-free OPR by phase: autonomous ${r.au}, driver-controlled ${r.te}, endgame ${r.en}">
              <i class="grow" style="background:var(--s-auto)" data-w="${pct(r.au)}"></i><i class="grow" style="background:var(--s-tele)" data-w="${pct(r.te)}"></i><i class="grow" style="background:var(--s-end)" data-w="${pct(r.en)}"></i>
            </div>
            <div class="legend">
              <span><i class="sw" style="background:var(--s-auto)"></i>Auto <b>${r.au}</b></span>
              <span><i class="sw" style="background:var(--s-tele)"></i>TeleOp <b>${r.te}</b></span>
              <span><i class="sw" style="background:var(--s-end)"></i>Endgame <b>${r.en}</b></span>
            </div>
            <p class="lead-foot">${esc(r.ev)}${r.ed ? ` &middot; ${esc(longDate(r.ed))}` : ''}</p>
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
    const won = (a: number | null, b: number | null) => (a != null && b != null && a > b ? ' w' : '');
    return `<div class="cr-m" data-ec="${esc(m.ec)}" data-key="${esc(m.key)}" data-title="${q ? 'Qualification' : 'Playoff match'} ${m.no.slice(1)}, ${esc(event)}">
          <span class="cr-l"><span class="cr-no">${m.no}</span><span class="cr-res ${m.res ?? ''}"><span class="sr">${m.res === 'W' ? 'Won' : m.res === 'L' ? 'Lost' : m.res === 'T' ? 'Tie' : ''}</span></span>
          <button class="cm-sc mx-open" type="button" aria-label="Score breakdown of ${m.no}"><b class="red${won(rs, bs)}">${rs ?? '&ndash;'}</b><b class="blue${won(bs, rs)}">${bs ?? '&ndash;'}</b></button></span>
          <span class="cm-al al red">${red.map(cTeam).join('')}</span>
          <span class="cm-al al blue">${blue.map(cTeam).join('')}</span>
          <span class="cr-rp">${q && m.rp != null ? `${m.rp} RP` : ''}</span>
        </div>`;
  };
  type Ev = (typeof P.events)[number];
  /* Wrapped: одна плотная картинка за турнир или сезон, её рисует public/ui3/wrapped.js. */
  const src = (t: { n: number; m: string; g: string | null }) => ({ n: t.n, m: t.m, src: logo(t.n, t.g) });
  const rec = (x: { res: string | null }[]) => { const c = (r: string) => x.filter((m) => m.res === r).length; return `${c('W')}\u2013${c('L')}${c('T') ? `\u2013${c('T')}` : ''}`; };
  const bestMate = (ms: Ev['matches']) => {
    const mates = new Map<number, { t: Ev['matches'][number]['with'][number]; k: number; w: number; s: number }>();
    for (const m of ms) for (const x of m.with) { const v = mates.get(x.n) ?? { t: x, k: 0, w: 0, s: 0 }; v.k++; if (m.res === 'W') v.w++; v.s += m.tot!; mates.set(x.n, v); }
    return [...mates.values()].sort((a, b) => b.w - a.w || b.s / b.k - a.s / a.k)[0];
  };
  // Лучший матч без фолов считается вместе с плей-офф, как и рекорд.
  const bestP = (evs: Ev[]) => { const v = evs.flatMap((e) => [e.mx, ...e.matches.map((m) => m.p)]).filter((x): x is number => x != null); return v.length ? Math.max(...v) : null; };
  const prizes = (name?: string) => [...new Set(P.banners.filter((b) => b.season === season && (!name || b.event === name)).map((b) => awardOf(b).kind.replace(/ Award$/, '')))];
  const bestOf = (ms: Ev['matches'], label: string, note: string) => {
    if (!ms.length) return null;
    const b = ms.reduce((x, y) => (y.p > x.p ? y : x)), mine = { s: b.tot, t: [me, ...b.with].map(src) }, other = { s: b.opp, t: b.vs.map(src) }, red = b.side === 'red';
    return { label: `${label}, ${b.no}`, note, red: red ? mine : other, blue: red ? other : mine, win: b.tot === b.opp ? '' : (b.tot! > b.opp!) === red ? 'red' : 'blue' };
  };
  const avgOf = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const wrCard = (d: object) => {
    const cols = [['World', P.rank.worldOf], [(P.country ?? '').length > 11 && P.c ? P.c.toUpperCase() : P.country ?? 'Country', P.rank.countryOf], ...(P.rank.state ? [[P.state, P.rank.stateOf]] : [])];
    const table = ([['np', 'npOPR'], ['au', 'Auto OPR'], ['te', 'TeleOp + End OPR']] as const).flatMap(([k, l]) => { const m = P.metrics.find((v) => v.k === k); return m ? [[m.v.toFixed(1), l, cols.map((_, i) => (P.places[k][i] ? n0(P.places[k][i]!) : null))]] : []; });
    return `data-w="${esc(JSON.stringify({ ...src(me), flag: P.c ? `/flags/${P.c.toLowerCase()}-80.png` : null, st: P.state ?? P.country ?? '', em: `/seasons/${season}.png`, cols: cols.map(([k, of]) => [k, n0(of as number)]), table, mates: [], bars: [], aw: '', ...d }))}"`;
  };
  const buttons = '<div class="wr-b"><button type="button">Download PNG</button><button type="button">Share</button></div><p aria-live="polite"></p>';
  const tilesOf = (ms: Ev['matches']) => ms.map((m) => [m.no, m.res]);
  const winPct = (ms: Ev['matches']) => `${Math.round(ms.filter((m) => m.res === 'W').length / ms.length * 100)}% won`;
  const wrapped = (e: Ev) => {
    const ms = e.matches.filter((m) => m.tot != null && m.opp != null); if (!ms.length) return '';
    const top = ms.reduce((a, b) => (b.p > a.p ? b : a)), near = ms.reduce((a, b) => (Math.abs(b.tot! - b.opp!) < Math.abs(a.tot! - a.opp!) ? b : a));
    const avg = Math.round(ms.reduce((a, m) => a + m.tot!, 0) / ms.length), mate = bestMate(ms);
    const li = (k: string, v: string, sm: string) => `<div><dt>${k}</dt><dd>${v}</dd><dd class="rc-s">${sm}</dd></div>`;
    const open = (m: typeof top) => `<button class="mx-open wr-x" type="button" data-ec="${esc(m.ec)}" data-key="${esc(m.key)}" data-title="${m.no.startsWith('Q') ? 'Qualification' : 'Playoff match'} ${m.no.slice(1)}, ${esc(e.name)}"><b>${m.tot}</b> to ${m.opp}</button>`;
    const q = ms.filter((m) => m.no.startsWith('Q')), po = ms.filter((m) => !m.no.startsWith('Q')), rps = q.map((m) => m.rp).filter((v): v is number => v != null);
    const role = P.banners.filter((b) => b.season === season && b.event === e.name).map(awardOf).find((a) => / Alliance/.test(a.kind));
    const parts = [
      q.length ? { title: 'Qualification', rec: rec(q), role: winPct(q), seq: tilesOf(q), best: bestOf(q, 'Best qualification match', `${Math.max(...q.map((m) => m.p))} points without fouls`),
        figures: [['Rank', e.rank ?? '\u2013', e.of ? `of ${e.of}` : ''], ['npOPR rank', e.oprRank ?? '\u2013', e.oprOf ? `of ${e.oprOf}` : ''], ['npOPR here', e.np?.toFixed(1) ?? '\u2013', ''], rps.length ? ['Average RP', avgOf(rps).toFixed(1), ''] : null, ['Average score', Math.round(avgOf(q.map((m) => m.tot!))), '']].filter(Boolean) } : null,
      po.length ? { title: 'Playoffs', rec: rec(po), role: role ? [role.kind, role.note].filter(Boolean).join(', ') : winPct(po), seq: tilesOf(po), figures: [], best: bestOf(po, 'Best playoff match', `average score ${Math.round(avgOf(po.map((m) => m.tot!)))}`) } : null,
    ].filter(Boolean);
    const data = wrCard({ title: e.name, when: e.start ? longDate(e.start) : '', where: e.where ?? '', parts, aw: prizes(e.name).join(', ') });
    return `<div class="wr" ${data}><canvas width="1080" height="1350" role="img" aria-label="${esc(`${P.m} at ${e.name}: record ${rec(ms)}, npOPR ${e.np ?? 'not known'}`)}"></canvas><div class="wr-s">${buttons}
        <dl class="rc-l">
          ${li('Best match', open(top), top.no)}${li('Closest match', open(near), near.no)}${li('Average score', `<b>${avg}</b> points`, `${ms.length} matches`)}
          ${mate ? li('Best partner', cTeam(mate.t), `${mate.w} of ${mate.k} won, ${Math.round(mate.s / mate.k)} points a match`) : ''}</dl></div></div>`;
  };
  /* То же за сезон: кнопка у списка турниров. */
  const seasonWrapped = () => {
    const evs = P.events.filter((e) => e.matches.some((m) => m.tot != null && m.opp != null)); if (!concept || !r || !evs.length) return '';
    const ms = evs.flatMap((e) => e.matches).filter((m) => m.tot != null && m.opp != null);
    const mates = new Map<number, { t: Ev['matches'][number]['with'][number]; k: number; s: number }>();
    for (const m of ms) for (const x of m.with) { const v = mates.get(x.n) ?? { t: x, k: 0, s: 0 }; v.k++; v.s += m.tot!; mates.set(x.n, v); }
    const say = (v: { k: number; s: number }) => `${v.k} ${v.k === 1 ? 'match' : 'matches'}, avg ${Math.round(v.s / v.k)}`, list = [...mates.values()];
    const best = bestMate(ms), often = list.sort((a, b) => b.k - a.k || b.s / b.k - a.s / a.k)[0], bv = best && mates.get(best.t.n)!;
    const top = ms.reduce((a, b) => (b.p > a.p ? b : a)), at = evs.find((e) => e.matches.includes(top))!, won = evs.filter((e) => e.rank === 1).length;
    const data = wrCard({
      title: `Season ${info.years}, ${info.game}`, mates: [bv ? ['Best partner', src(bv.t), say(bv)] : null, often && often.t.n !== bv?.t.n ? ['Most matches together', src(often.t), say(often)] : null].filter(Boolean),
      parts: [{ title: 'Matches', rec: rec(ms), role: winPct(ms), seq: tilesOf(ms), best: bestOf(ms, 'Best match', at.name), figures: [['Events', evs.length, ''], ['Average score', Math.round(avgOf(ms.map((m) => m.tot!))), ''], ['Total points', n0(ms.reduce((a, m) => a + m.tot!, 0)), ''], ['First in quals', won, won === 1 ? 'time' : 'times']] }],
      bars: evs.filter((e) => e.np != null).slice(-6).map((e) => [e.name, e.np, prizes(e.name).join(', ')]), aw: prizes().join(', '),
    });
    return `<dialog class="ctd wr-d" id="wr-d" aria-label="Season Wrapped"><div class="ctd-card"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="wr" ${data}><canvas width="1080" height="1350" role="img" aria-label="${esc(`${P.m}, season ${info.years}: npOPR ${r.np.toFixed(1)}, record ${rec(ms)}`)}"></canvas><div class="wr-s">${buttons}</div></div></div></dialog>`;
  };
  const cEvent = (e: Ev, q: Ev['matches'], po: Ev['matches'], i: number) => {
    const list = (x: Ev['matches']) => x.map((m) => cRow(m, e.name)).join('');
    const t = ([['Qualification', list(q)], ['Playoffs', list(po)], ['Wrapped', wrapped(e)]] as [string, string][]).filter((x) => x[1]);
    return `<div class="et"><div class="ev-tabs" role="tablist" aria-label="${esc(e.name)}">${t.map(([l], k) => `<button type="button" role="tab" id="t${i}-${k}" data-p="p${i}-${k}" aria-controls="p${i}-${k}" aria-selected="${!k}" tabindex="${k ? -1 : 0}"><span>${l}</span></button>`).join('')}</div>
      ${t.map(([, html], k) => `<div class="ed-p" id="p${i}-${k}" role="tabpanel" aria-labelledby="t${i}-${k}"${k ? ' hidden' : ''}>${html}</div>`).join('')}</div>`;
  };
  const events = P.events.slice().reverse().map((e, i) => {
    const q = e.matches.filter((m) => m.no.startsWith('Q')), po = e.matches.filter((m) => m.no.startsWith('P'));
    const pw = po.filter((m) => m.res === 'W').length, pl = po.filter((m) => m.res === 'L').length;
    const tot = (e.au ?? 0) + (e.te ?? 0) + (e.en ?? 0) || 1;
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
      <details class="ev2" style="--i:${i}"${i === 0 ? ' open' : ''}>
        <summary>
          <div class="ev2-h"><span class="ev2-n" title="${esc(e.name)}">${esc(e.name)}</span>
            <span class="ev2-m">${short(e.start)}${e.where ? ` &middot; ${esc(e.where)}` : ''}</span>
            <svg class="tp-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></div>
          <div class="ev2-s">
            <div><span class="ev2-l">Qual ${e.w}&ndash;${e.l}${e.t ? '&ndash;' + e.t : ''}${e.rank ? ` &middot; Rank ${e.rank}${e.of ? '/' + e.of : ''}` : ''}${e.rs != null ? ` &middot; RS ${e.rs}` : ''}</span>${segs(q)}</div>
            <div><span class="ev2-l">Playoff ${po.length ? `${pw}&ndash;${pl}` : '&mdash;'}</span>${segs(po)}</div>
            <div><span class="ev2-l"><b>npOPR ${e.np ?? '&ndash;'}</b>${(concept ? bestP([e]) : e.mx) != null ? ` &middot; best ${concept ? bestP([e]) : e.mx}` : ''}</span>
              <span class="ev2-o">${e.au != null ? `<i style="--w:${(e.au / tot * 100).toFixed(1)}%;--c:var(--s-auto)">${e.au}</i><i style="--w:${((e.te ?? 0) / tot * 100).toFixed(1)}%;--c:var(--s-tele)">${e.te}</i><i style="--w:${((e.en ?? 0) / tot * 100).toFixed(1)}%;--c:var(--s-end)"></i>` : ''}</span></div>
          </div>
        </summary>
        ${concept && e.matches.length ? cEvent(e, q, po, i) : rows ? `<table class="ev2-t"><thead><tr><th>Match</th><th>Score &middot; RP</th><th class="rh">Red alliance</th><th class="bh">Blue alliance</th></tr></thead><tbody>${rows}</tbody></table>`
          : '<p class="tp-none" style="padding:0 16px 14px">Match list for this event is not loaded yet.</p>'}
      </details>`; }).join('');
  const upcoming = P.upcoming.map((u) => `
      <div class="ev2 up"><div class="ev2-h"><span class="ev2-n">${esc(u.name)}</span><span class="ev2-m">${short(u.start)}${u.where ? ` &middot; ${esc(u.where)}` : ''}</span><span class="tag-up">Upcoming</span></div></div>`).join('');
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
  const award = awardOf;
  const kinds = new Map<string, number>();
  for (const b of P.banners) { const { kind } = award(b); kinds.set(kind, (kinds.get(kind) ?? 0) + 1); }
  const order = (k: string) => (k.startsWith('Inspire') ? 0 : k === 'Winning Alliance' ? 1 : k === 'Finalist Alliance' ? 2 : 3);
  const kindList = [...kinds].sort((a, b) => order(a[0]) - order(b[0]) || b[1] - a[1]);
  const awardYears = [...new Set(P.banners.map((b) => b.season))];
  const cAwards = P.banners.length ? `
    <section class="wrap tp-sec" id="aw-sec">
      <div class="sec-head"><h2>Awards</h2><span class="rule"></span><span class="note">Since ${awardYears[awardYears.length - 1]}</span></div>
      <div class="aw-k" role="group" aria-label="Show one kind of award"><button class="all" type="button" aria-pressed="true" data-k=""><b>${P.banners.length}</b><span>All awards</span></button>${kindList.map(([k, n]) =>
        `<button class="${awardTone(k)}" type="button" aria-pressed="false" data-k="${esc(k)}">${awardIcon(k)}<b>${n}</b><span>${esc(k.replace(/ Award$/, ''))}</span></button>`).join('')}</div>
      <div class="aw-l">${awardYears.map((y, i) => { const list = P.banners.filter((b) => b.season === y), evs = [...new Set(list.map((b) => b.event))];
        return `<section class="aw-s"${i > 1 ? ' data-more hidden' : ''}><h3><img src="${seasonInfo(y).logo}" alt="" width="32" height="32" loading="lazy">${esc(seasonInfo(y).years)}<small>${esc(seasonInfo(y).game)}</small></h3><ul>${evs.map((ev) => `<li><span class="aw-e">${esc(ev)}</span><span class="aw-w">${
          list.filter((b) => b.event === ev).map(awardPill).join('')}</span></li>`).join('')}</ul></section>`; }).join('')}</div>
      ${awardYears.length > 2 ? `<button class="cc-btn aw-more" type="button">Show ${awardYears.length - 2} earlier season${awardYears.length > 3 ? 's' : ''}</button>` : ''}
    </section>` : '';
  const mean = (n: number, sum: number) => (n ? Math.round(sum / n) : null);
  const mateTable = (title: string, note: string, side: 'with' | 'vs') => {
    const m = new Map<number, { t: (typeof P.partners)[number]; k: number; w: number; us: number; them: number; s: number }>();
    for (const e of P.events) for (const g of e.matches) if (g.tot != null) for (const t of g[side]) {
      const x = m.get(t.n) ?? { t: t as (typeof P.partners)[number], k: 0, w: 0, us: 0, them: 0, s: 0 };
      x.k++; if (g.res === 'W') x.w++; x.us += g.tot; if (g.opp != null) { x.them += g.opp; x.s++; } m.set(t.n, x);
    }
    const list = [...m.values()].sort((a, b) => b.k - a.k || b.us / b.k - a.us / a.k).slice(0, 6);
    return list.length ? `<div><div class="sec-head"><h2>${title}</h2><span class="rule"></span><span class="note">${note}</span></div>
      <table class="tt"><thead><tr><th>Team</th><th class="r">Matches</th><th class="r">Won</th><th class="r">Average score</th></tr></thead><tbody>${list.map((x) => `<tr>
        <td><a href="/en/${season}/teams/${x.t.n}"><img src="${logo(x.t.n, x.t.g)}" alt="" width="28" height="28" loading="lazy"><span><b>${esc(x.t.m)}</b><em>${x.t.n}</em></span></a></td>
        <td class="r">${x.k}</td><td class="r">${x.w}</td><td class="r"><b>${mean(x.k, x.us)}</b><span class="tt-v"> to ${mean(x.s, x.them) ?? '&ndash;'}</span></td></tr>`).join('')}</tbody></table></div>` : '';
  };
  const cHist = career.length ? `<section class="wrap tp-sec"><div class="sec-head"><h2>Earlier seasons</h2><span class="rule"></span><span class="note">Qualification and playoffs</span></div>
      <table class="tt ss"><thead><tr><th>Season</th><th class="r">Events</th><th class="r">Won</th><th class="r">Lost</th><th class="ss-h">Win rate</th><th class="r">Awards</th></tr></thead><tbody>${career.slice().reverse().map((c) => {
        const g = c.w + c.l + c.t, pc = g ? Math.round((c.w / g) * 100) : null, si = seasonInfo(c.season);
        return `<tr><td><a href="/en/${c.season}/teams/${P.n}"><img src="${si.logo}" alt="" width="28" height="28" loading="lazy"><span><b>${esc(si.years)}</b><em>${esc(si.game)}</em></span></a></td>
          <td class="r">${c.events}</td>${g ? `<td class="r">${c.w}</td><td class="r">${c.l}</td><td class="ss-b"><i style="--w:${pc}%"></i><b>${pc}%</b></td>` : '<td class="none" colspan="3">No match results from FIRST</td>'}<td class="r">${P.banners.filter((b) => b.season === c.season).length || '&ndash;'}</td></tr>`; }).join('')}</tbody></table></section>` : '';
  const mates = [mateTable('Partners', '', 'with'), mateTable('Opponents', '', 'vs')].join('');
  const cCompare = r ? `<section class="wrap tp-sec" id="vs-sec" data-n="${P.n}" hidden>
      <div class="sec-head"><h2>Compare</h2><span class="rule"></span></div>
      <div class="vs-pick"><label for="vs-q">Other team</label><input id="vs-q" type="search" autocomplete="off" spellcheck="false" placeholder="Name or number&hellip;" list="vs-l"><datalist id="vs-l"></datalist></div>
      <div class="vs" aria-live="polite"></div>
    </section>` : '';
  const body = `
    <section class="tp-o">
      <img class="tp-bg" src="${logo(P.n, P.g)}" alt="" aria-hidden="true">
      <div class="tp-hud" aria-hidden="true"></div>
      <div class="wrap tp-grid">
        <div>
          <a class="tp-back" href="/en/${season}/rating">&larr; World rankings</a>
          <p class="eyebrow"><i></i>Team ${P.n} &middot; ${esc(info.game)} ${esc(info.years)}</p>
          <div class="tp-id">
            <span class="tp-crest"><img src="${logo(P.n, P.g)}" alt="${esc(P.m)} team logo" width="72" height="72"></span>
            <h1><span class="ln"><span>${esc(P.m)}</span></span></h1>${concept ? star('team', P.n, P.m) : ''}
          </div>
          <p class="tp-where">${concept ? `<b>${P.n}</b>` : ''}${flagImg(P.c)}${where}</p>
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
        ${card}
      </div>
    </section>
    <section class="wrap tp-sec">${stats}</section>
    ${metricsBlock}
    <section class="wrap tp-sec">
      <div class="sec-head"><h2>Events this season</h2><span class="rule"></span><span class="note">${P.events.length || P.apiEvents.length} events${P.events.length ? ` &middot; ${P.events.reduce((a, e) => a + e.matches.length, 0)} matches` : ''}</span></div>
      <div class="tp-evs">${upcoming}${events || (P.apiEvents.length ? P.apiEvents.slice().sort((x, y) => String(y.start).localeCompare(String(x.start))).map((e, i) => `
        <div class="ev2 up" style="--i:${i}"><div class="ev2-h"><span class="ev2-n">${esc(e.name)}</span><span class="ev2-m">${short(e.start)}</span></div></div>`).join('')
        + '<p class="tp-none">Results for this season are not loaded into the site yet &mdash; the events are listed from FIRST.</p>'
        : '<p class="tp-none">No events this season yet.</p>')}</div>
    </section>
    ${concept ? cCompare + cAwards + (mates ? `<section class="wrap tp-sec"><div class="two-c">${mates}</div></section>` : '') + cHist : banners + seasons}`;
  const page = `${head}<main id="main">${body}${footer}</main>
${shared}
<script>
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll('[data-count]').forEach((el) => {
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
  const world = (k: string, c: string) => { const m = byK[k]; return m ? cell(k === 'te' ? 'TeleOp + End' : m.label, String(m.v), `<b${m.rank <= 3 ? ' class="hot"' : ''}>#${n0(m.rank)}</b> in world`, c, 'OPR') : ''; };
  const cells = r ? cell('Record', `<span${all && r.l + pl === 0 ? ' style="color:var(--good)"' : ''}>${wlt(r.w + pw, r.l + pl, r.t + pt2)}</span>`, share(r.w + pw, all))
      + cell('Best match', bestP(P.events) != null ? String(bestP(P.events)) : '&ndash;', 'without fouls', '', 'points') + cell('Average score', r.avg != null ? String(r.avg) : '&ndash;', 'at best event', '', 'points')
      + world('au', '--s-auto') + world('te', '--s-tele') + world('en', '--s-end')
    : past ? cell('Record', wlt(past.w, past.l, past.t), share(past.w, pg)) + cell('Best rank', past.peak ? String(past.peak) : '&ndash;', 'at an event') + cell('Awards', String(thisSeason.length), 'this season') : '';
  const sw = seasonWrapped();
  // Концепт: тот же профиль, честный пустой сезон и плашка; вид -- правила html.concept в шаблоне.
  return page
    .replace('<section class="tp-o">', () => `<section class="tp-o">${P.c && P.country ? `<div class="tp-map" id="tp-map" data-co="${esc(P.country)}" data-c="${esc(P.c)}"></div>` : ''}`)
    .replace(`<section class="wrap tp-sec">${stats}</section>`, () => (cells ? `<section class="wrap ts-w"><dl class="ts">${cells}</dl></section>` : ''))
    .replace(metricsBlock, '')
    .replace('</main>', () => `${sw}</main>`)
    .replace(/<span class="note">\d+ events[^<]*<\/span>/, () => (sw ? '<button class="sw-b" type="button" aria-haspopup="dialog">Season Wrapped</button>' : ''))
    .replace('<p class="le-h">No scored match yet</p>', '<p class="le-h">No match data yet</p>')
    .replace(`${esc(P.m)} has not played a scored match this season.`, `FIRST lists ${P.apiEvents.length || P.events.length} events for ${esc(P.m)} this season; results are not loaded yet.`)
    .replace('Results for this season are not loaded into the site yet &mdash; the events are listed from FIRST.', 'Match results are not loaded yet. Events and awards below come from FIRST.');
}

/* ---------------------------------------------------------------------- *
 * Текстовые страницы: About, Legal & Privacy, Terms of Use, Cookies.
 * Написаны людьми, которые делают сайт, а не юристом -- так и сказано.
 * ---------------------------------------------------------------------- */
const UPDATED = '22 December 2026';
const MAIL = '<a href="mailto:ftcanalytics.kz@gmail.com">ftcanalytics.kz@gmail.com</a>';
const API = '<a href="https://ftc-events.firstinspires.org/services/API" target="_blank" rel="noopener noreferrer">FIRST Tech Challenge Events API</a>';
const DOCS: Record<string, { title: string; eyebrow: string; sections: [string, string][] }> = {
  about: { title: 'About FTC Analytics', eyebrow: 'About', sections: [
    ['What this is', `<p>A statistics site for the <i>FIRST</i>&reg; Tech Challenge: every team ranked on penalty-free OPR, the season&rsquo;s highest scores and records, every country, and a profile for every team with its events and matches.</p>`],
    ['Who makes it', `<p>FTC Analytics is built by FTC team <a href="/en/2026/teams/32728">32728 Celestial</a> from Shuchinsk, Kazakhstan. It is independent and non-commercial: no ads, no accounts, nothing for sale.</p>`],
    ['Where the numbers come from', `<p>Team, event, match and award records come from the ${API}, <i>FIRST</i>&rsquo;s official public API. Everything calculated from them &mdash; OPR, npOPR (OPR with penalties taken out), rankings, records &mdash; is computed here and is not provided or checked by <i>FIRST</i>.</p><p>Robot photographs are shown only when a team has given us its own.</p>`],
    ['Get in touch', `<p>A wrong number, a team that wants its photo added or removed, an idea: ${MAIL}, or <a href="https://www.instagram.com/ftcanalytics/" target="_blank" rel="noopener noreferrer">@ftcanalytics</a> on Instagram.</p>`],
  ] },
  legal: { title: 'Legal & Privacy', eyebrow: 'Legal', sections: [
    ['Not affiliated with FIRST', `<p>FTC Analytics is an independent, non-commercial project. It is not produced, endorsed, sponsored by or affiliated with <i>FIRST</i>&reg;. &ldquo;<i>FIRST</i>&rdquo;, &ldquo;<i>FIRST</i> Tech Challenge&rdquo;, &ldquo;FTC&rdquo; and related marks belong to <i>FIRST</i>. Team names and logos belong to their teams.</p>`],
    ['Data accuracy', `<p>Competition records come from the ${API}. Statistics derived from them are calculated independently and are <b>not official results</b>. Data is cached and refreshed as events run, so it can lag, be incomplete or be wrong. Check official <i>FIRST</i> sources before relying on a number here for a competition decision.</p>`],
    ['No warranty', `<p>The site is provided &ldquo;as is&rdquo;, without warranty of any kind, including accuracy, availability or fitness for a purpose. To the extent the law allows, its authors are not liable for any loss arising from use of, or reliance on, the site or its data.</p>`],
    ['What we collect', `<ul><li><b>No accounts, no analytics, no advertising.</b> There is no Google Analytics, no tracking pixel and no third-party advertising script.</li><li><b>Server logs.</b> The hosting platform records standard request data (IP address, browser, time) for security and abuse prevention. It is not used to build profiles and is not sold or shared.</li><li><b>Preferences.</b> A few small cookies remember settings you choose &mdash; see the <a href="/en/cookies">Cookies</a> page.</li><li><b>What you send us.</b> If you email us or submit a logo, we keep that message or file only to answer it or to review the logo.</li></ul>`],
    ['Third parties', `<p>Pages load fonts from Google Fonts and, on wide screens, a 3D library from jsDelivr; those services see a normal request from your browser. Links to <i>FIRST</i> sites and team social accounts lead to sites with their own privacy practices.</p>`],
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
    ['In short', `<p>No tracking cookies, no advertising cookies, no analytics. The site works without cookies; the few it sets only remember choices you make.</p>`],
    ['Cookies we may set', `<ul><li><code>ftc_season</code> &mdash; the season you picked, until you close the browser.</li><li><code>ftc_theme</code> &mdash; light or dark theme, if you choose one.</li><li><code>ftc_lang</code> &mdash; the language, if you choose one.</li><li><code>ftc_watchlist</code> &mdash; the team numbers you follow, a plain list of numbers.</li></ul><p>They are first-party, hold only these values, and are never shared.</p>`],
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
