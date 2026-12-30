/* The site's motion layer and 3D scenes. The page is whole without it. */
import { fav, paint, star } from './fav.js';
const root = document.documentElement, page = root.dataset.page, season = root.dataset.season;
const G = window.gsap, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const move = G && !calm;
/** A scene that cannot start (no WebGL, blocked CDN) removes itself. */
const scene = (host, run) => run().catch((e) => { console.info('scene off:', host.id, e.message); host.remove(); });

/* The emblem of the team you pick travels to its page. */
const carry = (e) => {
  const a = e.target.closest?.('a[href]'); if (!a) return;
  const u = new URL(a.href, location.href);
  if (/\/teams\/\d+$/.test(u.pathname)) { const c = $('img', a) ?? $('.crest img, .lead-crest img', a.closest('tr, article, li') ?? a); if (c) c.style.viewTransitionName = 'crest'; }
};
addEventListener('click', carry, true);

/* Phone: the sections sit under the thumb, and filters open on demand below the search. */
const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const dock = document.createElement('nav'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Main');
dock.innerHTML = [['rating', 'Rating', 'M5 20v-7M12 20V4M19 20v-11'], ['events', 'Events', 'M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4'], ['news', 'News', 'M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h3.5'], ['countries', 'Countries', 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18']]
  .map(([k, name, d]) => `<a href="/en/${season}/${k === 'rating' ? 'rating#board' : k}"${page === k || (page === 'team' && k === 'rating') || (page === 'event' && k === 'events') ? ' aria-current="page"' : ''}>${ico(d)}<span>${name}</span></a>`).join('')
  + `<a href="/en/${season}/favourites"${page === 'favourites' ? ' aria-current="page"' : ''}>${ico('M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z')}<span>Favourites</span><i></i></a>`;
if (season && $('.tab-f')) {
  document.body.append(dock);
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

/* Touch screens: the one way back goes to the page you came from; without one, the link opens the list this page belongs to. */
$('.nv-b')?.addEventListener('click', (e) => { if (window.navigation ? window.navigation.canGoBack : document.referrer.startsWith(location.origin)) { e.preventDefault(); e.stopPropagation(); going(); history.back(); } });
{
  // Tabs stay under the header; a new tab starts from its beginning.
  const row = $('#board-tabs, .ed .ev-bar, #ev-tabs')?.closest('.btabs, .ev-bar');
  if (row) {
    row.classList.add('nv-t');
    const list = row.matches('[role="tablist"]') ? row : $('[role="tablist"]', row);
    const seen = (t) => list.scrollTo({ left: t.offsetLeft - (list.clientWidth - t.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
    row.addEventListener('click', (e) => {
      const t = e.target.closest('[role="tab"]'); if (!t || !dock.offsetHeight) return;
      seen(t);
      requestAnimationFrame(() => { let n = row.nextElementSibling; while (n && !n.offsetHeight) n = n.nextElementSibling; if (!n) return; const y = n.getBoundingClientRect().top + scrollY - row.offsetHeight - 64; if (scrollY > y) scrollTo(0, y); });
    });
  }
}

/* Phone search: a button in the header opens the field in its place, results drop from it. */
const box = $('#hfind'), field = $('#find-q');
if (box && dock.isConnected) {
  box.insertAdjacentHTML('beforeend', '<button type="button" class="q-x">Close</button>');
  const kb = () => root.style.setProperty('--kb', `${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop)}px`);
  const q = (on) => { root.classList.toggle('q-on', on); if (on) { field.focus(); kb(); } else field.blur(); };
  box.insertAdjacentHTML('beforebegin', `<button type="button" class="q-b" aria-label="Search teams and events">${ico('M11 4.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM16 16l4.5 4.5')}</button>`);
  $('.q-b').addEventListener('click', () => q(true)); $('.q-x', box).addEventListener('click', () => q(false));
  document.addEventListener('pointerdown', (e) => { if (root.classList.contains('q-on') && !box.contains(e.target)) q(false); });
  field.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q(false); if (dock.offsetHeight) $('.q-b').focus(); } });
  visualViewport?.addEventListener('resize', kb); addEventListener('pageshow', () => q(false));
}

/* Touch screens: past the title, the title moves into the header. */
{
  const h = $('main h1'), bt = $('.bt');
  if (h && bt) { bt.textContent = page === 'rating' ? 'World ranking' : h.textContent.trim().replace(/\s+/g, ' '); new IntersectionObserver(([e]) => root.classList.toggle('t-up', !e.isIntersecting && e.boundingClientRect.top < 80), { rootMargin: '-64px 0px 0px' }).observe(h); }
}

/* Back and forward, as far as this site goes. Browsers without the Navigation API get "back" only. */
const hops = $$('[data-hop]'), nav = window.navigation;
const hopState = () => { for (const b of hops) { const fwd = b.dataset.hop === '1'; b.disabled = nav ? !(fwd ? nav.canGoForward : nav.canGoBack) : fwd || !document.referrer.startsWith(location.origin); if (fwd && !nav) b.hidden = true; } };
for (const b of hops) b.addEventListener('click', () => { going(); history.go(+b.dataset.hop); });
nav?.addEventListener('currententrychange', hopState); hopState();

/* Waiting for the next page: the sight in the logo turns and a line runs under the header. Fast pages never show it. */
let goT; function going() { clearTimeout(goT); goT = setTimeout(() => root.classList.add('going'), 120); }
const come = () => { clearTimeout(goT); root.classList.remove('going'); hopState(); };
addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.hasAttribute('download')) return;
  const u = new URL(a.href, location.href); if (u.origin === location.origin && (u.pathname !== location.pathname || u.search !== location.search)) going();
});
addEventListener('pageshow', come); addEventListener('popstate', come);

/* The event's stream plays in a window over the page; nothing is asked from YouTube or Twitch before the click. */
for (const b of $$('.st-b[data-src]')) b.addEventListener('click', () => {
  const d = b.nextElementSibling, f = $('iframe', d); f.src = b.dataset.src.replace('{host}', location.hostname); d.showModal();
  d.addEventListener('close', () => f.removeAttribute('src'), { once: true });
  d.onclick = (e) => { if (e.target === d || e.target.closest('.ctd-x')) d.close(); };
});

/* A banner opens large and saves as a PNG. */
const abd = $('.abn-d');
if (abd) {
  let name = '';
  document.addEventListener('click', (e) => { const b = e.target.closest?.('.abn'); if (!b) return; name = b.dataset.name; $('.abn-v', abd).replaceChildren($('svg', b).cloneNode(true)); abd.showModal(); });
  abd.addEventListener('click', (e) => { if (e.target === abd || e.target.closest('.ctd-x')) abd.close(); });
  $('.abn-s', abd).addEventListener('click', async () => {
    // Canvas can use the font the page has loaded, a picture cannot: the drawing goes in as a picture, the words as canvas text.
    const svg = $('.abn-v svg', abd).cloneNode(true), words = $$('text', svg), K = 4, cv = document.createElement('canvas'), c = cv.getContext('2d'), img = new Image();
    words.forEach((t) => t.remove()); svg.setAttribute('width', cv.width = 300 * K); svg.setAttribute('height', cv.height = 390 * K);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await img.decode(); c.drawImage(img, 0, 0);
    const face = (t, it) => `${it ? 'italic ' : ''}600 ${t.getAttribute('font-size') * K}px Oswald, Arial, sans-serif`;
    await Promise.all([document.fonts.load('600 40px Oswald')]).catch(() => {});
    for (const t of words) {
      const runs = [...t.childNodes].map((r) => { c.font = face(t, r.nodeType === 1); return { s: r.textContent, f: c.font, w: c.measureText(r.textContent).width }; });
      let x = (300 * K - runs.reduce((a, r) => a + r.w, 0)) / 2; c.fillStyle = t.getAttribute('fill');
      for (const r of runs) { c.font = r.f; c.fillText(r.s, x, t.getAttribute('y') * K); x += r.w; }
    }
    cv.toBlob((blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
  });
}

/* Wrapped pictures are drawn when they come on screen. */
for (const b of $$('.sw-b')) {
  const wd = b.nextElementSibling?.matches('.wr-d') ? b.nextElementSibling : $$('.wr-d').find((d) => !d.closest('.et-h'));
  b.addEventListener('click', () => openCard(wd));
  wd.addEventListener('click', (e) => { if (e.target === wd || e.target.closest('.ctd-x')) wd.close(); });
}
function openCard(wd) { wd.showModal();
    // On a computer the card turns to face you.
    if (!calm && matchMedia('(hover: hover) and (min-width: 1041px)').matches) $('.ctd-card', wd).animate([{ opacity: 0, transform: 'perspective(1600px) rotateY(-38deg) scale(.94)' }, { opacity: 1, transform: 'perspective(1600px) rotateY(0) scale(1)' }], { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)' });
    import('./wrapped.js').then((m) => m.wrap($('.wr', wd)));
}
/* Region Wrapped is drawn anew on every opening: the table under it changes with the filters. */
{
  const wd = $('#p-records .wr-d');
  wd?.addEventListener('click', (e) => { if (e.target === wd || e.target.closest('.ctd-x')) wd.close(); });
  if (wd) document.addEventListener('click', (e) => { if (!e.target.closest('.reg-w')) return;
    const old = $('.wr', wd), el = old.cloneNode(true); delete el.dataset.done; el.classList.remove('ready'); el.dataset.w = JSON.stringify({ ...window.ftcRegion(), card: old.dataset.card }); $('[aria-live]', el).textContent = ''; old.replaceWith(el); openCard(wd); });
}

/* One ink bar per tab row: it slides to the chosen tab. */
for (const row of $$('.btabs, .ev-tabs, .p3-tabs')) ink(row);
function ink(row) {
  const bar = document.createElement('i'); bar.className = 'cc-ink'; row.append(bar);
  const put = () => { const b = $('[aria-selected="true"]', row); if (b) bar.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`; };
  new MutationObserver(put).observe(row, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'hidden'] });
  // The observer calls once by itself, after the browser's own layout: asking earlier costs a phone a second one.
  const ro = new ResizeObserver(put); for (const el of [row, ...$$('button', row)]) ro.observe(el);
}

document.getElementById('go-career')?.addEventListener('click', (e) => { const d = document.getElementById('career'), b = e.currentTarget; d.open = !d.open; b.setAttribute('aria-expanded', d.open); b.textContent = d.open ? 'Hide career' : 'Career'; });

/* Tabs with panels: the event page, and qualification / playoffs / recap inside a team's event. */
for (const row of $$('.ev-tabs:not(#ev-tabs), .sc-t')) {
  const all = $$('button', row), go = (b, focus) => {
    const was = all.findIndex((x) => x.ariaSelected === 'true'), side = Math.sign(all.indexOf(b) - was);
    for (const x of all) { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.dataset.p).hidden = !on; }
    // The panel comes from the side its tab is on.
    if (side && !calm) document.getElementById(b.dataset.p).animate([{ opacity: 0, transform: `translateX(${side * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
    if (focus) b.focus();
    // The tabs stay under the header: a new tab starts from its top, not from where the last one was left.
    const bar = row.closest('.ed .ev-bar'); if (bar && bar.nextElementSibling && document.getElementById(b.dataset.p).getBoundingClientRect().top < bar.getBoundingClientRect().bottom - 1) scrollBy(0, document.getElementById(b.dataset.p).getBoundingClientRect().top - bar.getBoundingClientRect().bottom);
  };
  row.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b); });
  row.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) go(all[(all.indexOf(document.activeElement) + d + all.length) % all.length], true); });
}

