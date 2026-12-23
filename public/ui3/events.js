/* Events page: the whole season is in the page, so every filter answers at once. */
import { fav, paint, star } from './fav.js';
const D = JSON.parse(document.getElementById('ev-data').textContent), PER = 20, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id), at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), n0 = (n) => n.toLocaleString('en-US');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = 864e5;
const ms = (iso) => Date.parse(iso + 'T00:00:00Z'), today = ms(new Date().toISOString().slice(0, 10));
const monday = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
const dm = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const NAME = { USA: 'United States' }, TITLE = { all: 'All events', completed: 'Finished events', live: 'Live now', upcoming: 'Upcoming events', ch: 'Championships' };
for (const r of D.rows) r.w = r.a ? monday(ms(r.a)) : null;

const url = new URLSearchParams(location.search), S = { v: url.get('tab') ?? '', co: url.get('country') ?? '', s: url.get('state') ?? '', f: url.has('fav'), q: url.get('q') ?? '', w: +url.get('week') || 0, p: 1 };
// Kickoffs, demos and sign-ups are not competitions: off until someone asks for them.
let types = url.get('type') ? new Set(url.get('type').split('|')) : null;
const social = (r) => r.g === 'social', typed = (r) => (types ? types.has(r.t) : !social(r));
const scope = (r, no) => (!S.f || fav.event.has(r.k)) && (no === 'co' || !S.co || r.co === S.co) && (no === 's' || !S.s || r.s === S.s) && (no === 't' || typed(r))
  && (!S.q || `${r.n} ${r.k} ${r.ci}`.toLowerCase().includes(S.q.toLowerCase()));
const inTab = (r, v) => v === 'all' || (v === 'ch' ? r.ch : r.v === v);

/* --- filters ---------------------------------------------------------- */
const FLAG = new Map(D.rows.filter((r) => r.co && r.c).map((r) => [r.co, r.c]));
$('ev-season').innerHTML = D.seasons.map((x) => `<option value="${x.y}"${x.y === D.season ? ' selected' : ''}>${at(x.t)}</option>`).join('');
const tally = (k, no) => { const m = new Map(); for (const r of D.rows) if (r[k] && scope(r, no)) m.set(r[k], (m.get(r[k]) ?? 0) + 1); return m; };
const fill = (id, all, k, by = (a, b) => b[1] - a[1]) => {
  $(id).innerHTML = `<option value="">${all}</option>` + [...tally(k, k)].sort(by).map(([v, n]) => `<option value="${at(v)}"${v === S[k] ? ' selected' : ''}>${at(NAME[v] ?? v)} (${n0(n)})</option>`).join('');
};
const dd = { season: window.ftcDD($('ev-season'), (v) => D.seasons.find((x) => String(x.y) === v)?.l) };
const lists = () => {
  fill('ev-co', 'All countries', 'co'); fill('ev-st', 'All', 's', (a, b) => a[0].localeCompare(b[0])); $('ev-st').disabled = !S.co;
  dd.co ??= window.ftcDD($('ev-co'), (v) => (!v ? 'globe' : FLAG.get(v) ? `/flags/${FLAG.get(v)}-80.png` : ''));
  dd.st ??= window.ftcDD($('ev-st'), (v) => (v && S.co === 'USA' ? `/flags/us-${v.toLowerCase()}-80.png` : ''));
  dd.co.sync(); dd.st.sync();
};
$('ev-season').addEventListener('change', (e) => { location.href = `/en/${e.target.value}/events?concept`; });
for (const [id, k] of [['ev-co', 'co'], ['ev-st', 's']]) $(id).addEventListener('change', (e) => { S[k] = e.target.value; if (k === 'co') S.s = ''; S.p = 1; draw(); });
$('ev-q').value = S.q; $('ev-q').addEventListener('input', (e) => { S.q = e.target.value.trim(); S.p = 1; draw(); });
$('ev-clear').addEventListener('click', () => { Object.assign(S, { co: '', s: '', q: '', w: 0, p: 1, f: false }); types = null; $('ev-q').value = ''; draw(); });

