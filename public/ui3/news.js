/* News: filters and "Show more" on the list, the video on a story. Without JavaScript the whole list is there. */
const list = document.getElementById('nw-l'), season = document.documentElement.dataset.season;
if (list) {
  const $ = (id) => document.getElementById(id), STEP = 16, top = document.querySelector('.nw-top'), more = $('nw-more'), q = $('nw-q'), co = $('nw-co'), tabs = [...document.querySelectorAll('.nw-f button')], up = $('nw-up');
  const groups = [...list.querySelectorAll('.nw-d')].map((el) => ({ el, rows: [...el.querySelectorAll('li')] })), rows = groups.flatMap((g) => g.rows);
  const fold = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0131/g, 'i');
  const text = new Map([top, ...rows].map((el) => [el, fold(`${el.querySelector('h2, h3').textContent} ${el.dataset.q}`)]));
  const from = new URLSearchParams(location.search), S = { show: from.get('show') ?? '', country: from.get('country') ?? '', q: from.get('q') ?? '' };
  if (!tabs.some((b) => b.dataset.f === S.show)) S.show = '';
  if (![...co.options].some((o) => o.value === S.country)) S.country = '';
  q.value = S.q; co.value = S.country;
  const dd = window.ftcDD(co, (v) => (v ? `/flags/${v}-80.png` : 'globe'));
  // A state's own best score is news at home: it shows once a country is chosen or something is searched for.
  const has = (el) => (el.dataset.l === undefined || S.country || S.q.trim()) && (!S.show || el.dataset.k.split(' ').includes(S.show)) && (!S.country || el.dataset.c.split(' ').includes(S.country)) && fold(S.q).split(/\s+/).every((w) => text.get(el).includes(w));
  let n = STEP;
  const draw = () => {
    const fit = new Set(rows.filter(has)), on = S.show || S.country || S.q.trim(); let i = 0;
    for (const g of groups) { for (const r of g.rows) r.hidden = !fit.has(r) || i++ >= n; g.el.hidden = g.rows.every((r) => r.hidden); }
    top.hidden = !has(top); more.hidden = fit.size <= n;
    const all = fit.size + !top.hidden;
    $('nw-n').textContent = !on ? '' : !all ? 'Nothing found.' : `${all} ${all === 1 ? 'story' : 'stories'}`; $('nw-x').hidden = !on;
    for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.f === S.show));
    if (up) { let k = 0; for (const li of up.querySelectorAll('li')) li.hidden = (S.country && li.dataset.c !== S.country) || k++ >= 5; up.hidden = !k; }
  };
  const set = (x) => { Object.assign(S, x); n = STEP; const u = new URL(location.href); for (const k in S) if (S[k].trim()) u.searchParams.set(k, S[k].trim()); else u.searchParams.delete(k); history.replaceState(history.state, '', u); draw(); };
  for (const b of tabs) b.onclick = () => set({ show: b.dataset.f });
  co.onchange = () => set({ country: co.value });
  q.oninput = () => set({ q: q.value });
  $('nw-x').onclick = () => { q.value = co.value = ''; dd.sync(); set({ show: '', country: '', q: '' }); q.focus(); };
  more.onclick = () => { const next = rows.filter(has)[n]; n += STEP; draw(); next?.querySelector('a').focus({ preventScroll: true }); };
  const b = tabs.find((x) => x.dataset.f === S.show), row = b.parentElement; row.scrollLeft = b.offsetLeft - row.offsetLeft - 16;
  draw();
}

const go = document.querySelector('.nw-go[data-ec]');
if (go) {
  const { ec, key, title } = go.dataset;
  const v = await fetch(`/api/concept/${season}/video?event=${encodeURIComponent(ec)}&key=${encodeURIComponent(key)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (v) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'st-b'; b.textContent = 'Watch the match'; go.prepend(b);
    b.onclick = () => {
      const i = document.createElement('iframe'); i.title = title; i.allow = 'autoplay; fullscreen; picture-in-picture'; i.allowFullscreen = true; i.referrerPolicy = 'strict-origin-when-cross-origin';
      i.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.v)}?autoplay=1&rel=0&start=${Math.max(0, Math.floor(v.s) - 3)}`; b.replaceWith(i); i.focus();
    };
  }
}
