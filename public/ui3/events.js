/* Events page: the whole season is in the page, so every filter answers at once. */
const D = JSON.parse(document.getElementById('ev-data').textContent), PER = 20, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id), at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), n0 = (n) => n.toLocaleString('en-US');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = 864e5;
const ms = (iso) => Date.parse(iso + 'T00:00:00Z'), today = ms(new Date().toISOString().slice(0, 10));
const monday = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
const dm = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const NAME = { USA: 'United States' }, TITLE = { all: 'All events', completed: 'Finished events', live: 'Live now', upcoming: 'Upcoming events', ch: 'Championships' };
for (const r of D.rows) r.w = r.a ? monday(ms(r.a)) : null;

const url = new URLSearchParams(location.search), S = { v: url.get('tab') ?? '', co: url.get('country') ?? '', s: url.get('state') ?? '', t: url.get('type') ?? '', q: url.get('q') ?? '', w: +url.get('week') || 0, p: 1 };
const scope = (r, no) => (no === 'co' || !S.co || r.co === S.co) && (no === 's' || !S.s || r.s === S.s) && (no === 't' || !S.t || r.t === S.t)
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
  fill('ev-co', 'All countries', 'co'); fill('ev-ty', 'All types', 't'); fill('ev-st', 'All', 's', (a, b) => a[0].localeCompare(b[0])); $('ev-st').disabled = !S.co;
  dd.co ??= window.ftcDD($('ev-co'), (v) => (!v ? 'globe' : FLAG.get(v) ? `/flags/${FLAG.get(v)}-80.png` : ''));
  dd.st ??= window.ftcDD($('ev-st'), (v) => (v && S.co === 'USA' ? `/flags/us-${v.toLowerCase()}-80.png` : ''));
  dd.ty ??= window.ftcDD($('ev-ty'), () => '');
  dd.co.sync(); dd.st.sync(); dd.ty.sync();
};
$('ev-season').addEventListener('change', (e) => { location.href = `/en/${e.target.value}/events?concept`; });
for (const [id, k] of [['ev-co', 'co'], ['ev-st', 's'], ['ev-ty', 't']]) $(id).addEventListener('change', (e) => { S[k] = e.target.value; if (k === 'co') S.s = ''; S.p = 1; draw(); });
$('ev-q').value = S.q; $('ev-q').addEventListener('input', (e) => { S.q = e.target.value.trim(); S.p = 1; draw(); });
$('ev-clear').addEventListener('click', () => { Object.assign(S, { co: '', s: '', t: '', q: '', w: 0, p: 1 }); $('ev-q').value = ''; draw(); });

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
  const wd = (d) => d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  return [b === a ? dm(a) : x.getUTCMonth() === y.getUTCMonth() ? `${x.getUTCDate()}&ndash;${dm(b)}` : `${dm(a)} &ndash; ${dm(b)}`, `${b === a ? wd(x) : `${wd(x)}&ndash;${wd(y)}`}${x.getUTCFullYear() === new Date(today).getUTCFullYear() ? '' : `, ${x.getUTCFullYear()}`}`]; };
const state = (r) => { if (r.v === 'live') return '<b class="live">Live now</b>'; if (r.v === 'completed') return 'Finished'; const d = Math.round((ms(r.a) - today) / DAY); return d === 1 ? '<b>Tomorrow</b>' : d < 15 ? `<b>In ${d} days</b>` : `In ${Math.round(d / 7)} weeks`; };

const center = () => { const c = tabs.querySelector('[aria-selected="true"]'); tabs.scrollLeft = c.offsetLeft - (tabs.clientWidth - c.offsetWidth) / 2; };
document.fonts?.ready.then(() => center());
function draw() {
  const base = D.rows.filter((r) => scope(r));
  if (!S.v || !TITLE[S.v]) S.v = ['live', 'upcoming', 'completed'].find((v) => base.some((r) => r.v === v)) ?? 'all';
  const here = S.w ? base.filter((r) => r.w === S.w) : base;
  for (const b of tabs.querySelectorAll('button')) { const on = b.dataset.v === S.v; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; const n = here.filter((r) => inTab(r, b.dataset.v)).length; b.firstChild.textContent = n0(n); b.classList.toggle('none', !n); }
  center();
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
  $('ev-clear').hidden = !(S.co || S.s || S.t || S.q || S.w);
  $('ev-rows').innerHTML = list.slice((S.p - 1) * PER, S.p * PER).map((r) => { const [d, y] = span(r); return `
    <a class="ev-r" href="/en/${D.season}/events/${encodeURIComponent(r.k)}">
      <span class="ev-d"><b>${d}</b><small>${y}</small></span>
      <span class="ev-e"><b title="${at(r.n)}">${at(r.n)}</b><small>${at(r.k)}</small></span>
      <span class="ev-t">${at(r.t)}</span>
      <span class="ev-l">${r.c ? `<img src="/flags/${r.c}-80.png" alt="${at(NAME[r.co] ?? r.co)}" width="20" height="14" loading="lazy">` : ''}<span>${at([r.ci, r.s && r.s !== r.ci ? r.s : null].filter(Boolean).join(', ') || r.co)}</span></span>
      <span class="ev-s">${state(r)}</span></a>`; }).join('') || `<p class="ev-none">${S.v === 'live' && !S.w ? 'No event is being played today.' : 'No events match these filters.'}</p>`;
  if (window.gsap && !calm) window.gsap.fromTo('#ev-rows .ev-r', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', stagger: 0.012, clearProps: 'transform,opacity' });
  pager.hidden = pages < 2; $('ev-pg').textContent = S.p; $('ev-pgs').textContent = pages;
  for (const b of pager.querySelectorAll('button')) b.disabled = /first|prev/.test(b.dataset.go) ? S.p === 1 : S.p === pages;

  const u = new URLSearchParams({ concept: '' }); for (const [k, v] of [['tab', S.v], ['country', S.co], ['state', S.s], ['type', S.t], ['q', S.q], ['week', S.w]]) if (v) u.set(k, v);
  history.replaceState(null, '', `?${u}`.replace('concept=', 'concept'));
}
draw();
