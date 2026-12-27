/* The Favourites page: followed teams side by side, what they play next, and saved events. The list comes from this browser. */
import { fav, paint, queue, star } from './fav.js';
const season = document.documentElement.dataset.season, $ = (s) => document.querySelector(s), G = window.gsap, move = G && !matchMedia('(prefers-reduced-motion: reduce)').matches;
const at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), num = (v) => Number(v).toLocaleString('en-US'), get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
const th = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'), rec = (o) => `${o.w}&ndash;${o.l}${o.t ? `&ndash;${o.t}` : ''}`;
const day = (iso) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Date to come'), today = () => new Date().toLocaleDateString('en-CA');
const left = (iso) => { const d = Math.round((Date.parse(iso) - Date.parse(today())) / 864e5); return d <= 0 ? '' : d === 1 ? 'tomorrow' : d < 60 ? `in ${d} days` : `in ${Math.round(d / 7)} weeks`; };
const face = (t) => (t.g ? `/team-logos/${t.n}.${t.g}` : `/api/avatar/${t.n}`), ev = (k) => `/en/${season}/events/${encodeURIComponent(k)}`, flag = (c) => (c ? `<img src="/flags/${c.toLowerCase()}-80.png" alt="" width="24" height="16">` : '');
const q = $('#fp-q'), res = $('#fp-r'), note = $('#fp-n'), teams = $('#fp-t'), next = $('#fp-e'), more = new Map();
let L = null, sort = 'r', drawn = false;

