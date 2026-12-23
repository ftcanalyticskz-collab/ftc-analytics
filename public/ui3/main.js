/* The concept's motion layer and 3D scenes. The page is whole without it. */
import { fav, paint, star } from './fav.js';
const root = document.documentElement, page = root.dataset.page, season = root.dataset.season;
const G = window.gsap, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
if (G && window.ScrollTrigger) G.registerPlugin(window.ScrollTrigger);
const move = G && !calm;
/** A scene that cannot start (no WebGL, blocked CDN) removes itself. */
const scene = (host, run) => run().catch((e) => { console.info('scene off:', host.id, e.message); host.remove(); });

/* Links between the concept pages stay in the concept. */
const keep = (e) => {
  const a = e.target.closest?.('a[href]'); if (!a || a.classList.contains('cc-live')) return;
  const u = new URL(a.href, location.href);
  if (u.origin === location.origin && !u.searchParams.has('concept') && /^\/en\/(\d{4}\/(rating|countries|events(\/[A-Za-z0-9-]+)?|teams\/\d+)|about|legal|terms|cookies)$/.test(u.pathname)) { u.search = '?concept'; a.href = u.href; }
  // The emblem of the team you pick travels to its page.
  if (e.type === 'click' && /\/teams\/\d+$/.test(u.pathname)) { const c = $('img', a) ?? $('.crest img, .lead-crest img', a.closest('tr, article, li') ?? a); if (c) c.style.viewTransitionName = 'crest'; }
};
for (const t of ['pointerdown', 'focusin', 'click']) addEventListener(t, keep, true);

