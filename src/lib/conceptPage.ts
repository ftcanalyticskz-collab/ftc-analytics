import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getConceptCountries, getConceptData, type ConceptData } from './conceptData';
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
    DATA: JSON.stringify({ ...D, hou: JSON.parse(hou!), winRate: D.leader?.winRate ?? [], awards: D.leader?.awards ?? [] })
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
          <span class="cy-t">${c.top100 ? `<b>${c.top100}</b>` : '<span class="z">0</span>'}</span>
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
</div>
      <div class="cy-head" aria-hidden="true"><span>#</span><span></span><span>Country</span><span>Teams, log scale</span><span class="r">Teams</span><span class="r">In top 100</span><span>Best team</span><span></span></div>
      <div class="cy-all" id="cy-all">${rows}</div>
      <p class="cy-none" id="cy-none" hidden>No country by that name.</p>
    </section>` : `<section class="cyo"><div class="wrap"><h1>Not loaded yet.</h1><p class="lede">This season&rsquo;s teams are not in the site yet.</p></div></section>`;
  return `${head}<main id="main">${body}</main>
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
  const hl = (i, on) => { document.querySelectorAll('[data-i="' + i + '"]').forEach((el) => el.classList.toggle('hl', on)); };
  document.querySelectorAll('.wmap path.on').forEach((p) => {
    const i = p.dataset.i, row = document.getElementById('cy-' + i);
    p.addEventListener('pointerenter', () => { hl(i, true); tip.hidden = false;
      tip.innerHTML = row.querySelector('.cy-f').innerHTML + '<b>' + row.querySelector('.cy-n').textContent + '</b><span>' + row.querySelector('.cy-v b').textContent + ' teams</span>'; });
    p.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; });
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
