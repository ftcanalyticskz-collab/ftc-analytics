import { readFileSync } from 'fs';
import { join } from 'path';
import { getConceptData, getConceptTeam, type ConceptTeamPage } from './conceptData';
import { SEASONS } from './seasons';

/**
 * Концепт v2 (`?concept`): главная и профиль команды, собранные заново --
 * своя разметка, свой CSS (src/concept/v2.css) и свой скрипт (v2.js + GSAP).
 * Старый шаблон не трогается: без `?concept` отдаётся прежняя страница.
 */

const DIR = join(process.cwd(), 'src', 'concept');
let assets: { css: string; js: string } | null = null;
function load() {
  if (!assets || process.env.NODE_ENV !== 'production') {
    assets = { css: readFileSync(join(DIR, 'v2.css'), 'utf8'), js: readFileSync(join(DIR, 'v2.js'), 'utf8') };
  }
  return assets;
}

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n0 = (n: number) => n.toLocaleString('en-US');
const logo = (n: number, ext: string | null | undefined) => (ext ? `/team-logos/${n}.${ext}` : `/api/avatar/${n}`);
const flag = (c: string | null | undefined) => (c ? `<img class="fl" src="/flags/${esc(c.toLowerCase())}-40.png" alt="" width="16" height="12" loading="lazy" onerror="this.remove()">` : '');
const shortDate = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const seasonOf = (y: number) => SEASONS.find((s) => s.season === y) ?? { season: y, years: String(y), game: '', logo: '' };
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/** Корневая рамка с уголками, номером и подписью -- главный строительный блок страницы. */
const frame = (ix: string, title: string, meta: string, body: string, cls = '') =>
  `<section class="fr ${cls}" data-fr><header class="fr-h"><span class="ix">${ix}</span><h2>${title}</h2><span class="fr-m">${meta}</span></header>${body}</section>`;

function shell(o: { title: string; desc: string; season: number; page: 'rating' | 'team'; path: string; body: string; data: unknown; changes: [string, string][] }): string {
  const { css, js } = load();
  const opts = SEASONS.map((s) => `<option value="${s.season}"${s.season === o.season ? ' selected' : ''}>${esc(s.years)} ${esc(s.game)}</option>`).join('');
  return `<!doctype html>
<html lang="en" class="v2">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.desc)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#09090B">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body data-page="${o.page}" data-season="${o.season}">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="w top-in">
    <a class="brand" href="/en/${o.season}/rating?concept"><b>FTC</b><span>Analytics</span></a>
    <nav class="nav" aria-label="Sections">
      <a href="/en/${o.season}/rating?concept"${o.page === 'rating' ? ' aria-current="page"' : ''}>Rating</a>
      <a href="/en/${o.season}/rating?concept#tab=matches">Matches</a>
      <a href="/en/${o.season}/countries">Countries</a>
    </nav>
    <div class="find" role="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>
      <input id="q" type="search" placeholder="Team name or number" autocomplete="off" spellcheck="false" aria-label="Search teams" aria-controls="q-res" aria-expanded="false">
      <kbd>/</kbd>
      <ul class="find-res" id="q-res" role="listbox" hidden></ul>
    </div>
    <label class="sea"><span class="vh">Season</span><select id="season" aria-label="Season">${opts}</select></label>
  </div>
</header>
<div class="cc"><div class="w cc-in">
  <span class="cc-tag">Concept</span><span class="cc-t">Rebuilt layout on live data. Not the public page yet.</span>
  <details class="cc-d"><summary>What&rsquo;s changed <b>${o.changes.length}</b></summary>
    <ol>${o.changes.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol></details>
  <a class="cc-a" href="${esc(o.path)}">Current page</a>
</div></div>
<main id="main" class="w">${o.body}</main>
<footer class="foot"><div class="w foot-in">
  <span>Data: <a href="https://ftc-events.firstinspires.org/services/API" target="_blank" rel="noopener noreferrer">FIRST Tech Challenge Events API</a>. OPR and rankings by FTC Analytics; <i>FIRST</i> does not provide or check them.</span>
  <span>Built by team 32728 Celestial. Not endorsed by <i>FIRST</i>.</span>
  <nav aria-label="About this site"><a href="/en/about">About</a><a href="/en/legal">Legal</a><a href="/en/terms">Terms</a></nav>
</div></footer>
<script type="application/json" id="data">${json(o.data)}</script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js"></script>
<script>${js}</script>
</body>
</html>`;
}