/* Phone: the sections sit under the thumb, and filters open on demand below the search. */
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const dock = document.createElement('nav'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Main');
dock.innerHTML = [['rating', 'Rating', 'M5 20v-7M12 20V4M19 20v-11'], ['events', 'Events', 'M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4'], ['countries', 'Countries', 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18']]
  .map(([k, name, d]) => `<a href="/en/${season}/${k}"${page === k || (page === 'team' && k === 'rating') || (page === 'event' && k === 'events') ? ' aria-current="page"' : ''}>${ico(d)}${name}</a>`).join('')
  + `<button type="button" aria-haspopup="dialog">${ico('M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z')}Favourites<i></i></button>`;
if (season && $('.bar-f')) {
  document.body.append(dock); root.classList.add('has-dock');
  dock.lastChild.addEventListener('click', () => $('.bar-f').click());
  document.addEventListener('fav', () => { $('i', dock).textContent = fav.team.size + fav.event.size || ''; });
  for (const f of $$('.fbar')) {
    const q = $('.fsearch', f)?.closest('.fsel'); if (!q) continue;
    q.classList.add('f-q');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'f-tg'; b.innerHTML = `${ico('M4 6h16M7 12h10M10 18h4')}Filters`;
    // A link that arrives filtered shows what it is filtered by.
    const set = (on) => { f.classList.toggle('on', on); b.setAttribute('aria-expanded', String(on)); };
    set(/[?&](country|state|type)=./.test(location.search)); b.addEventListener('click', () => set(!f.classList.contains('on'))); f.append(b);
  }
}

/* Wrapped pictures are drawn when they come on screen. */
const wio = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { wio.unobserve(e.target); import('./wrapped.js').then((m) => m.wrap(e.target)); } });
$$('.wr').forEach((el) => wio.observe(el));
const wd = $('#wr-d'); if (wd) { $('.sw-b').addEventListener('click', () => wd.showModal()); wd.addEventListener('click', (e) => { if (e.target === wd || e.target.closest('.ctd-x')) wd.close(); }); }

/* One ink bar per tab row: it slides to the chosen tab. */
for (const row of $$('.btabs, .ev-tabs, .p3-tabs')) ink(row);
function ink(row) {
  const bar = document.createElement('i'); bar.className = 'cc-ink'; row.append(bar);
  const put = () => { const b = $('[aria-selected="true"]', row); if (b) bar.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`; };
  new MutationObserver(put).observe(row, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'hidden'] });
  new ResizeObserver(put).observe(row); put(); document.fonts?.ready.then(put);
}

/* Tabs with panels: the event page, and qualification / playoffs / recap inside a team's event. */
for (const row of $$('.ev-tabs:not(#ev-tabs)')) {
  const all = $$('button', row), go = (b, focus) => { for (const x of all) { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.dataset.p).hidden = !on; } if (focus) b.focus(); };
  row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b); });
  row.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) go(all[(all.indexOf(document.activeElement) + d + all.length) % all.length], true); });
}

if (page === 'rating') {
  /* "ranked." starts in alphabetical order and sorts itself into the word. */
  const acc = $('h1 .acc');
  if (move && acc) {
    const word = acc.textContent; acc.closest('h1').setAttribute('aria-label', 'Every FTC team, ranked.');
    acc.innerHTML = [...word].map((c) => `<span style="display:inline-block">${c}</span>`).join('');
    const el = [...acc.children], x = el.map((e) => e.offsetLeft), abc = el.map((_, i) => i).sort((a, b) => word[a].localeCompare(word[b]));
    let at = 0; const from = []; for (const i of abc) { from[i] = at - x[i]; at += el[i].offsetWidth; }
    G.fromTo(el, { x: (i) => from[i] }, { x: 0, duration: 0.9, delay: 0.55, ease: 'expo.inOut', stagger: 0.045, clearProps: 'transform' });
  }

  const D = JSON.parse($('#data').textContent), host = $('#hero3');
  if (host && D.countries?.length) scene(host, async () => (await import('./flag-map.js')).worldGround(host, D.countries.filter((c) => c.c), D.latest.map((e) => e.c).filter(Boolean)));

  /* Table: teams that stay on the page travel to their new row. */
  const rows = $('#rows'); let was = new Map();
  const key = (tr) => $('a.nm', tr)?.getAttribute('href').split('?')[0];
  const flip = () => {
    const now = new Map($$('tr[data-row]', rows).map((tr) => [key(tr), tr]));
    if (move && was.size) now.forEach((tr, k) => {
      const old = was.get(k), y = tr.offsetTop;
      if (old == null) G.fromTo(tr, { opacity: 0 }, { opacity: 1, duration: 0.35, clearProps: 'opacity' });
      else if (old !== y) G.fromTo(tr, { y: old - y }, { y: 0, duration: 0.55, ease: 'power3.inOut', clearProps: 'transform' });
    });
    was = new Map([...now].map(([k, tr]) => [k, tr.offsetTop]));
  };
  const stars = () => { for (const c of $$('.team-cell', rows)) if (!$('.star', c)) { const a = $('a.nm', c), n = a?.getAttribute('href').match(/teams\/(\d+)/)?.[1]; if (n) c.insertAdjacentHTML('beforeend', star('team', n, a.textContent)); } paint(); };
  if (rows) { new MutationObserver(() => { flip(); stars(); }).observe(rows, { childList: true }); flip(); stars(); }

  /* Scoreboard: red comes from its side, blue from its own. */
  const ms = $('#ms');
  const board = () => {
    if (!move || !ms.offsetParent) return;
    const t = { duration: 0.5, ease: 'power3.out', stagger: 0.035 };
    G.fromTo($$('.cm-al.red', ms), { x: -24, opacity: 0 }, { ...t, x: 0, opacity: 1, clearProps: 'transform,opacity' });
    G.fromTo($$('.cm-al.blue', ms), { x: 24, opacity: 0 }, { ...t, x: 0, opacity: 1, clearProps: 'transform,opacity' });
    G.fromTo($$('.cm-sc', ms), { scale: 0.82, opacity: 0 }, { ...t, scale: 1, opacity: 1, delay: 0.12, clearProps: 'transform,opacity' });
  };
  if (ms) new MutationObserver(board).observe(ms, { childList: true });

  /* Panels arrive from the side of the tab that was picked. */
  const tabs = $('#board-tabs'); let at = $$('button', tabs).findIndex((b) => b.getAttribute('aria-selected') === 'true');
  tabs?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]'); if (!b) return;
    const i = $$('button', tabs).indexOf(b), dir = Math.sign(i - at); at = i; if (!dir || !move) return;
    G.fromTo($('#p-' + b.dataset.tab), { x: dir * 32, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: 'power3.out', clearProps: 'transform,opacity' });
    if (b.dataset.tab === 'matches') board();
  });

  /* Records podium. */
  const recs = $('#recs');
  if (recs) {
    const KEY = [['np', 'Best robot', 1, 'npOPR'], ['mx', 'High score', 0, 'points, no fouls'], ['uw', 'Win streak', 0, 'wins at one event'], ['ba', 'Autonomous', 1, 'OPR at one event'], ['te', 'TeleOp', 1, 'OPR at the best event'], ['bv', 'Best average', 1, 'points at one event']];
    recs.insertAdjacentHTML('beforebegin', `<div class="p3-tabs" role="tablist" aria-label="Record">${KEY.map((k, i) => `<button type="button" role="tab" aria-selected="${!i}" data-i="${i}">${k[1]}</button>`).join('')}</div><p class="p3-u"></p><div class="p3" id="p3"></div>`);
    const bar = $('.p3-tabs'), host = $('#p3'), unit = $('.p3-u'); let cur = 0, api = null; ink(bar);
    const list = () => { const [k, , dp] = KEY[cur]; return { dp, list: [...(window.__rec?.rows ?? [])].filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 10).map((r) => ({ n: r.n, m: r.m, g: r.lg, v: r[k], href: `/en/${season}/teams/${r.n}` })) }; };
    const show = () => { unit.textContent = `Leading teams, ${KEY[cur][3]}`; if (window.__rec?.full) api?.show(list()); };
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur = +b.dataset.i; $$('button', bar).forEach((x) => x.setAttribute('aria-selected', String(x === b))); show(); });
    addEventListener('cc:rec', show); show();
    scene(host, async () => { api = await (await import('./podium.js')).podium(host, (n, ext) => (ext ? `/team-logos/${n}.${ext}` : `/api/avatar/${n}`)); show(); }).then(() => { if (!host.isConnected) { bar.remove(); unit.remove(); } });
  }
}

if (page === 'team') {
  const crest = $('.tp-crest img'), tiny = () => crest.parentElement.classList.toggle('tiny', crest.naturalWidth > 0 && crest.naturalWidth < 72);
  if (crest) { if (crest.complete) tiny(); else crest.addEventListener('load', tiny); }
  const ground = $('#tp-map');
  if (ground) scene(ground, async () => (await import('./flag-map.js')).countryGround(ground, ground.dataset.co, ground.dataset.c));
}

/* Team page: awards by kind, and two teams side by side. */
if (page === 'team') {
  const aw = $('#aw-sec');
  if (aw) {
    const more = $('.aw-more', aw); let open = !more, kind = '';
    const draw = () => {
      for (const y of $$('.aw-s', aw)) {
        for (const li of $$('li', y)) { let any = false; for (const a of $$('[data-k]', li)) { a.hidden = !!kind && a.dataset.k !== kind; any ||= !a.hidden; } li.hidden = !any; }
        y.hidden = $$('li', y).every((li) => li.hidden) || (!open && !kind && 'more' in y.dataset);
      }
      if (more) more.hidden = open || !!kind;
      for (const b of $$('.aw-k button', aw)) b.setAttribute('aria-pressed', String(b.dataset.k === kind));
    };
    aw.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b === more) open = true; else kind = b.dataset.k; draw(); });
  }
  const vs = $('#vs-sec');
  if (vs) fetch(`/api/concept/${season}/teams`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((all) => {
    const me = all.find((t) => t.n === +vs.dataset.n), q = $('#vs-q'), out = $('.vs', vs), list = $('#vs-l'); if (!me) return;
    const esc = (v) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), logo = (t) => (t.lg ? `/team-logos/${t.n}.${t.lg}` : `/api/avatar/${t.n}`);
    const who = (t, c) => `<a class="vs-t ${c}" href="/en/${season}/teams/${t.n}"><img src="${logo(t)}" alt="" width="40" height="40"><span><b>${esc(t.m)}</b><em>#${t.r} in the world</em></span></a>`;
    const show = (o) => {
      const wr = (t) => { const g = t.w + t.l + t.t; return g ? Math.round(t.w / g * 100) : null; };
      const F = [['npOPR', 'np'], ['Autonomous', 'au'], ['TeleOp', 'te'], ['Endgame', 'en'], ['Best match', 'mx'], ['Average', 'avg'], ['Qual win rate', wr, '%']];
      out.innerHTML = `<div class="vs-h">${who(me, 'l')}${who(o, 'r')}</div>` + F.map(([n, k, u = '']) => { const a = typeof k === 'string' ? me[k] : k(me), b = typeof k === 'string' ? o[k] : k(o), m = Math.max(a ?? 0, b ?? 0, 0.1), v = (x) => (x == null ? '&ndash;' : x + u);
        return `<div class="cs-r"><b class="${a > b ? 'w' : ''}">${v(a)}</b><i class="me" style="--w:${Math.max(0, a ?? 0) / m}"></i><span>${n}</span><i class="ot" style="--w:${Math.max(0, b ?? 0) / m}"></i><b class="${b > a ? 'w' : ''}">${v(b)}</b></div>`; }).join('');
      if (move) G.from($$('.cs-r i', out), { scaleX: 0, duration: 0.5, ease: 'expo.out', stagger: 0.02 });
    };
    const find = (t) => all.filter((x) => x !== me && (String(x.n).startsWith(t) || x.m.toLowerCase().includes(t)));
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase(); if (t.length < 2) return; const num = t.match(/^(\d+)( |$)/)?.[1], hit = all.find((x) => x !== me && String(x.n) === num);
      if (hit) { show(hit); return; } list.innerHTML = find(t).slice(0, 12).map((x) => `<option value="${x.n} ${esc(x.m)}">`).join('');
    });
    q.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const f = find(q.value.trim().toLowerCase())[0]; if (f) show(f); });
    show(all[me.r === 1 ? 1 : me.r - 2]); vs.hidden = false;
  }).catch(() => vs.remove());
}