const cells = (d) => {
  if (!d) return '<div class="fp-c wait"><small>Last event</small><span>Loading&hellip;</span></div><div class="fp-c wait"><small>Next</small><span>Loading&hellip;</span></div>';
  if (d.bad) return '<div class="fp-c"><small>Last event</small><span>FIRST is not answering. Reload the page in a minute.</span></div><div class="fp-c"></div>';
  const e = d.ev, a = d.aw, n = d.next, t = d.then;
  return `<div class="fp-c"><small>${e?.live ? '<i>Live now</i>' : 'Last event'}</small>${e ? `<a href="${ev(e.k)}">${at(e.n)}</a><span>${[e.r ? `${th(e.r)} of ${e.of}` : '', e.w + e.l + e.t ? `${rec(e)} in quals` : ''].filter(Boolean).join(', ')}</span>` : '<span>None in this season yet</span>'}${a ? `<span class="fp-aw">${at(a.m)}${a.p > 1 ? `, ${th(a.p)} place` : ''}${e && a.n === e.n ? '' : `, ${at(a.n)}`}</span>` : ''}</div>`
    + `<div class="fp-c"><small>${n ? 'Next match' : 'Next event'}</small>${n ? `<b class="${n.side}">${at(n.no)}</b><span>${n.w.length ? `with ${n.w.join(', ')}, ` : ''}against ${n.v.join(', ') || 'a team to come'}</span>` : t ? `<a href="${ev(t.k)}">${at(t.n)}</a><span>${day(t.a)}${left(t.a) ? `, ${left(t.a)}` : ''}</span>` : '<span>Nothing scheduled</span>'}</div>`;
};
const row = (t, top) => `<li class="fp-t" data-n="${t.n}"><a class="fp-w" href="/en/${season}/teams/${t.n}"><img src="${face(t)}" alt="" width="64" height="64"><span><b>${at(t.m)}</b><em>${flag(t.c)}${t.n}</em></span></a>
  <div class="fp-k"><small>World rank</small><strong>${t.r ? `#${num(t.r)}` : '&ndash;'}</strong></div>
  <div class="fp-o"><small>npOPR</small><strong>${t.np ?? '&ndash;'}</strong>${t.np > 0 ? `<i style="--w:${(t.np / top).toFixed(3)}" role="img" aria-label="Autonomous ${t.au}, TeleOp ${t.te}, endgame ${t.en}">${['au', 'te', 'en'].map((k) => `<u class="${k}" style="flex-grow:${Math.max(0, t[k] ?? 0)}"></u>`).join('')}</i>` : ''}</div>
  ${cells(more.get(t.n))}${star('team', t.n, t.m)}</li>`;
const by = { r: (a, b) => (a.r ?? 1e9) - (b.r ?? 1e9), o: (a, b) => (b.np ?? -1e9) - (a.np ?? -1e9), m: (a, b) => a.m.localeCompare(b.m) };

const drawTeams = () => {
  const list = [...(L.teams.length ? L.teams : L.top)].sort(by[sort]), top = Math.max(1, ...list.map((t) => t.np ?? 0)), head = (k, name) => `<button type="button" data-k="${k}" aria-pressed="${sort === k}">${name}</button>`;
  teams.innerHTML = list.length ? `<div class="sec-head"><h2>${L.teams.length ? 'Teams' : 'Start with one of the best three'}</h2><span class="rule"></span><span class="note">${L.teams.length ? `${L.teams.length} of ${L.max}` : 'Press the star to follow a team'}</span></div>
    <div class="fp-h"><span>Sort by</span>${head('m', 'Team')}${head('r', 'World rank')}${head('o', 'npOPR')}<p><span class="au">Auto</span><span class="te">TeleOp</span><span class="en">Endgame</span></p></div><ul>${list.map((t) => row(t, top)).join('')}</ul>` : '';
  const name = new Intl.DisplayNames(['en'], { type: 'region' }), per = new Map(); for (const t of list) if (t.c) { const c = name.of(t.c.toUpperCase()); per.set(c, { n: (per.get(c)?.n ?? 0) + 1, c: t.c }); } window.__ground = per; dispatchEvent(new Event('ground'));
  paint(); if (!drawn && move && list.length) G.from(teams.querySelectorAll('.fp-o i'), { scaleX: 0, transformOrigin: '0 50%', duration: 0.8, ease: 'expo.out', stagger: 0.05 }); drawn = true;
};
/** Saved events and the next events of followed teams in one calendar: the same event stands there once, with its teams. */
const drawEvents = () => {
  const all = new Map(L.events.map((e) => [e.k, { ...e, t: [] }]));
  for (const t of L.teams) { const d = more.get(t.n); for (const e of [d?.ev?.live && { ...d.ev, v: 'live' }, d?.then && { ...d.then, v: 'upcoming' }]) if (e) { if (!all.has(e.k)) all.set(e.k, { ...e, t: [] }); all.get(e.k).t.push(t); } }
  const rows = [...all.values()].sort((a, b) => String(a.a).localeCompare(String(b.a))), line = (e) => `<li><a href="${ev(e.k)}"><time datetime="${at(e.a)}"><b>${day(e.a)}</b><small>${e.v === 'live' ? '<i>Live now</i>' : e.v === 'upcoming' && e.a ? left(e.a) : ''}</small></time><span><b>${at(e.n)}</b><em>${flag(e.c)}${at(e.city)}</em></span><span class="who">${e.t.map((t) => `<img src="${face(t)}" alt="${at(t.m)}" title="${at(t.m)}" width="36" height="36">`).join('')}</span></a>${star('event', e.k, e.n)}</li>`;
  const now = rows.filter((e) => e.v !== 'completed'), past = rows.filter((e) => e.v === 'completed').reverse(), part = (name, list, sub) => (list.length ? `<div class="fp-s"><div class="sec-head"><h2>${name}</h2><span class="rule"></span><span class="note">${sub}</span></div><ul class="fp-l">${list.map(line).join('')}</ul></div>` : '');
  next.innerHTML = part('Coming up', [...now.filter((e) => e.v === 'live'), ...now.filter((e) => e.v !== 'live')], 'Saved events and the next events of your teams') + part('Finished events', past, 'Saved'); paint();
};
const detail = (t) => get(`/api/watchlist/${season}?team=${t.n}`).then((d) => more.set(t.n, d)).catch(() => { if (!more.has(t.n)) more.set(t.n, { bad: 1 }); }).then(() => {
  const li = teams.querySelector(`[data-n="${t.n}"]`); if (li) { for (const c of li.querySelectorAll('.fp-c')) c.remove(); li.querySelector('.star').insertAdjacentHTML('beforebegin', cells(more.get(t.n))); } drawEvents(); });
const load = async () => {
  try { await queue; L = await get(`/api/watchlist/${season}`); drawTeams(); drawEvents(); for (const t of L.teams.length ? L.teams : L.top) if (!more.has(t.n) || more.get(t.n).bad) detail(t); }
  catch { if (!L) teams.innerHTML = '<p class="lede">Favourites are not loading. Reload the page in a minute.</p>'; }
};
load();
// On a match day the rows keep themselves up to date.
setInterval(() => { if (!document.hidden && L) for (const t of L.teams) if (more.get(t.n)?.ev?.live) detail(t); }, 60000);

teams.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; sort = b.dataset.k; drawTeams(); teams.querySelector(`[data-k="${sort}"]`).focus(); });
let wait = 0, ask = 0; const close = () => { clearTimeout(wait); ask++; res.innerHTML = ''; };
q.addEventListener('input', () => { close(); note.textContent = ''; const w = q.value.trim(), my = ask; if (w.length < 2) return;
  wait = setTimeout(() => get(`/api/search?season=${season}&q=${encodeURIComponent(w)}`).then((j) => { if (my !== ask) return;
    const line = (kind, id, name, sub, pic) => `<li>${pic}<span><b>${at(name)}</b><em>${at(sub)}</em></span>${star(kind, id, name)}</li>`;
    const rows = [...j.teams.slice(0, 6).map((t) => line('team', t.number, t.name, [t.number, t.city, t.country].filter(Boolean).join(', '), `<img src="/api/avatar/${t.number}" alt="" width="36" height="36">`)), ...j.events.slice(0, 6).map((e) => line('event', e.code, e.name, [e.start && day(e.start), e.city, e.country].filter(Boolean).join(', '), '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4"/></svg>'))];
    res.innerHTML = `<ul>${rows.join('') || '<li><em>Nothing found. Try the team number.</em></li>'}</ul>`; paint();
  }).catch(() => { if (my === ask) res.innerHTML = '<ul><li><em>Search is not answering. Try again in a moment.</em></li></ul>'; }), 180); });
q.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter') res.querySelector('.star')?.click(); });
res.addEventListener('click', (e) => e.target.closest('li')?.querySelector('.star')?.click());
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.fp-f')) close(); });
// Adding rebuilds the lists. Removing leaves the row in place, dimmed, so a second press brings it back.
document.addEventListener('click', (e) => { const b = e.target.closest('.star'); if (!b) return; const { fav: kind, id, name } = b.dataset, found = b.closest('#fp-r');
  queue.then(() => { const on = fav[kind].has(id), want = b.dataset.want === '1';
    if (found) { q.value = ''; close(); q.focus(); }
    note.textContent = want && !on ? (kind === 'team' && fav.team.size >= (L?.max ?? 8) ? `${name} is not added: you already follow ${fav.team.size} teams. Remove one first.` : `${name} is not saved. Try again in a moment.`) : on ? `${name} is in your favourites.` : `${name} is removed. Press its star again to bring it back.`;
    const known = kind === 'team' ? L?.teams.some((t) => String(t.n) === id) : L?.events.some((v) => v.k === id); if (on && !known) load(); }); }, true);
document.addEventListener('fav', () => { for (const b of document.querySelectorAll('.fp-t .star')) b.closest('li').classList.toggle('off', L?.teams.length > 0 && b.getAttribute('aria-pressed') !== 'true'); });
