/* Events page: tabs by state, then one plain list, week under week.
 * The whole season is in the page, so every filter answers at once. */
import { fav, paint, star } from './fav.js';
const D = JSON.parse(document.getElementById('ev-data').textContent), PER = 50, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id), at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), n0 = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = 864e5;
const ms = (iso) => Date.parse(iso + 'T00:00:00Z'), now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const monday = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
const dm = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const week = (t) => { const a = new Date(t), b = new Date(t + 6 * DAY); return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}&ndash;${dm(t + 6 * DAY)}` : `${dm(t)} &ndash; ${dm(t + 6 * DAY)}`; };
const NAME = matchMedia('(max-width: 700px)').matches ? { 'United Arab Emirates': 'UAE', 'United Kingdom': 'UK' } : { USA: 'United States' }; // phones keep the short form
for (const r of D.rows) r.w = r.a ? monday(ms(r.a)) : null;
// Place among all events of the season; those where most teams have no npOPR yet stay out.
D.rows.filter((r) => r.av && !r.pr && r.g !== 'social').sort((a, b) => b.av - a.av).forEach((r, i) => { r.rk = i + 1; });

const TABS = { live: (r) => r.v === 'live', next: (r) => r.v === 'upcoming', done: (r) => r.v === 'completed', top: (r) => r.rk, ch: (r) => r.ch, all: () => true };
const url = new URLSearchParams(location.search), first = ['live', 'next', 'done'].find((k) => D.rows.some((r) => r.g !== 'social' && TABS[k](r))) ?? 'all';
const S = { tab: TABS[url.get('tab')] ? url.get('tab') : first, co: url.get('country') ?? '', s: url.get('state') ?? '', f: url.has('fav'), q: url.get('q') ?? '', w: +(url.get('week') ?? 0) || 0, p: 1 };
// Kickoffs, demos and sign-ups are not competitions: off until someone asks for them.
let types = url.get('type') ? new Set(url.get('type').split('|')) : null;
const social = (r) => r.g === 'social', typed = (r) => (types ? types.has(r.t) : !social(r));
const scope = (r, no) => (no === 'tab' || TABS[S.tab](r)) && (no === 'tab' || no === 'w' || !S.w || r.w === S.w) && (!S.f || fav.event.has(r.k)) && (no === 'co' || !S.co || r.co === S.co) && (no === 's' || !S.s || r.s === S.s) && (no === 't' || typed(r))
  && (!S.q || `${r.n} ${r.k} ${r.ci}`.toLowerCase().includes(S.q.toLowerCase()));

/* --- filters ---------------------------------------------------------- */
const FLAG = new Map(D.rows.filter((r) => r.co && r.c).map((r) => [r.co, r.c]));
const tally = (k, no) => { const m = new Map(); for (const r of D.rows) if (r[k] && scope(r, no)) m.set(r[k], (m.get(r[k]) ?? 0) + 1); return m; };
const fill = (id, all, k, by = (a, b) => b[1] - a[1]) => {
  $(id).innerHTML = `<option value="">${all}</option>` + [...tally(k, k)].sort(by).map(([v, n]) => `<option value="${at(v)}"${v === S[k] ? ' selected' : ''}>${at(NAME[v] ?? v)} (${n0(n)})</option>`).join('');
};
const dd = {};
const lists = () => {
  fill('ev-co', 'All countries', 'co'); fill('ev-st', 'All', 's', (a, b) => a[0].localeCompare(b[0])); $('ev-st').closest('.fsel').hidden = !S.co || $('ev-st').options.length < 3;
  dd.co ??= window.ftcDD($('ev-co'), (v) => (!v ? 'globe' : FLAG.get(v) ? `/flags/${FLAG.get(v).toLowerCase()}-80.png` : ''));
  dd.st ??= window.ftcDD($('ev-st'), (v) => (v && S.co === 'USA' ? `/flags/us-${v.toLowerCase()}-80.png` : ''));
  const per = new Map(); for (const r of D.rows) if (r.w && scope(r, 'w')) per.set(r.w, (per.get(r.w) ?? 0) + 1);
  if (S.w && !per.has(S.w)) per.set(S.w, 0);
  $('ev-w').innerHTML = `<option value="0">All weeks</option>` + [...per].sort((a, b) => (S.tab === 'done' ? b[0] - a[0] : a[0] - b[0])).map(([t, n]) => `<option value="${t}"${t === S.w ? ' selected' : ''}>${week(t)} (${n0(n)})</option>`).join('');
  dd.w ??= window.ftcDD($('ev-w'), () => '');
  dd.co.sync(); dd.st.sync(); dd.w.sync();
};
for (const [id, k] of [['ev-co', 'co'], ['ev-st', 's'], ['ev-w', 'w']]) $(id).addEventListener('change', (e) => { S[k] = k === 'w' ? +e.target.value : e.target.value; if (k === 'co') S.s = ''; S.p = 1; draw(); });
$('ev-q').value = S.q; $('ev-q').addEventListener('input', (e) => { S.q = e.target.value.trim(); if (S.q) S.tab = 'all'; S.p = 1; draw(); });
$('ev-clear').addEventListener('click', () => { Object.assign(S, { co: '', s: '', q: '', w: 0, f: false, p: 1 }); types = null; $('ev-q').value = ''; draw(); });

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

/* --- tabs and favourites ------------------------------------------------ */
const tabs = [...$('ev-tabs').querySelectorAll('button')], go = (b) => { S.tab = b.dataset.t; S.w = 0; S.p = 1; draw(); };
$('ev-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b); });
$('ev-tabs').addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; const b = tabs[(tabs.indexOf(document.activeElement) + d + tabs.length) % tabs.length]; go(b); b.focus(); });
$('ev-fv').addEventListener('click', () => { S.f = !S.f; if (S.f) S.tab = 'all'; S.p = 1; draw(); });
document.addEventListener('fav', () => { if (S.f) draw(); else tellFav(); });
const tellFav = () => { $('ev-fv').setAttribute('aria-pressed', String(S.f)); $('ev-fv').querySelector('b').textContent = D.rows.filter((r) => fav.event.has(r.k)).length; };

/* --- who won: the winning alliance from FIRST's awards; a league meet has none, so it shows its best robot --- */
const won = new Map(), face = (t) => `<img src="${t.g ? `/team-logos/s/${t.n}.webp` : `/api/avatar/${t.n}`}" alt="" width="32" height="32" loading="lazy">`;
const line = (l, m, how) => `<span>${l.map(face).join('')}<b>${m}</b><small>${how}</small></span>`;
const result = (r) => { const w = won.get(r.k); return w?.length ? line(w, w.slice(0, 2).map((t) => at(t.m)).join(', ') + (w.length > 2 ? ` +${w.length - 2}` : ''), 'won') : r.b1 ? line([r.b1], at(r.b1.m), 'best robot') : ''; };
const winners = (list) => { const need = list.filter((r) => r.v === 'completed' && r.x !== 'LM' && !social(r) && !won.has(r.k)).map((r) => r.k); if (!need.length) return;
  for (let i = 0; i < need.length; i += 20) fetch(`/api/concept/${D.season}/winners?codes=${need.slice(i, i + 20).map(encodeURIComponent).join(',')}`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => {
    for (const [k, w] of Object.entries(j)) { won.set(k, w); const c = document.querySelector(`.ei-w[data-k="${CSS.escape(k)}"]`), r = D.rows.find((x) => x.k === k); if (c && w.length) c.innerHTML = result(r); } }).catch(() => {}); };

/* --- on the field now: up to two events with their last scored match, saved ones first --- */
const live = D.rows.filter((r) => r.v === 'live' && !social(r)), box = $('ev-live');
const side = (m, c) => { const o = c === 'red' ? 'blue' : 'red'; return `<p class="${c}${m[c].total > m[o].total ? ' win' : ''}"><b>${m[c].total}</b><span>${m.participants.filter((t) => t.alliance === c).map((t) => `<i><em>${t.teamNumber}</em> ${at(t.teamName)}</i>`).join('')}</span></p>`; };
const field = (e) => { const all = e.matches, done = all.filter((m) => m.played && m.red && m.blue), m = done.at(-1), next = all.find((x) => !x.played);
  return m ? `<small>${at(m.label.replace(/^.*Bracket\s+Round \d+ Match /, 'Playoff match '))}, ${done.length} of ${all.length}<span class="lg"> matches</span> played</small>${side(m, 'red')}${side(m, 'blue')}` : `<small>${next?.scheduledAt ? `First match at ${next.scheduledAt.slice(11, 16)} local time` : 'No scores yet'}</small>`; };
const showLive = () => { if (!live.length) return; const pickd = [...live].sort((a, b) => fav.event.has(b.k) - fav.event.has(a.k) || 'ghml'.indexOf(a.o) - 'ghml'.indexOf(b.o)).slice(0, 2);
  box.hidden = false; box.innerHTML = `<div class="lv-h"><h2>Today</h2>${live.length > 2 ? `<button type="button" id="lv-all">All ${live.length}</button>` : ''}</div><div class="lv">${pickd.map((r) => `<a href="/en/${D.season}/events/${encodeURIComponent(r.k)}" data-k="${at(r.k)}"><b class="lv-n">${at(r.n)}</b><span class="er-l">${place(r)}</span><div><small>Loading the last match&hellip;</small></div></a>`).join('')}</div>`;
  $('lv-all')?.addEventListener('click', () => { S.tab = 'live'; S.p = 1; draw(); $('ev-f').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
  const ask = () => { for (const a of box.querySelectorAll('.lv a')) fetch(`/api/events/${D.season}/${encodeURIComponent(a.dataset.k)}`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((e) => { const h = field(e), d = a.querySelector('div'); d.style.minHeight = h.includes('<p') ? '' : 0; if (d.innerHTML !== h) d.innerHTML = h; }).catch(() => { const s = a.querySelector('div small'); if (/Loading/.test(s?.textContent)) s.textContent = 'The score is not loading. Open the event for more.'; }); };
  ask(); setInterval(() => { if (!document.hidden) ask(); }, 60000); };
const place = (r) => `${r.c ? `<img src="/flags/${r.c.toLowerCase()}-80.png" alt="${at(NAME[r.co] ?? r.co)}" width="22" height="15" loading="lazy">` : ''}<span>${at([r.ci, r.s && r.s !== r.ci ? r.s : null].filter(Boolean).join(', ') || r.co)}</span>`;

/* --- how many teams are signed up: FIRST answers event by event, so only the rows on screen are asked --- */
const ahead = new Map(), EARLY = ', by the teams signed up so far', lvl = (n, why = '') => n ? `<i class="lvl l${n}" title="Level ${n} of 10${why}">${n}</i>` : '<i class="lvl l0" title="No level yet: too few teams here have an npOPR" aria-label="No level yet">\u2013</i>';
const signed = new Map(), teams = (list) => { const need = list.filter((r) => !r.tm && !signed.has(r.k)).map((r) => r.k);
  for (let i = 0; i < need.length; i += 20) fetch(`/api/event-teams/${D.season}?codes=${need.slice(i, i + 20).map(encodeURIComponent).join(',')}`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => {
    for (const [k, [n, lv]] of Object.entries(j)) { signed.set(k, n); ahead.set(k, lv); const c = document.querySelector(`.ei-t[data-k="${CSS.escape(k)}"]`); if (c) { c.textContent = n || '\u2013'; c.nextElementSibling.innerHTML = lvl(lv, EARLY); } } none(); }).catch(none); };
// FIRST gave no team list for these: a dash, because 0 would say nobody signed up.
const none = () => { for (const c of document.querySelectorAll('.ei-t .wt')) { c.parentElement.title = 'FIRST has not sent the team list'; c.replaceWith('\u2013'); } };

/* --- the list: week under week ------------------------------------------ */
const pager = $('ev-pager'), WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
pager.addEventListener('click', (e) => { const g = e.target.closest('button')?.dataset.go; if (!g) return; S.p = { first: 1, prev: S.p - 1, next: S.p + 1, last: 1e6 }[g]; draw(); $('ev-f').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); });
const when = (r) => { if (!r.a) return '<b>To come</b>'; const a = ms(r.a), b = ms(r.b ?? r.a), A = new Date(a);
  return `<b>${a === b ? dm(a) : A.getUTCMonth() === new Date(b).getUTCMonth() ? `${A.getUTCDate()}&ndash;${dm(b)}` : `${dm(a)} &ndash; ${dm(b)}`}</b><span>${r.v === 'live' ? '<i class="on">Today</i>' : a === today ? 'Today' : a === today + DAY ? 'Tomorrow' : WD[A.getUTCDay()]}</span>`; };
const item = (r) => { const n = r.tm || (signed.get(r.k) ?? null), top = S.tab === 'top'; return `<div class="ei"><div class="ei-d">${top ? `<b class="ei-rk${r.rk < 4 ? ` pl${r.rk}` : ''}">${n0(r.rk)}</b>` : when(r)}</div><div class="ei-y">${badge(r)}</div>
  <div class="ei-n"><a href="/en/${D.season}/events/${encodeURIComponent(r.k)}">${at(r.n)}</a><small>${place(r)}${top ? `<span>${dm(ms(r.a))}</span>` : r.st && r.v !== 'completed' ? '<span class="ei-st">Stream</span>' : ''}</small></div>
  <div class="ei-t" data-k="${at(r.k)}">${n === 0 ? '\u2013' : n ?? '<i class="wt" aria-label="Loading"></i>'}</div><div class="ei-l">${r.lv ? lvl(r.lv, r.pr ? '. Early: most teams have no npOPR yet' : '') : lvl(ahead.get(r.k), EARLY)}${top ? `<b>${r.av.toFixed(1)}</b>` : ''}</div>
  <div class="ei-w" data-k="${at(r.k)}">${r.v === 'completed' ? result(r) : ''}</div>${star('event', r.k, r.n)}</div>`; };
const EMPTY = { live: 'No event is played today.', next: 'No events ahead match these filters.', top: 'No ranked events match these filters.', done: 'No finished events match these filters.', ch: 'No championships match these filters.', all: 'No events match these filters.' };

const LEGEND = $('ev-lg').textContent;
function draw() {
  say(); tellFav(); lists();
  for (const b of tabs) { const on = b.dataset.t === S.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.querySelector('b').textContent = n0(D.rows.filter((r) => scope(r, 'tab') && TABS[b.dataset.t](r)).length); }
  // Finished runs from the latest back, everything else from the nearest on. A day opens with its biggest events.
  const rank = S.tab === 'top', back = S.tab === 'done' ? -1 : 1, TOP = 'ghml', list = D.rows.filter((r) => scope(r)).sort((x, y) => (rank ? x.rk - y.rk : 0) || back * ((x.w ?? 9e15) - (y.w ?? 9e15)) || back * (x.a ?? '9').localeCompare(y.a ?? '9') || TOP.indexOf(x.o) - TOP.indexOf(y.o) || x.n.localeCompare(y.n));
  const pages = Math.max(1, Math.ceil(list.length / PER)); S.p = Math.max(1, Math.min(pages, S.p));
  $('ev-clear').hidden = !(S.co || S.s || S.w || types || S.q || S.f);
  const shown = list.slice((S.p - 1) * PER, S.p * PER), n = new Map(), by = new Map(); for (const r of list) n.set(r.w, (n.get(r.w) ?? 0) + 1); for (const r of shown) by.set(r.w, [...(by.get(r.w) ?? []), r]);
  $('ev-rows').classList.toggle('no-w', !shown.some((r) => r.v === 'completed'));
  $('ev-rows').classList.toggle('rk', rank);
  $('ev-lg').textContent = rank ? 'Strength is half the average npOPR of the three best robots, half the middle npOPR of all teams. An event needs four rated teams.' : LEGEND;
  $('ev-rows').innerHTML = shown.length ? `<div class="ei ei-h" aria-hidden="true"><span>${rank ? 'Place' : 'Date'}</span><span>Type</span><span>Event</span><span>Teams</span><span>${rank ? 'Strength' : 'Level'}</span><span class="ei-w">${rank ? 'Winner or best robot' : 'Winner'}</span></div>` + (rank ? shown.map(item).join('') : [...by].map(([w, l]) => `<section><h3>${w ? week(w) : 'Date to come'}${w === monday(today) ? '<em>This week</em>' : ''}<small>${n0(n.get(w))} event${n.get(w) === 1 ? '' : 's'}</small></h3>${l.map(item).join('')}</section>`).join(''))
    : `<p class="ev-none">${S.f && !fav.event.size ? 'No favourite events yet. Press the star next to an event to keep it here.' : EMPTY[S.tab]}</p>`;
  const per = new Map(); for (const r of list) if (r.co) per.set(r.co, { n: (per.get(r.co)?.n ?? 0) + 1, c: r.c }); window.__ground = per; dispatchEvent(new Event('ground'));
  paint(); winners(shown); teams(shown);
  // The rows on screen come in one after another, top to bottom.
  if (!calm) [...$('ev-rows').querySelectorAll('.ei:not(.ei-h)')].slice(0, 12).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: i * 25, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
  pager.hidden = pages < 2; $('ev-pg').textContent = S.p; $('ev-pgs').textContent = pages;
  for (const b of pager.querySelectorAll('button')) b.disabled = /first|prev/.test(b.dataset.go) ? S.p === 1 : S.p === pages;

  const u = new URLSearchParams(); for (const [k, v] of [['tab', S.tab === first ? '' : S.tab], ['country', S.co], ['state', S.s], ['type', types ? [...types].join('|') : ''], ['fav', S.f ? 1 : ''], ['q', S.q], ['week', S.w || '']]) if (v) u.set(k, v);
  history.replaceState(null, '', u.size ? `?${u}` : location.pathname);
}
// Reading the season and drawing the list are two steps, so a slow phone can answer a touch between them.
await new Promise((r) => setTimeout(r));
draw(); showLive();
