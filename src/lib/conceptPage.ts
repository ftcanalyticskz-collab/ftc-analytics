import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSeasonEvents } from './eventList';
import { eventTypeLabel } from './eventTypes';
import { countryCode } from './flags';
import { getConceptCountries, getConceptData, getConceptTeam, type ConceptData } from './conceptData';
import { SEASONS, seasonInfo } from './seasons';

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



/**
 * Турниры сезона (концепт): календарь по неделям, фильтры и пять вкладок. Весь сезон
 * уходит в страницу одним списком, поэтому фильтры отвечают сразу, без запросов.
 */
export async function renderEvents(season: number): Promise<string> {
  load();
  const info = seasonInfo(season);
  const list = await loadSeasonEvents(season).catch(() => null);
  const fill: Record<string, string> = {
    TITLE: esc(`FTC Analytics — ${info.game} ${info.years} events`),
    DESC: esc(`Every FIRST Tech Challenge event of the ${info.years} season: live, upcoming and finished, by country, region and type.`),
    PICK: pick(season, 'events'), SEASON: String(season),
  };
  const t = template!.replace(/\{\{([A-Z]+)\}\}/g, (_, k: string) => fill[k] ?? '');
  const head = t.slice(0, t.indexOf('<main id="main">')).replace(/(<a class="tab" href="[^"]*#events")/, '$1 aria-current="page"');
  const shared = t.match(/<!--SHARED-->[\s\S]*?<!--\/SHARED-->/)![0];
  const footer = t.match(/<!--FOOTER-->[\s\S]*?<!--\/FOOTER-->/)![0];
  const rows = (list ?? []).map((e) => ({ k: e.code, n: e.name, t: e.type ? eventTypeLabel(e.type) : '', ch: /championship/i.test(e.type ?? ''),
    a: e.start, b: e.end, ci: e.city, s: e.state, co: e.country, c: countryCode(e.country)?.toLowerCase() ?? null, v: e.activity }));
  const where = new Set(rows.map((r) => r.co).filter(Boolean)).size;
  const tab = (k: string, label: string) => `<button type="button" role="tab" data-v="${k}" aria-selected="false" aria-controls="ev-list" tabindex="-1"><b>0</b><span>${label}</span></button>`;
  const sel = (id: string, label: string) => `<label class="fsel"><span>${label}</span><select id="${id}" aria-label="${label}"></select></label>`;
  const body = rows.length ? `
    <section class="wrap evp">
      <h1>Events</h1>
      <p class="lede">${n0(rows.length)} events in ${where} countries on the ${esc(info.years)} calendar.</p>
      <div class="fbar" role="group" aria-label="Filters">
        ${sel('ev-season', 'Season')}${sel('ev-co', 'Country')}${sel('ev-st', 'State or region')}${sel('ev-ty', 'Event type')}
        <label class="fsel" for="ev-q"><span>Event</span><span class="fsearch"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path></svg>
          <input id="ev-q" type="search" placeholder="Name, code or city" autocomplete="off"></span></label>
      </div>
      <div class="ev-cal"><div class="ev-weeks" id="ev-weeks" role="group" aria-label="Events by week. Pick a week to show only its events."></div><div class="ev-months" id="ev-months" aria-hidden="true"></div></div>
      <div class="ev-tabs" id="ev-tabs" role="tablist" aria-label="Which events">${tab('all', 'All events')}${tab('completed', 'Finished')}${tab('live', 'Live now')}${tab('upcoming', 'Upcoming')}${tab('ch', 'Championships')}</div>
      <div id="ev-list" role="tabpanel">
        <div class="sec-head"><h2 id="ev-h"></h2><span class="rule"></span><button class="fclear" id="ev-clear" type="button" hidden>Clear filters</button><span class="note" id="ev-n" aria-live="polite"></span></div>
        <div class="ev-head" aria-hidden="true"><span>Date</span><span>Event</span><span>Type</span><span>Location</span><span>Status</span></div>
        <div class="ev-rows" id="ev-rows"></div>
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
  const flagImg = (c: string | null) => (c ? `<img src="/flags/${c}-40.png" alt="" width="20" height="14" loading="lazy">` : '<span class="nf"></span>');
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
  const flagImg = (c: string | null) => (c ? `<img src="/flags/${c}-40.png" alt="" width="20" height="14">` : '');
  const where = [P.city, P.state, P.country].filter(Boolean).map((x) => esc(x)).join(', ');
  const chip = (place: number | null, of: number, label: string) => place
    ? `<div class="tp-rk"><b>#${n0(place)}</b><span>${label}</span><small>of ${n0(of)}</small></div>` : '';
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
      <span>${esc(siteUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span></a>` : ''}${igUrl ? `<a class="tp-link ig2" href="${esc(igUrl)}" target="_blank" rel="noopener noreferrer nofollow">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"/></svg>
      <span>@${esc(igUrl.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, ''))}</span></a>` : ''}</div>` : '';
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
            <div><span class="ev2-l"><b>npOPR ${e.np ?? '&ndash;'}</b>${e.mx != null ? ` &middot; best ${e.mx}` : ''}</span>
              <span class="ev2-o">${e.au != null ? `<i style="--w:${(e.au / tot * 100).toFixed(1)}%;--c:var(--s-auto)">${e.au}</i><i style="--w:${((e.te ?? 0) / tot * 100).toFixed(1)}%;--c:var(--s-tele)">${e.te}</i><i style="--w:${((e.en ?? 0) / tot * 100).toFixed(1)}%;--c:var(--s-end)"></i>` : ''}</span></div>
          </div>
        </summary>
        ${rows ? `<table class="ev2-t"><thead><tr><th>Match</th><th>Score &middot; RP</th><th class="rh">Red alliance</th><th class="bh">Blue alliance</th></tr></thead><tbody>${rows}</tbody></table>`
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
      <img src="${si.logo}" alt="" width="22" height="22" loading="lazy"><span>${esc(si.years.slice(0, 4))}</span></a>`; }).join('')}</nav>` : '';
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
      ${thisSeason.length ? `<div class="aws"><span class="tp-ml">Awards this season</span>${thisSeason.map((b) => {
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
            <h1><span class="ln"><span>${esc(P.m)}</span></span></h1>
          </div>
          <p class="tp-where">${flagImg(P.c)}${where}</p>
          <p class="tp-info">${[
            P.info.rookie ? `<span>Rookie <b>${P.info.rookie}</b></span>` : '',
            P.info.school ? `<span>${esc(P.info.school)}</span>` : '',
            P.info.sponsors.length ? `<span>Sponsors: ${P.info.sponsors.map((x) => esc(x)).join(', ')}</span>` : '',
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
    ${banners}
    ${seasons}`;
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
  const both = r && games ? [
    stat('Record', `<span style="color:${r.l + pl === 0 ? 'var(--good)' : 'var(--ink)'}">${wlt(r.w + pw, r.l + pl, r.t + pt2)}</span>`, `${wlt(r.w, r.l, r.t)} qual, ${po.length ? wlt(pw, pl, pt2) : 'no'} playoff`),
    stat('Win rate', `${Math.round(((r.w + pw) / all) * 100)}%`, `of ${all} matches`)] : null;
  const run = P.events.filter((e) => e.matches.length).map((e) => ({ name: e.name, np: e.np,
    ms: e.matches.map((m) => ({ no: m.no, side: m.side, p: m.tot, o: m.opp, r: m.res, ec: m.ec, key: m.key })) }));
  const seasonRun = run.length ? `<section class="wrap tp-sec" id="s3-sec">
      <div class="sec-head"><h2>Match by match</h2><span class="rule"></span><span class="note">Final scores. Pick a bar for the breakdown.</span></div>
      <div class="s3" id="s3"></div>
      <p class="s3-key"><span><i style="background:#eb6263"></i>Played on red</span><span><i style="background:#4b8df0"></i>Played on blue</span><span><i style="background:#7a4041"></i><i style="background:#2c4a78"></i>Lost</span><span><i style="background:#4a4f57"></i>Opponent</span></p>
      <script type="application/json" id="s3-data">${JSON.stringify(run).replace(/</g, '\\u003c')}</script>
    </section>
    ` : '';
  // Концепт: тот же профиль, честный пустой сезон и плашка; вид -- правила html.concept в шаблоне.
  return page
    .replace(both ? stat('Record', `<span style="color:${r!.l === 0 && games ? 'var(--good)' : 'var(--ink)'}">${wlt(r!.w, r!.l, r!.t)}</span>`, 'qualification') : '\0', both?.[0] ?? '')
    .replace(both ? stat('Win rate', `${Math.round((r!.w / games) * 100)}%`, `of ${games} qualification`) : '\0', both?.[1] ?? '')
    .replace(/(<section class="wrap tp-sec">\s*<div class="sec-head"><h2>Events this season)/, (m) => seasonRun + m)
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