/* ------------------------------------------------------------------ *
 * Главная: рейтинг.
 * ------------------------------------------------------------------ */
export async function renderRatingV2(season: number): Promise<string> {
  const D = await getConceptData(season).catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(() => getConceptData(season)));
  const S = seasonOf(season);
  const meta = [
    ['Teams', n0(D.teams), D.teams],
    ['Events', n0(D.events), D.events],
    ['Alliance scores', n0(D.alliances), D.alliances],
    ...(D.houston ? [['Houston seats', `${n0(D.houston.secured)}/${n0(D.houston.slots)}`, null] as const] : []),
    ['Last sync', D.asOf ? shortDate(D.asOf) : '&ndash;', null],
  ] as const;

  const head = `<div class="ph">
    <div class="ph-t"><img class="ph-logo" src="${esc(S.logo)}" alt="" width="28" height="28"><h1>World ranking <span>${esc(S.game)} ${esc(S.years)}</span></h1></div>
    <dl class="ph-m">${meta.map(([k, v, c]) => `<div><dt>${k}</dt><dd${c != null ? ` data-count="${c}"` : ''}>${v}</dd></div>`).join('')}</dl>
  </div>`;

  const tabs = `<div class="bar">
    <div class="tabs" role="tablist" aria-label="View">
      ${[['teams', 'Teams'], ['matches', 'Matches'], ['records', 'Records'], ['worlds', 'Worlds'], ['nationals', 'Nationals']]
        .map(([k, l], i) => `<button role="tab" id="t-${k}" data-tab="${k}" aria-controls="p-${k}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${l}</button>`).join('')}
      <i class="tabs-ink" aria-hidden="true"></i>
    </div>
    <div class="flt">
      <label><span>Country</span><select id="f-co"><option value="">All</option></select></label>
      <label><span>State</span><select id="f-st" disabled><option value="">All</option></select></label>
      <label class="flt-q"><span>Filter</span><input id="f-q" type="search" placeholder="Name, number, city" autocomplete="off"></label>
    </div>
  </div>`;

  const rows = D.top.slice(0, 25).map((r) => `<tr><td class="rk">${r.r}</td><td class="tm"><a href="/en/${season}/teams/${r.n}?concept">${esc(r.m)}</a></td><td class="n">${r.np.toFixed(1)}</td></tr>`).join('');
  const table = frame('01', 'Penalty-free OPR', `<span id="cnt">${n0(D.teams)} teams</span>`, `
    <div class="tw"><table class="tb" id="tb">
      <thead><tr>
        <th class="rk" scope="col">#</th><th scope="col">Team</th>
        <th class="n s" data-k="np" aria-sort="descending" scope="col"><button>npOPR</button></th>
        <th class="n s hide-s" data-k="au" scope="col"><button>Auto</button></th>
        <th class="n s hide-s" data-k="te" scope="col"><button>TeleOp</button></th>
        <th class="n s hide-s" data-k="en" scope="col"><button>End</button></th>
        <th class="n s" data-k="wr" scope="col"><button>W-L-T</button></th>
        <th class="hide-m" scope="col">Best event</th>
      </tr></thead>
      <tbody id="rows">${rows}</tbody>
    </table></div>
    <nav class="pg" id="pg" aria-label="Pages"></nav>`);

  const rail = `<aside class="rail">
    ${frame('02', 'Events per day', 'last 10 days', `<div class="spark" id="pulse" role="img" aria-label="${esc(D.pulse.map(([d, c]) => `${d}: ${c}`).join(', '))}"></div>`)}
    ${frame('03', 'npOPR spread', 'all teams', `<div class="hist" id="hist" role="img" aria-label="Distribution of npOPR across teams"></div>`)}
    ${frame('04', 'Latest results', 'top robot', `<ol class="lr">${D.latest.slice(0, 8).map((e) => `<li><span class="lr-d">${esc(e.d)}</span><span class="lr-e">${flag(e.c)}${esc(e.e)}</span><a href="/en/${season}/teams/${e.n}?concept">${esc(e.m)}</a><b>${e.o.toFixed(1)}</b></li>`).join('')}</ol>`)}
  </aside>`;

  const body = `${head}${tabs}
  <div class="pn" id="p-teams" role="tabpanel" aria-labelledby="t-teams"><div class="g2">${table}${rail}</div></div>
  <div class="pn" id="p-matches" role="tabpanel" aria-labelledby="t-matches" hidden>${frame('01', 'Highest scores', 'fouls excluded', '<div class="mt" id="mt"></div><nav class="pg" id="mpg" aria-label="Pages"></nav>')}</div>
  <div class="pn" id="p-records" role="tabpanel" aria-labelledby="t-records" hidden><div class="rc" id="rc"></div></div>
  <div class="pn" id="p-worlds" role="tabpanel" aria-labelledby="t-worlds" hidden><div id="q-worlds" class="ql"></div></div>
  <div class="pn" id="p-nationals" role="tabpanel" aria-labelledby="t-nationals" hidden><div id="q-nationals" class="ql"></div></div>`;

  return shell({
    title: `World ranking · ${S.game} ${S.years} — FTC Analytics`,
    desc: `Every FIRST Tech Challenge team of the ${S.years} ${S.game} season ranked by penalty-free OPR.`,
    season, page: 'rating', path: `/en/${season}/rating`, body,
    data: { season, top: D.top, mt: D.mt, pulse: D.pulse, latest: D.latest, teams: D.teams },
    changes: [
      ['Compact header', 'Season and five counters on one line instead of a full-screen hero.'],
      ['Table first', 'Tabs, filters and the ranking sit on the first screen.'],
      ['Engineering frames', 'Every block is a numbered frame with corner marks and a meta label.'],
      ['Four type levels', 'Page title, section title, 13 px body, 11 px mono labels. All numbers in mono.'],
      ['One accent', 'Red #FF2B2B only for the active tab, #1 and links in focus; red/blue only for alliances.'],
      ['Records as panels', 'Each record is a compact panel with its value, holder and the next five.'],
      ['Charts', 'Events per day, npOPR spread and phase bars drawn as plain geometry.'],
      ['Motion', 'GSAP: counters, row cascade, tab ink, clip reveals; off under reduced motion.'],
    ],
  });
}

/* ------------------------------------------------------------------ *
 * Профиль команды.
 * ------------------------------------------------------------------ */
export async function renderTeamV2(season: number, team: number): Promise<string | null> {
  const P: ConceptTeamPage | null = await getConceptTeam(season, team);
  if (!P) return null;
  const S = seasonOf(season);
  const r = P.row;
  const games = r ? r.w + r.l + r.t : 0;
  const where = [P.city, P.state, P.country].filter(Boolean).join(', ');
  const stat = (k: string, v: string, sub = '', hot = false) => `<div class="st${hot ? ' hot' : ''}"><dt>${k}</dt><dd>${v}</dd>${sub ? `<small>${sub}</small>` : ''}</div>`;

  const head = `<div class="th">
    <div class="th-id">
      <img class="th-logo" src="${logo(P.n, P.g)}" alt="" width="56" height="56">
      <div>
        <p class="th-no">${P.n}${P.info.rookie ? ` <span>&middot; rookie ${P.info.rookie}</span>` : ''}</p>
        <h1>${esc(P.m)}</h1>
        <p class="th-loc">${flag(P.c)}${esc(where)}${P.info.website ? ` <a href="${esc(P.info.website)}" target="_blank" rel="noopener noreferrer">${esc(P.info.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''}</p>
      </div>
    </div>
    <dl class="th-st">
      ${stat('World', r ? `#${P.rank.world}` : '&ndash;', r ? `of ${n0(P.rank.worldOf)}` : '', !!r && P.rank.world <= 10)}
      ${stat(P.country === 'USA' ? 'USA' : esc(P.country ?? 'Country'), r ? `#${P.rank.country}` : '&ndash;', r ? `of ${n0(P.rank.countryOf)}` : '')}
      ${stat('npOPR', r ? r.np.toFixed(1) : '&ndash;', r ? 'best event' : '')}
      ${stat('W-L-T', r ? `${r.w}-${r.l}-${r.t}` : '&ndash;', games ? `${Math.round((r!.w / games) * 100)}% wins` : '')}
      ${stat('Best', r?.mx != null ? String(r.mx) : '&ndash;', r?.mx != null ? 'no fouls' : '')}
    </dl>
  </div>
  <nav class="ss" aria-label="Season">${P.seasons.map((y) => `<a href="/en/${y}/teams/${P.n}?concept"${y === season ? ' aria-current="page"' : ''}>${y}</a>`).join('')}</nav>`;

  const tabs = `<div class="bar"><div class="tabs" role="tablist" aria-label="View">
    ${[['matches', 'Matches'], ['events', 'Events'], ['awards', 'Awards'], ['seasons', 'Seasons']]
      .map(([k, l], i) => `<button role="tab" id="t-${k}" data-tab="${k}" aria-controls="p-${k}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${l}</button>`).join('')}
    <i class="tabs-ink" aria-hidden="true"></i></div></div>`;

  const hasData = P.events.length > 0;
  const chart = hasData ? frame('01', 'npOPR by event', `${P.events.length} events`, '<div class="ch" id="ch" role="img" aria-label="npOPR at each event this season"></div>') : '';
  const phase = r ? frame('02', 'Phase split', 'best event', `<div class="ps" id="ps"></div>`) : '';
  const aw = P.banners.filter((b) => b.season === season);
  const empty = `<div class="em"><b>No match data for ${esc(S.years)}</b><span>${P.apiEvents.length ? `FIRST lists ${P.apiEvents.length} events; match results are not loaded yet.` : 'No events on record.'}</span></div>
    <div class="g2 g2-t" style="margin-top:16px">
      ${frame('01', 'Events', `${P.apiEvents.length} from FIRST`, `<div class="tw"><table class="tb"><thead><tr><th>Date</th><th>Event</th></tr></thead><tbody>${P.apiEvents.slice().sort((x, y) => (x.start || '').localeCompare(y.start || '')).map((e) => `<tr><td class="rk" style="width:96px">${esc(shortDate(e.start))}</td><td>${esc(e.name)}</td></tr>`).join('') || '<tr><td colspan="2" class="ld">None</td></tr>'}</tbody></table></div>`)}
      <aside class="rail">${frame('02', 'Awards', `${aw.length} this season`, `<ol class="lr">${aw.map((b) => `<li><span class="lr-d">${esc(b.event)}</span><a>${esc(b.name)}</a><b>${b.series > 1 ? '#' + b.series : ''}</b></li>`).join('') || '<li><span class="lr-e">None</span></li>'}</ol>`)}</aside>
    </div>`;

  const body = `${head}${tabs}
  <div class="pn" id="p-matches" role="tabpanel" aria-labelledby="t-matches">
    ${hasData ? `<div class="g2 g2-t"><div id="ev-list"></div><aside class="rail">${chart}${phase}</aside></div>` : empty}
  </div>
  <div class="pn" id="p-events" role="tabpanel" aria-labelledby="t-events" hidden>${frame('01', 'Events', S.years, '<div class="tw"><table class="tb" id="evt"></table></div>')}</div>
  <div class="pn" id="p-awards" role="tabpanel" aria-labelledby="t-awards" hidden>${frame('01', 'Awards', `${P.banners.length} total`, '<div class="tw"><table class="tb" id="awt"></table></div>')}</div>
  <div class="pn" id="p-seasons" role="tabpanel" aria-labelledby="t-seasons" hidden>${frame('01', 'Seasons', 'win-loss', '<div class="tw"><table class="tb" id="sst"></table></div>')}</div>`;

  return shell({
    title: `${P.m} · ${P.n} — FTC Analytics ${S.years}`,
    desc: `${P.m}, FTC team ${P.n}: rank, npOPR, events and matches of ${S.years}.`,
    season, page: 'team', path: `/en/${season}/teams/${team}`, body,
    data: { season, team: P.n, name: P.m, g: P.g, events: P.events, apiEvents: P.apiEvents, banners: P.banners, career: P.career, row: r },
    changes: [
      ['Horizontal header', 'Number, name and location on the left, five key stats on the right, in one band.'],
      ['Tabs under the header', 'Matches, Events, Awards, Seasons.'],
      ['Dense match tables', 'Per event: match, red and blue alliances, score, RP. Numbers in mono, right-aligned.'],
      ['Charts', 'npOPR by event and the phase split, drawn as plain geometry.'],
      ['Honest empty state', 'When a season is not loaded, the page says so instead of claiming no matches.'],
      ['Motion', 'GSAP: stat counters, chart reveal, row cascade, tab ink; off under reduced motion.'],
    ],
  });
}