/* Short forms explain themselves on a tap: a phone has no hover. */
const TERM = { npOPR: 'How many points this robot adds to its alliance, without fouls.', RP: 'Ranking Points: earned in each qualification match. They decide the event ranking.', RS: 'Ranking Score: average Ranking Points per qualification match.' };
for (const el of $$('main :is(.lede, .k, th:not(.s), .cr-hd small, .ev2-l)')) {
  for (const n of [...el.childNodes]) {
    const m = n.nodeType === 3 && n.data.match(/\b(npOPR|RP|RS)\b/); if (!m) continue;
    const t = n.splitText(m.index), a = document.createElement('abbr'); t.splitText(m[0].length);
    a.className = 'term'; a.title = TERM[m[0]]; a.tabIndex = 0; a.textContent = m[0]; t.replaceWith(a);
  }
}
{
  const box = document.createElement('div'); box.className = 'tipb'; box.id = 'tipb'; box.setAttribute('role', 'tooltip'); box.hidden = true; document.body.append(box);
  let on = null;
  const off = () => { if (!on) return; on.removeAttribute('aria-describedby'); on = null; box.hidden = true; };
  const show = (a) => {
    if (on === a) return off();
    off(); on = a; box.innerHTML = '<b></b><span></span>';
    $('b', box).textContent = a.matches('.lvl') ? 'Level' : a.textContent.trim(); $('span', box).textContent = a.title;
    // A modal dialog covers the page, so the note goes inside it.
    (a.closest('dialog[open]') ?? document.body).append(box); box.hidden = false; a.setAttribute('aria-describedby', 'tipb');
    const r = a.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, foot = dock.offsetHeight;
    box.style.left = `${Math.max(12, Math.min(r.left + r.width / 2 - w / 2, root.clientWidth - w - 12))}px`;
    box.style.top = `${r.bottom + 8 + h < innerHeight - foot ? r.bottom + 8 : r.top - h - 8}px`;
  };
  const hit = (e) => e.target.closest?.('abbr[title], .lvl[title]');
  addEventListener('click', (e) => { const a = hit(e); if (!a) return off(); if (a.closest('label')) return; e.preventDefault(); e.stopPropagation(); show(a); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') return off(); const a = hit(e); if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); show(a); } }, true);
  addEventListener('scroll', off, { passive: true, capture: true }); addEventListener('resize', off);
}

if (document.getElementById('sim')) import('./sim.js');
if (document.getElementById('pk')) import('./pick.js');

/* Point at an alliance in the bracket and its whole way through it lights up. */
const bk = $('.bk');
if (bk) for (const t of ['pointerover', 'pointerleave']) bk.addEventListener(t === 'pointerover' ? 'pointermove' : t, (e) => {
  const box = t === 'pointerover' && e.target.closest('.bk-b'), y = e.clientY, a = box && $$('.bk-s', box).find((s) => { const r = s.getBoundingClientRect(); return y >= r.top && y < r.bottom; })?.dataset.a;
  bk.classList.toggle('hot', !!a); for (const s of $$('.bk-s', bk)) s.classList.toggle('me', !!a && s.dataset.a === a);
});

/* The rank line of a team draws from the first season to the last, once, when it comes on screen. */
if (!calm && $('.wrk')) new IntersectionObserver((es, io) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect();
  $('.wrk svg').animate([{ clipPath: 'inset(-10% 100% -10% 0)' }, { clipPath: 'inset(-10% 0 -10% 0)' }], { duration: 900, easing: 'cubic-bezier(.22,1,.36,1)' });
  $$('.wrk-d').forEach((d, i, all) => d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 500 * i / all.length, fill: 'backwards' })); }, { threshold: .4 }).observe($('.wrk'));