/* --- event types: groups, a badge and a count for each, applied together --- */
const GROUP = { official: 'Official events', nonOfficial: 'Unofficial events', social: 'Kickoffs and demos', other: 'Other' }, kinds = new Map();
for (const r of D.rows) { const k = kinds.get(r.t) ?? { t: r.t, x: r.x, o: r.o, g: r.g, n: 0 }; k.n++; kinds.set(r.t, k); }
const badge = (r) => `<abbr class="tyb ${r.o}" title="${at(r.t)}">${at(r.x)}</abbr>`;
const say = () => { const all = [...kinds.values()], on = all.filter(typed), g = on[0]?.g, def = !types || (on.every((k) => !social(k)) && on.length === all.filter((k) => !social(k)).length);
  $('ev-ty').innerHTML = `<b>${def ? 'Competitions' : on.length === all.length ? 'All types' : on.length === 1 ? at(on[0].t) : on.every((k) => k.g === g) && on.length === all.filter((k) => k.g === g).length ? GROUP[g] : `${on.length} types`}</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>`; };
const ft = document.createElement('dialog'); ft.className = 'ctd ft'; ft.setAttribute('aria-labelledby', 'ft-h'); document.body.append(ft);
$('ev-ty').addEventListener('click', () => {
  ft.innerHTML = `<form class="ctd-card" method="dialog"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button><h2 id="ft-h">Event types</h2>${Object.entries(GROUP).map(([g, name]) => {
    const l = [...kinds.values()].filter((k) => k.g === g).sort((a, b) => 'ghml'.indexOf(a.o) - 'ghml'.indexOf(b.o) || b.n - a.n);
    return l.length ? `<fieldset><label class="hd"><input type="checkbox" data-g><span>${name}</span></label>${l.map((k) => `<label><input type="checkbox" value="${at(k.t)}"${typed(k) ? ' checked' : ''}>${badge(k)}<span>${at(k.t)}</span><small>${n0(k.n)}</small></label>`).join('')}</fieldset>` : ''; }).join('')}
    <div class="ft-b"><button type="button" data-reset>Reset</button><button type="submit" data-ok>Apply</button></div></form>`;
  tick(); ft.showModal();
});
const tick = () => { for (const f of ft.querySelectorAll('fieldset')) { const c = [...f.querySelectorAll('[value]:not([data-g])')], n = c.filter((x) => x.checked).length, h = f.querySelector('[data-g]'); h.checked = n === c.length; h.indeterminate = n > 0 && n < c.length; }
  ft.querySelector('[data-ok]').disabled = !ft.querySelector('[value]:not([data-g]):checked'); };
ft.addEventListener('change', (e) => { if ('g' in e.target.dataset) for (const x of e.target.closest('fieldset').querySelectorAll('input')) x.checked = e.target.checked; tick(); });
ft.addEventListener('click', (e) => { if (e.target === ft || e.target.closest('.ctd-x')) ft.close();
  if (e.target.closest('[data-reset]')) { for (const x of ft.querySelectorAll('input:not([data-g])')) x.checked = !social(kinds.get(x.value)); tick(); } });
ft.addEventListener('submit', () => { const on = [...ft.querySelectorAll('input:not([data-g]):checked')].map((x) => x.value), def = [...kinds.values()].filter((k) => !social(k));
  types = on.length === def.length && def.every((k) => on.includes(k.t)) ? null : new Set(on); S.p = 1; draw(); });

/* --- favourites and the number of teams -------------------------------- */
$('ev-fv').addEventListener('click', () => { S.f = !S.f; S.p = 1; if (S.f) S.v = 'all'; draw(); });
document.addEventListener('fav', () => { if (S.f) draw(); else tellFav(); });
const tellFav = () => { $('ev-fv').setAttribute('aria-pressed', String(S.f)); $('ev-fv').querySelector('b').textContent = D.rows.filter((r) => fav.event.has(r.k)).length; };
const size = new Map();
const sizes = (list) => { const need = list.filter((r) => !size.has(r.k)).map((r) => r.k); if (!need.length) return;
  fetch(`/api/event-teams/${D.season}?codes=${need.join(',')}`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => {
    for (const k of need) if (j[k] != null) size.set(k, j[k]);
    for (const c of document.querySelectorAll('.ev-c[data-k]')) if (size.has(c.dataset.k)) c.textContent = n0(size.get(c.dataset.k)); }).catch(() => {}); };

