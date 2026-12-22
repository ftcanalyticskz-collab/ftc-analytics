/* The concept's motion layer and 3D scenes. The page is whole without it. */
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
  if (u.origin === location.origin && !u.searchParams.has('concept') && /^\/en\/\d{4}\/(rating|countries|events|teams\/\d+)$/.test(u.pathname)) { u.search = '?concept'; a.href = u.href; }
  // The emblem of the team you pick travels to its page.
  if (e.type === 'click' && /\/teams\/\d+$/.test(u.pathname)) { const c = $('img', a) ?? $('.crest img, .lead-crest img', a.closest('tr, article, li') ?? a); if (c) c.style.viewTransitionName = 'crest'; }
};
for (const t of ['pointerdown', 'focusin', 'click']) addEventListener(t, keep, true);

/* One ink bar per tab row: it slides to the chosen tab. */
for (const row of $$('.btabs, .ev-tabs, .p3-tabs')) ink(row);
function ink(row) {
  const bar = document.createElement('i'); bar.className = 'cc-ink'; row.append(bar);
  const put = () => { const b = $('[aria-selected="true"]', row); if (b) bar.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`; };
  new MutationObserver(put).observe(row, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'hidden'] });
  new ResizeObserver(put).observe(row); put(); document.fonts?.ready.then(put);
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
  if (host && D.countries?.length) scene(host, async () => (await import('./hero-map.js')).heroMap(host, D.countries.filter((c) => c.c), D.latest.map((e) => e.c).filter(Boolean)));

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
  if (rows) { new MutationObserver(flip).observe(rows, { childList: true }); flip(); }

  /* Scoreboard: red comes from its side, blue from its own. */
  const ms = $('#ms');
  const board = () => {
    if (!move || !ms.offsetParent) return;
    const t = { duration: 0.5, ease: 'power3.out', stagger: 0.035 };
    G.fromTo($$('.cm-al.red', ms), { x: -36, opacity: 0 }, { ...t, x: 0, opacity: (i, e) => (e.matches('.lost') ? 0.62 : 1), clearProps: 'transform,opacity' });
    G.fromTo($$('.cm-al.blue', ms), { x: 36, opacity: 0 }, { ...t, x: 0, opacity: (i, e) => (e.matches('.lost') ? 0.62 : 1), clearProps: 'transform,opacity' });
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
    const show = () => { unit.textContent = `Top ten teams, ${KEY[cur][3]}`; if (window.__rec?.full) api?.show(list()); };
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur = +b.dataset.i; $$('button', bar).forEach((x) => x.setAttribute('aria-selected', String(x === b))); show(); });
    addEventListener('cc:rec', show); show();
    scene(host, async () => { api = await (await import('./podium.js')).podium(host, (n, ext) => (ext ? `/team-logos/${n}.${ext}` : `/api/avatar/${n}`)); show(); }).then(() => { if (!host.isConnected) { bar.remove(); unit.remove(); } });
  }
}

if (page === 'team') {
  const data = $('#s3-data'), host = $('#s3');
  if (data) scene(host, async () => (await import('./season.js')).season(host, JSON.parse(data.textContent), (m) => {
    $$('tr[data-key]').find((tr) => tr.dataset.ec === m.ec && tr.dataset.key === m.key)?.querySelector('.mx-open')?.click();
  })).then(() => { if (!host.isConnected) $('#s3-sec').remove(); });
}

if (page === 'countries') {
  const box = $('.wmap-box'), map = $('.wmap');
  if (map) {
    const rows = $$('.cy').map((d) => ({ i: +d.dataset.i, name: $('.cy-n', d).textContent, n: +$('.cy-v b', d).textContent.replace(/,/g, ''), c: $('.cy-f img', d)?.getAttribute('src').match(/flags\/(\w+)-/)?.[1] ?? null }));
    // Flat map: each country is cut out of its own flag.
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = rows.filter((r) => r.c).map((r) => {
      const p = $(`path[data-i="${r.i}"]`, map); if (!p) return '';
      const b = r.c === 'us' ? { x: 152, y: 106, width: 172, height: 106 } : p.getBBox(); p.style.fill = `url(#fl${r.i})`;
      return `<pattern id="fl${r.i}" patternUnits="userSpaceOnUse" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"><image href="/flags/${r.c}-80.png" width="${b.width}" height="${b.height}" preserveAspectRatio="none"/></pattern>`;
    }).join(''); map.prepend(defs);
    const host = document.createElement('div'); host.className = 'g3'; host.id = 'g3'; box.before(host);
    const sw = document.createElement('div'); sw.className = 'g3-sw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'View');
    sw.innerHTML = '<button type="button" aria-pressed="true">Globe</button><button type="button" aria-pressed="false">Flat map</button>'; host.before(sw);
    const view = (flat) => { host.hidden = flat; box.hidden = !flat; [...sw.children].forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === flat)));
      if (move) G.fromTo(flat ? box : host, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out', clearProps: 'transform,opacity' }); };
    sw.addEventListener('click', (e) => { const i = [...sw.children].indexOf(e.target); if (i >= 0) view(i === 1); });
    box.hidden = true;
    scene(host, async () => { await (await import('./globe.js')).globe(host, rows.filter((r) => r.n), (i) => { const d = $('#cy-' + i); d.open = true; d.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }); })
      .then(() => { if (!host.isConnected) { sw.remove(); box.hidden = false; } });
  }
}