/* Figures roll like a scoreboard, once, when they come on screen. Screen readers get the number itself. */
if (!calm) {
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); roll(e.target); } });
  for (const p of $$('.ed-s p, .ts dd')) if (/^\d/.test(p.firstChild?.data ?? '')) io.observe(p);
}
/* A team's event fills up match by match when it comes on screen, then its points. */
if (!calm) {
  const io = new IntersectionObserver((es) => { for (const { isIntersecting, target } of es) if (isIntersecting) { io.unobserve(target);
    [...target.querySelectorAll('i')].forEach((b, k) => b.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 320, delay: k * 40, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })); } }, { threshold: .4 });
  for (const s of $$('.ev2-s')) io.observe(s);
}
/* Event panels rise in one after another as they come on screen, and npOPR rolls like a scoreboard. Once each. */
if (!calm) {
  const io = new IntersectionObserver((es) => es.filter((e) => e.isIntersecting).forEach(({ target }, k) => { io.unobserve(target); const delay = Math.min(k * 45, 300), n = target.querySelector('.er-c.np b');
    target.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    if (/^\d/.test(n?.firstChild?.data ?? '')) setTimeout(() => roll(n), delay); }));
  for (const r of $$('.tp-evs > .ev2')) io.observe(r);
}
function roll(p) {
  const node = p.firstChild, text = node.data, box = document.createElement('span'); box.className = 'roll'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = [...text].map((c) => (/\d/.test(c) ? `<i>${c}<i>${Array.from({ length: +c + 1 }, (_, k) => k).join('<br>')}</i></i>` : c)).join('');
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text; node.replaceWith(sr, box);
  const run = [...box.querySelectorAll('i > i')].map((c, k) => { const n = c.querySelectorAll('br').length; return c.animate([{ transform: 'none' }, { transform: `translateY(-${100 * n / (n + 1)}%)` }], { duration: 700, delay: k * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }).finished; });
  Promise.all(run).finally(() => { sr.remove(); box.replaceWith(text); });
}