/* --- season calendar: a bar a week ------------------------------------- */
const ws = D.rows.filter((r) => r.w).map((r) => r.w), W0 = ws.reduce((a, b) => Math.min(a, b)), W1 = ws.reduce((a, b) => Math.max(a, b)), weeks = [];
for (let t = W0; t <= W1; t += 7 * DAY) weeks.push(t);
$('ev-weeks').innerHTML = weeks.map((t) => `<button type="button" data-w="${t}" class="${t + 6 * DAY < today ? 'past' : t <= today ? 'now' : ''}"><i></i></button>`).join('');
$('ev-months').innerHTML = weeks.map((t, i) => { const m = new Date(t).getUTCMonth(); const first = i === 0 || new Date(weeks[i - 1]).getUTCMonth() !== m, room = i > 0 || [1, 2].every((k) => new Date(weeks[k] ?? t).getUTCMonth() === m); return `<span>${first && room ? MON[m] : ''}</span>`; }).join('');
$('ev-weeks').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.w = S.w === +b.dataset.w ? 0 : +b.dataset.w; S.p = 1; if (S.w) S.v = 'all'; draw(); });

/* --- tabs and pages ---------------------------------------------------- */
const tabs = $('ev-tabs'), pager = $('ev-pager');
tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.v = b.dataset.v; S.p = 1; draw(); } });
tabs.addEventListener('keydown', (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const a = [...tabs.querySelectorAll('button')], b = a[(a.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : a.length - 1)) % a.length]; b.focus(); b.click(); });
pager.addEventListener('click', (e) => { const g = e.target.closest('button')?.dataset.go; if (!g) return; S.p = { first: 1, prev: S.p - 1, next: S.p + 1, last: 1e6 }[g]; draw(); $('ev-bar').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); });

const span = (r) => { if (!r.a) return ['Date', 'to come']; const a = ms(r.a), b = ms(r.b ?? r.a), x = new Date(a), y = new Date(b);
  const n = Math.round((b - a) / DAY) + 1, yr = x.getUTCFullYear();
  return [(b === a ? dm(a) : x.getUTCMonth() === y.getUTCMonth() ? `${x.getUTCDate()}&ndash;${dm(b)}` : `${dm(a)} &ndash; ${dm(b)}`) + (yr === new Date(today).getUTCFullYear() ? '' : ` ${yr}`), `${r.wk == null ? '' : `Week ${r.wk}, `}${n} day${n === 1 ? '' : 's'}`]; };
const state = (r) => { if (r.v === 'live') return '<b class="live">Live now</b>'; if (r.v === 'completed') return 'Finished'; const d = Math.round((ms(r.a) - today) / DAY); return d === 1 ? '<b>Tomorrow</b>' : d < 15 ? `<b>In ${d} days</b>` : `In ${Math.round(d / 7)} weeks`; };