if (page === 'countries') {
  const map = $('.wmap');
  if (map) {
    const rows = $$('.cy').map((d) => ({ i: +d.dataset.i, name: $('.cy-n', d).textContent, n: +$('.cy-v b', d).textContent.replace(/,/g, ''), c: $('.cy-f img', d)?.getAttribute('src').match(/flags\/(\w+)-/)?.[1] ?? null }));
    // Flat map: each country is cut out of its own flag. The site has its own tooltip, so the browser's goes.
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); map.prepend(defs);
    import('./flag-map.js').then(({ flagged }) => { for (const r of rows) {
      const p = $(`path[data-i="${r.i}"]`, map); if (!p || !r.c) continue;
      const [main, ...far] = flagged(defs, p.getAttribute('d'), r.c); p.style.fill = main.getAttribute('fill');
      $('title', p)?.remove(); p.setAttribute('aria-label', `${r.name}: ${r.n} teams`);
      for (const f of far) { f.style.cssText = 'pointer-events:none'; p.after(f); }
    }
    // Countries light up from the most teams to the fewest.
    if (move) G.from(rows.map((r) => $(`path[data-i="${r.i}"]`, map)).filter(Boolean), { opacity: 0, duration: 0.6, stagger: 0.05, ease: 'power2.out', clearProps: 'opacity' });
    });
  }
}