/* The event's teams in the order of the measure you pick. */
for (const seg of $$('.seg:not(.sc-t)')) seg.addEventListener('click', (e) => {
  const b = e.target.closest('button'), t = $('table', seg.closest('.ed-p')); if (!b || b.ariaPressed === 'true') return;
  for (const o of $$('button', seg)) o.setAttribute('aria-pressed', String(o === b));
  const c = +b.dataset.c, val = (r) => { const v = parseFloat(r.cells[c - 1].textContent); return Number.isNaN(v) ? Infinity : c === 1 ? v : -v; };
  t.dataset.c = c; t.tBodies[0].append(...[...t.rows].slice(1).sort((x, y) => val(x) - val(y)));
  if (!calm) t.tBodies[0].animate([{ opacity: .2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
});

/* A picture that comes late fades in instead of jumping in. */
if (!calm) addEventListener('load', (e) => { const i = e.target; if (i.tagName === 'IMG' && i.loading === 'lazy') i.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); }, true);

/* Light and dark: the button in the header, remembered on this device. */
const themeB = $('.bar-t'), themeName = () => { const t = document.documentElement.classList.contains('light') ? 'Dark theme' : 'Light theme'; themeB.title = t; themeB.setAttribute('aria-label', t); };
if (themeB) { themeName(); themeB.addEventListener('click', () => { const on = document.documentElement.classList.toggle('light'); try { localStorage.setItem('theme', on ? 'light' : 'dark'); } catch { /* private mode: this page only */ } themeName(); document.dispatchEvent(new Event('theme')); }); }

/* Behind a page, and staying there while it scrolls: the world in relief, raised where that page's numbers are. */
if (page === 'doc' && location.pathname.endsWith('/about')) import('./grounds.js').then((m) => m.mark());
/* A window that starts narrow and is widened later gets the 3D map then. */
const wide = matchMedia('(min-width: 900px), (min-width: 701px) and (hover: hover)'), widened = (f) => { if (!wide.matches) wide.addEventListener('change', f, { once: true }); };
if (['events', 'event', 'favourites', 'countries'].includes(page)) {
  const host = document.createElement('div'), d = $('.ed')?.dataset ?? {}, pin = d.at ? d.at.split(',').map(Number) : null;
  if (page !== 'event' || d.co) {
    host.className = `gnd g-rl${page === 'countries' ? ' late' : ''}`; if (pin) host.innerHTML = '<span aria-hidden="true"><i></i></span>'; if (pin) host.firstChild.append(d.city); $('main').prepend(host);
    let map = null; const show = () => { if (page !== 'event' && window.__ground) map?.set(window.__ground); }; addEventListener('ground', show);
    const build = () => import('./relief.js').then((m) => { $('svg', host)?.remove(); host.classList.remove('flat', 'on'); return m.relief(host, { to: d.co, code: d.c, pin }); }).then((r) => { map = r; show(); }).catch(() => host.remove());
    // On a phone the flat map is only a backdrop: it waits until the page itself is done.
    if (wide.matches) build(); else (window.requestIdleCallback ?? setTimeout)(build);
    widened(build);
  }
}

if (page === 'rating') {
  /* "ranking" starts in alphabetical order and sorts itself into the word. */
  const acc = $('h1 .acc');
  // Measured with the real font: a late one keeps the plain word. A phone gets the short version.
  const late = performance.now() + 1500, small = matchMedia('(max-width: 700px)').matches;
  if (move && acc) document.fonts.ready.then(() => { if (performance.now() > late) return;
    const word = acc.textContent; acc.closest('h1').setAttribute('aria-label', 'World ranking');
    acc.innerHTML = [...word].map((c) => `<span style="display:inline-block">${c}</span>`).join('');
    const el = [...acc.children], x = el.map((e) => e.offsetLeft), abc = el.map((_, i) => i).sort((a, b) => word[a].localeCompare(word[b]));
    let at = 0; const from = []; for (const i of abc) { from[i] = at - x[i]; at += el[i].offsetWidth; }
    G.fromTo(el, { x: (i) => from[i] }, { x: 0, duration: small ? 0.5 : 0.9, delay: small ? 0.1 : 0.55, ease: 'expo.inOut', stagger: small ? 0.025 : 0.045, clearProps: 'transform' });
  });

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
    // After the paint, when the places are known anyway.
    requestAnimationFrame(() => setTimeout(() => { was = new Map([...now].map(([k, tr]) => [k, tr.offsetTop])); }));
  };
  const stars = () => { for (const c of $$('.team-cell', rows)) if (!$('.star', c)) { const a = $('a.nm', c), n = a?.getAttribute('href').match(/teams\/(\d+)/)?.[1]; if (n) c.insertAdjacentHTML('beforeend', star('team', n, a.textContent)); } paint(); };
  if (rows) { new MutationObserver(() => { flip(); stars(); }).observe(rows, { childList: true }); flip(); stars(); }

  /* Top Matches: the bars grow from the left. */
  const ms = $('#ms');
  const board = () => {
    if (!move || !ms.offsetParent) return;
    const t = { duration: 0.5, ease: 'power3.out', stagger: 0.035 };
    const bars = $$('.tl td.v div > i', ms); if (bars.length) G.from(bars, { ...t, stagger: 0.008, scaleX: 0, clearProps: 'transform' });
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
    const KEY = [['np', 'Best robot', 1, 'npOPR', 'ev'], ['mx', 'Best qual match', 0, 'pts', 'ev'], ['uw', 'Unbeaten at an event', 0, 'wins', 'uwe'], ['ba', 'Best Auto', 1, 'OPR', 'bae'], ['te', 'Best TeleOp', 1, 'OPR', 'ev'], ['bv', 'Best average', 1, 'pts a match', 'bve']];
    recs.insertAdjacentHTML('beforebegin', `<div class="p3-tabs" role="tablist" aria-label="Record">${KEY.map((k, i) => `<button type="button" role="tab" aria-selected="${!i}" data-i="${i}"><span>${k[1]}</span><b>&ndash;</b><em></em></button>`).join('')}</div><div class="p3" id="p3"></div>`);
    const bar = $('.p3-tabs'), host = $('#p3'); let cur = 0, api = null; ink(bar);
    const best = ([k]) => [...(window.__rec?.rows ?? [])].filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 10), link = (r) => `/en/${season}/teams/${r.n}`;
    const src = (n, ext) => (ext ? `/team-logos/s/${n}.webp` : `/api/avatar/${n}`);
    const show = () => {
      if (!window.__rec?.full) return; const k = KEY[cur], l = best(k);
      if (api) api.show({ dp: k[2], list: l.map((r) => ({ n: r.n, m: r.m, g: r.lg, v: r[k[0]], href: link(r) })) });
      // A phone, or no WebGL: the same leaders as a list. A phone never downloads the 3D scene.
      else if (!host.isConnected) { let o = $('.p3-l'); if (!o) { o = document.createElement('ol'); o.className = 'p3-l'; bar.after(o); }
        o.replaceChildren(...l.slice(0, 5).map((r, i) => { const li = document.createElement('li'), n = document.createElement('span'), im = new Image(28, 28), a = document.createElement('a'), b = document.createElement('b'), u = document.createElement('small'); n.textContent = i + 1; im.alt = ''; im.src = src(r.n, r.lg);
          a.href = link(r); a.textContent = r.m; b.textContent = r[k[0]].toFixed(k[2]); u.textContent = k[3]; b.append(u); li.style.setProperty('--w', r[k[0]] / l[0][k[0]]); li.append(n, im, a, b); return li; }));
        if (move) G.from($$('li', o), { opacity: 0, y: 8, duration: 0.3, stagger: 0.04, ease: 'power2.out', clearProps: 'transform,opacity' }); }
    };
    // Each button is the record itself: its name, the figure and who holds it.
    const board = () => { if (window.__rec?.full) KEY.forEach((k, i) => { const t = best(k)[0], b = bar.children[i], em = $('em', b); b.hidden = !t; if (!t) return;
      $('b', b).textContent = t[k[0]].toFixed(k[2]); const u = document.createElement('small'); u.textContent = k[3]; $('b', b).append(u);
      const im = new Image(22, 22); im.alt = ''; im.src = src(t.n, t.lg); const nm = document.createElement('i'); nm.textContent = t.m; em.replaceChildren(im, nm); em.title = t[k[4]] || ''; }); show(); };
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur = +b.dataset.i; $$('button', bar).forEach((x) => x.setAttribute('aria-selected', String(x === b))); show(); });
    if (matchMedia('(max-width: 700px)').matches) host.remove();
    addEventListener('cc:rec', board); board();
    if (host.isConnected) new IntersectionObserver((es, o) => { if (!es.some((e) => e.isIntersecting)) return; o.disconnect(); scene(host, async () => { api = await (await import('./podium.js')).podium(host, src); show(); }).then(show); }).observe(host);
  }
}