const center = () => { const c = tabs.querySelector('[aria-selected="true"]'); tabs.scrollLeft = c.offsetLeft - (tabs.clientWidth - c.offsetWidth) / 2; };
document.fonts?.ready.then(() => center());
function draw() {
  const base = D.rows.filter((r) => scope(r));
  if (!S.v || !TITLE[S.v]) S.v = ['live', 'upcoming', 'completed'].find((v) => base.some((r) => r.v === v)) ?? 'all';
  const here = S.w ? base.filter((r) => r.w === S.w) : base;
  for (const b of tabs.querySelectorAll('button')) { const on = b.dataset.v === S.v; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; const n = here.filter((r) => inTab(r, b.dataset.v)).length; b.firstChild.textContent = n0(n); b.classList.toggle('none', !n); }
  center();
  say(); tellFav();
  const list = here.filter((r) => inTab(r, S.v)), RANK = { live: 0, upcoming: 1, completed: 2 };
  // Live first, then what comes next, then the latest results; one picked week simply runs in date order.
  list.sort((x, y) => (S.w ? 0 : RANK[x.v] - RANK[y.v]) || (!S.w && x.v === 'completed' ? -1 : 1) * (x.a ?? '9').localeCompare(y.a ?? '9') || x.n.localeCompare(y.n));
  const pages = Math.max(1, Math.ceil(list.length / PER)); S.p = Math.max(1, Math.min(pages, S.p));
  lists();

  const per = new Map(); for (const r of base) per.set(r.w, (per.get(r.w) ?? 0) + 1);
  const peak = Math.max(1, ...per.values());
  for (const b of $('ev-weeks').children) { const t = +b.dataset.w, n = per.get(t) ?? 0; b.firstChild.style.transform = `scaleY(${n ? Math.max(0.03, n / peak) : 0})`; b.setAttribute('aria-pressed', String(S.w === t)); b.disabled = !n && S.w !== t;
    b.dataset.tip = `${dm(t)} – ${dm(t + 6 * DAY)}: ${n0(n)} event${n === 1 ? '' : 's'}`; b.setAttribute('aria-label', b.dataset.tip); }

  $('ev-h').textContent = TITLE[S.v] + (S.w ? `, ${dm(S.w)} – ${dm(S.w + 6 * DAY)}` : '');
  $('ev-n').textContent = list.length ? `${S.w ? `${dm(S.w)} – ${dm(S.w + 6 * DAY)}: ` : ''}${n0((S.p - 1) * PER + 1)}–${n0(Math.min(list.length, S.p * PER))} of ${n0(list.length)}` : '';
  $('ev-clear').hidden = !(S.co || S.s || types || S.q || S.w || S.f);
  $('ev-rows').innerHTML = list.slice((S.p - 1) * PER, S.p * PER).map((r) => { const [d, y] = span(r); return `
    <div class="ev-r">${star('event', r.k, r.n)}
      <span class="ev-d"><b>${d}</b><small>${y}</small></span>
      <span class="ev-e"><a href="/en/${D.season}/events/${encodeURIComponent(r.k)}"><b title="${at(r.n)}">${at(r.n)}</b></a><small>${at(r.k)}</small></span>
      <span class="ev-t">${badge(r)}</span>
      <span class="ev-g">${r.lv ? `<span class="lvl l${r.lv}" title="Field level ${r.lv} of 10${r.pr ? ', early: most teams have no npOPR yet' : ''}">${r.lv}</span>` : '<span class="lvl no" title="No results yet">&ndash;</span>'}</span>
      <span class="ev-l">${r.c ? `<img src="/flags/${r.c}-80.png" alt="${at(NAME[r.co] ?? r.co)}" width="20" height="14" loading="lazy">` : ''}<span>${at([r.ci, r.s && r.s !== r.ci ? r.s : null].filter(Boolean).join(', ') || r.co)}</span></span>
      <span class="ev-c" data-k="${at(r.k)}">${size.has(r.k) ? n0(size.get(r.k)) : ''}</span>
      <span class="ev-s">${state(r)}</span></div>`; }).join('') || `<p class="ev-none">${S.v === 'live' && !S.w ? 'No event is being played today.' : S.f && !fav.event.size ? 'No favourite events yet. Press the star next to an event to keep it here.' : 'No events match these filters.'}</p>`;
  paint(); sizes(list.slice((S.p - 1) * PER, S.p * PER));
  if (window.gsap && !calm) window.gsap.fromTo('#ev-rows .ev-r', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', stagger: 0.012, clearProps: 'transform,opacity' });
  pager.hidden = pages < 2; $('ev-pg').textContent = S.p; $('ev-pgs').textContent = pages;
  for (const b of pager.querySelectorAll('button')) b.disabled = /first|prev/.test(b.dataset.go) ? S.p === 1 : S.p === pages;

  const u = new URLSearchParams({ concept: '' }); for (const [k, v] of [['tab', S.v], ['country', S.co], ['state', S.s], ['type', types ? [...types].join('|') : ''], ['fav', S.f ? 1 : ''], ['q', S.q], ['week', S.w]]) if (v) u.set(k, v);
  history.replaceState(null, '', `?${u}`.replace('concept=', 'concept'));
}
draw();