if (page === 'team') {
  const crest = $('.tp-crest img'), tiny = () => crest.parentElement.classList.toggle('tiny', crest.naturalWidth > 0 && crest.naturalWidth < 72);
  if (crest) { if (crest.complete) tiny(); else crest.addEventListener('load', tiny); }
  const ground = $('#tp-map');
  if (ground) scene(ground, async () => (await import('./flag-map.js')).countryGround(ground, ground.dataset.co, ground.dataset.c, ground.dataset));
}

/* Team page: awards by kind, and two teams side by side. */
if (page === 'team') {
  // A season that opens drops its banners.
  const aw = $('#aw-sec');
  if (aw && move) aw.addEventListener('toggle', (e) => { if (e.target.open && e.target.matches('.cz')) G.fromTo($$('.bnr', e.target), { clipPath: 'polygon(0 0, 100% 0, 100% 0%, 50% 0%, 0 0%)' }, { clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 12px), 50% 100%, 0 calc(100% - 12px))', duration: 0.45, ease: 'expo.out', stagger: 0.03, clearProps: 'clipPath' }); }, true);
  const vs = $('#vs-sec');
  if (vs) fetch(`/api/concept/${season}/teams`).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((all) => {
    const me = all.find((t) => t.n === +vs.dataset.n), q = $('#vs-q'), out = $('.vs', vs), list = $('#vs-l'); if (!me) return;
    const esc = (v) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), logo = (t) => (t.lg ? `/team-logos/s/${t.n}.webp` : `/api/avatar/${t.n}`);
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
    const rows = $$('.cy').map((d) => ({ i: +d.dataset.i, name: d.dataset.name, n: +$('.cy-v b', d).textContent.replace(/,/g, ''), c: $('.cy-f img', d)?.getAttribute('src').match(/flags\/(\w+)-/)?.[1] ?? null }));
    window.__ground = new Map(rows.filter((r) => r.c).map((r) => [r.name, r])); dispatchEvent(new Event('ground'));
    /* On the map: the country, its best team and its seats at Worlds. On a phone the opened row says the same. */
    const tip = $('#wtip'), esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`); tip.classList.add('big');
    for (const p of $$('path.on', map)) p.addEventListener('pointerenter', () => {
      const d = $(`#cy-${p.dataset.i}`), b = $('.cy-list li', d), ws = d.dataset.ws, t = (q) => esc($(q, b).textContent);
      tip.innerHTML = `<p>${$('.cy-f', d).innerHTML}<b>${esc(d.dataset.name)}</b><span>${$('.cy-v b', d).textContent} teams</span></p>${b ? `<p class="t">${$('img', b).outerHTML.replace('loading="lazy"', '')}<span><b>${t('a')}</b><small>${t('.no')}, ${t('.wld')}</small></span><span class="v"><b>${esc(b.lastElementChild.textContent)}</b><small>npOPR</small></span></p>` : ''}${$('.cy[data-ws]') ? `<p class="w"><span>Worlds seats</span>${ws == null ? '<span>Not published by FIRST</span>' : `<b>${ws}</b>`}</p>` : ''}`;
      if (move) G.fromTo(tip.children, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.22, stagger: 0.04, ease: 'power2.out' });
    });
    // Near the right or the bottom edge the card opens to the other side of the pointer.
    map.addEventListener('pointermove', (e) => { const w = tip.offsetWidth + 28, h = tip.offsetHeight + 28; tip.style.margin = `${e.clientY + h > innerHeight ? -h : 0}px 0 0 ${e.clientX + w > innerWidth ? -w : 0}px`; });
    for (const d of $$('.cy')) $('.cy-list', d).insertAdjacentHTML('beforebegin', `<p class="cy-ws"><span>Best teams by npOPR</span>${d.dataset.ws ? `<span class="s">Worlds seats <b>${d.dataset.ws}</b></span>` : ''}</p>`);
    // Flat map: each country is cut out of its own flag. The site has its own tooltip, so the browser's goes.
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); map.prepend(defs);
    import('./flag-map.js').then(({ flagged }) => { for (const r of rows) {
      const p = $(`path[data-i="${r.i}"]`, map); if (!p || !r.c) continue;
      const [main, ...far] = flagged(defs, p.getAttribute('d'), r.c); p.style.fill = main.getAttribute('fill');
      $('title', p)?.remove(); p.setAttribute('aria-label', `${r.name}: ${r.n} teams`);
      for (const f of far) { f.style.cssText = 'pointer-events:none'; p.after(f); }
    }
    // On a computer the same map stands up in three dimensions; the flat one stays for phones and where WebGL is missing.
    const box = map.parentElement, send = (i, e, type) => $(`path[data-i="${i}"]`, map)?.dispatchEvent(type === 'click' ? new MouseEvent('click', { bubbles: true }) : new PointerEvent(type, { bubbles: type === 'pointermove', clientX: e.clientX, clientY: e.clientY }));
    const stand = () => import('./relief.js').then((m) => m.flagRelief(box, rows, send)).then((r) => { box.classList.add('d3'); for (const d of $$('.cy')) for (const [t, y] of [['pointerenter', true], ['pointerleave', false]]) d.addEventListener(t, () => r.lift(+d.dataset.i, y)); }).catch(() => {});
    if (wide.matches) { stand(); return; } widened(stand);
    // Countries light up from the most teams to the fewest.
    if (move && wide.matches) G.from(rows.map((r) => $(`path[data-i="${r.i}"]`, map)).filter(Boolean), { opacity: 0, duration: 0.6, stagger: 0.05, ease: 'power2.out', clearProps: 'opacity' });
    });
  }
}

/* Team page in motion: the figures assemble once, the event strips grow as they come on screen, and an opened block draws its own bars. */
if (G && !calm && document.querySelector('.tp-o')) {
  const grow = { scaleX: 0, duration: .5, ease: 'expo.out', clearProps: 'transform' }, card = $$('.tp-now').find((e) => e.offsetParent), np = card && $('.np-m b', card);
  const tl = G.timeline({ defaults: { duration: .5, ease: 'expo.out', clearProps: 'transform,opacity' } });
  if (np) tl.from($$('dl > div, .np-w', card), { y: 14, opacity: 0, stagger: .06 }, .15);
  if ($('.ts') && wide.matches) tl.from('.ts > div > *', { y: 14, opacity: 0, stagger: .02 }, .3);
  if (np) { const v = +np.textContent, o = { v: 0 }; G.to(o, { v, duration: .85, delay: .1, ease: 'power4.out', onUpdate: () => { np.textContent = o.v.toFixed(1); } }); }
  for (const d of $$('.fd')) d.addEventListener('toggle', () => {
    if (!d.open) return;
    const t = G.timeline({ defaults: { duration: .45, ease: 'expo.out', clearProps: 'transform' } }), line = $('.wrk svg', d), dots = $$('.wrk-d', d), late = line ? .3 : 0, add = (q, vars, at) => { const l = $$(q, d); if (l.length) t.from(l, vars, at); };
    if (line) t.fromTo(line, { clipPath: 'inset(-20px 100% -20px 0)' }, { clipPath: 'inset(-20px 0% -20px 0)', duration: .7, ease: 'power2.inOut', clearProps: 'clipPath' }, 0).from(dots, { scale: 0, duration: .3, ease: 'back.out(2)', stagger: { amount: .5 } }, .1);
    add('tbody tr, .cz', { opacity: 0, y: 14, stagger: .05, clearProps: 'transform,opacity' }, late);
    add('.sg i', { scaleX: 0, transformOrigin: 'left', stagger: { amount: .35 } }, late + .15);
  });
}

// Highest score: shows the match in its own tab and opens its breakdown.
document.querySelector('.ed-go')?.addEventListener('click', (e) => {
  const row = document.querySelector(`:is(#ed-qual, #ed-po) .cr-m:not(.fc)[data-key="${e.currentTarget.dataset.key}"]`);
  if (!row) return;
  document.getElementById(row.closest('.ed-p').getAttribute('aria-labelledby')).click();
  row.scrollIntoView({ block: 'center' });
  row.querySelector('.mx-open')?.click();
});
