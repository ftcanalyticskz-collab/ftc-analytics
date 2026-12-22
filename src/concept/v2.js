/* FTC Analytics concept v2 — one script for the rating page and the team page.
   Motion: GSAP core + ScrollTrigger, only transform / opacity / clip-path, all inside gsap.matchMedia
   so prefers-reduced-motion gets the final state with no tweens. */
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const S = D.season, PAGE = document.body.dataset.page;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const n0 = (n) => Number(n).toLocaleString('en-US');
  const logo = (n, g) => (g ? `/team-logos/${n}.${g}` : `/api/avatar/${n}`);
  const team = (n) => `/en/${S}/teams/${n}?concept`;
  const flag = (c) => (c ? `<img class="fl" src="/flags/${esc(String(c).toLowerCase())}-40.png" alt="" width="16" height="12" loading="lazy" onerror="this.remove()">` : '');
  const day = (iso) => (iso ? new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
  const G = window.gsap;
  const calm = !G || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (G && window.ScrollTrigger) G.registerPlugin(window.ScrollTrigger);
  if (G) G.defaults({ ease: 'power3.out', duration: 0.22 });

  /* ---------- motion helpers ---------- */
  const motion = (fn) => { if (!calm && G) fn(); };
  // Frames open like the reel's HUD: the box wipes in from the left edge.
  const revealFrames = (els) => motion(() => G.fromTo(els, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.45, ease: 'power4.out', stagger: 0.06, clearProps: 'clipPath' }));
  // Rows cascade up 6px; capped so a long table never waits.
  const cascade = (els) => motion(() => G.fromTo(els.slice(0, 30), { y: 6, opacity: 0 }, { y: 0, opacity: 1, duration: 0.24, stagger: 0.012, clearProps: 'transform,opacity' }));
  // Bars grow from their left edge.
  const grow = (els) => motion(() => G.fromTo(els, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power2.out', stagger: 0.01 }));
  // Counters roll up in mono digits.
  const count = (els) => els.forEach((el) => {
    const to = Number(el.dataset.count); if (!Number.isFinite(to)) return;
    if (calm || !G) return;
    const o = { v: 0 }; G.to(o, { v: to, duration: 0.9, ease: 'power2.out', onUpdate: () => { el.textContent = n0(Math.round(o.v)); } });
  });
  // Headline words rise out of a mask, one after another (ride-sharing reference).
  const words = (h) => motion(() => {
    if (!h || h.dataset.split) return; h.dataset.split = '1';
    const parts = []; h.childNodes.forEach((nd) => {
      if (nd.nodeType === 3) nd.textContent.split(/(\s+)/).forEach((w) => parts.push(w.trim() ? `<span class="wm"><span class="wi">${esc(w)}</span></span>` : w));
      else parts.push(`<span class="wm"><span class="wi">${nd.outerHTML}</span></span>`);
    });
    h.innerHTML = parts.join('');
    G.fromTo($$('.wi', h), { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'expo.out', stagger: 0.05 });
  });
  const st = document.createElement('style');
  st.textContent = '.wm{display:inline-block;overflow:hidden;vertical-align:bottom;padding-bottom:.06em}.wi{display:inline-block}';
  document.head.appendChild(st);

  /* ---------- header: search + season ---------- */
  const q = $('#q'), res = $('#q-res'); let qSeq = 0, qi = -1;
  const showRes = (list) => {
    res.innerHTML = list.map((t, i) => `<li><a href="${team(t.number)}" data-i="${i}"><span>${t.number}</span><div>${esc(t.name)}<small>${esc([t.city, t.state, t.country].filter(Boolean).join(', '))}</small></div></a></li>`).join('');
    res.hidden = !list.length; q.setAttribute('aria-expanded', String(!res.hidden)); qi = -1;
    motion(() => G.fromTo(res, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.15 }));
  };
  q.addEventListener('input', async () => {
    const v = q.value.trim(), my = ++qSeq;
    if (v.length < 2) { res.hidden = true; return; }
    try { const r = await fetch(`/api/search?q=${encodeURIComponent(v)}&season=${S}`).then((x) => x.json()); if (my === qSeq) showRes((r.teams || []).slice(0, 8)); } catch { /* keep last */ }
  });
  q.addEventListener('keydown', (e) => {
    const a = $$('a', res); if (!a.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); qi = (qi + (e.key === 'ArrowDown' ? 1 : a.length - 1)) % a.length; a.forEach((x, i) => x.classList.toggle('on', i === qi)); }
    if (e.key === 'Enter' && a[Math.max(0, qi)]) location.href = a[Math.max(0, qi)].href;
    if (e.key === 'Escape') { res.hidden = true; q.blur(); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.find')) res.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); q.focus(); } });
  $('#season').addEventListener('change', (e) => { location.href = location.pathname.replace(/^\/en\/\d{4}/, `/en/${e.target.value}`) + '?concept' + location.hash; });

  /* ---------- tabs with sliding ink ---------- */
  const tabs = $('.tabs'), ink = $('.tabs-ink'), loaded = new Set();
  const moveInk = (b, now) => {
    const x = b.offsetLeft, w = b.offsetWidth;
    if (calm || now || !G) { ink.style.transform = `translateX(${x}px) scaleX(${w})`; return; }
    G.to(ink, { x, scaleX: w, duration: 0.2, ease: 'power3.out', overwrite: true });
  };
  if (G) G.set(ink, { x: 0, scaleX: 1 });
  const select = (name, now) => {
    const b = $(`[data-tab="${name}"]`, tabs); if (!b) return;
    $$('button', tabs).forEach((t) => { const on = t === b; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    $$('.pn').forEach((p) => {
      const on = p.id === 'p-' + name;
      if (on && p.hidden) { p.hidden = false; motion(() => G.fromTo(p, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.22, clearProps: 'transform,opacity' })); }
      else if (!on) p.hidden = true;
    });
    moveInk(b, now);
    tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: now || calm ? 'auto' : 'smooth' });
    if (!now) history.replaceState(null, '', `#tab=${name}`);
    if (!loaded.has(name)) { loaded.add(name); onTab(name); }
  };
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) select(b.dataset.tab); });
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const all = $$('button', tabs), i = all.indexOf(document.activeElement), n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
    n.focus(); select(n.dataset.tab); e.preventDefault();
  });
  const pager = (el, page, pages, go) => {
    if (pages < 2) { el.innerHTML = ''; return; }
    el.innerHTML = `<span>Page ${page} / ${pages}</span><button data-p="1" ${page === 1 ? 'disabled' : ''} aria-label="First page">&laquo;</button><button data-p="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">&lsaquo;</button><button data-p="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">&rsaquo;</button><button data-p="${pages}" ${page === pages ? 'disabled' : ''} aria-label="Last page">&raquo;</button>`;
    el.onclick = (e) => { const b = e.target.closest('button[data-p]'); if (b && !b.disabled) go(+b.dataset.p); };
  };
  let onTab = () => {};

  /* ================================================================ *
   * RATING PAGE
   * ================================================================ */
  if (PAGE === 'rating') {
    const PER = 25;
    let ALL = D.top, full = false, key = 'np', desc = true, page = 1;
    const F = { co: '', st: '', q: '' };
    const inScope = (r) => (!F.co || r.co === F.co) && (!F.st || r.s === F.st);
    const fq = $('#f-q'), fco = $('#f-co'), fst = $('#f-st'), body = $('#rows');
    const val = (r, k) => (k === 'wr' ? (r.w + r.l + r.t ? r.w / (r.w + r.l + r.t) : 0) : r[k] ?? 0);
    const scoped = () => { const t = F.q.toLowerCase(); return ALL.filter(inScope).filter((r) => !t || `${r.m} ${r.n} ${r.ct || ''} ${r.s || ''}`.toLowerCase().includes(t)); };
    function draw(anim = true) {
      const list = scoped().sort((a, b) => (desc ? 1 : -1) * (val(b, key) - val(a, key)));
      const pages = Math.max(1, Math.ceil(list.length / PER)); page = Math.min(page, pages);
      const top = Math.max(1, ...list.map((r) => r.np));
      $('#cnt').textContent = list.length === ALL.length ? `${n0(D.teams)} teams` : `${n0(list.length)} of ${n0(ALL.length)}`;
      const rows = list.slice((page - 1) * PER, page * PER);
      body.innerHTML = rows.length ? rows.map((r) => `<tr class="${r.r === 1 ? 'top1' : ''}">
        <td class="rk">${r.r}</td>
        <td class="tm"><div class="tm-c"><img src="${logo(r.n, r.lg)}" alt="" width="22" height="22" loading="lazy"><div><a href="${team(r.n)}">${esc(r.m)}</a><small>${flag(r.c)}${r.n}${r.s ? ' · ' + esc(r.s) : ''}</small></div></div></td>
        <td class="n"><div class="bv"><i><b style="width:${(r.np / top * 100).toFixed(1)}%"></b></i><span>${r.np.toFixed(1)}</span></div></td>
        <td class="n hide-s">${r.au.toFixed(1)}</td><td class="n hide-s">${r.te.toFixed(1)}</td><td class="n hide-s">${r.en.toFixed(1)}</td>
        <td class="n wl"><b>${r.w}</b>-<s>${r.l}</s>-${r.t}</td>
        <td class="hide-m"><div class="ev">${esc(r.ev)}<small>${day(r.ed)}</small></div></td></tr>`).join('')
        : `<tr><td colspan="8" class="ld">No team matches this filter.</td></tr>`;
      pager($('#pg'), page, pages, (p) => { page = p; draw(); $('#p-teams').scrollIntoView({ block: 'start' }); });
      if (anim) { cascade($$('tr', body)); grow($$('.bv b', body)); }
    }
    $$('#tb th.s').forEach((th) => th.querySelector('button').addEventListener('click', () => {
      const k = th.dataset.k; if (k === key) desc = !desc; else { key = k; desc = true; } page = 1;
      $$('#tb th.s').forEach((t) => (t === th ? t.setAttribute('aria-sort', desc ? 'descending' : 'ascending') : t.removeAttribute('aria-sort')));
      draw();
    }));
    const fill = () => {
      const by = new Map(); ALL.forEach((r) => r.co && by.set(r.co, (by.get(r.co) || 0) + 1));
      fco.innerHTML = '<option value="">All</option>' + [...by].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<option value="${esc(c)}">${esc(c)} (${n0(n)})</option>`).join('');
    };
    const fillSt = () => {
      const by = new Map(); ALL.forEach((r) => r.co === F.co && r.s && by.set(r.s, (by.get(r.s) || 0) + 1));
      fst.innerHTML = '<option value="">All</option>' + [...by].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<option value="${esc(c)}">${esc(c)} (${n0(n)})</option>`).join('');
      fst.disabled = !F.co || !by.size;
    };
    const refilter = () => { page = 1; draw(); for (const k of ['matches', 'records', 'worlds', 'nationals']) if (loaded.has(k)) onTab(k); };
    fco.addEventListener('change', () => { F.co = fco.value; F.st = ''; fillSt(); refilter(); });
    fst.addEventListener('change', () => { F.st = fst.value; refilter(); });
    fq.addEventListener('input', () => { F.q = fq.value.trim(); page = 1; draw(false); });

    /* charts in the rail: plain geometry, no gradients */
    const pulse = () => {
      const P = D.pulse.slice().reverse(), W = 276, H = 92, top = Math.max(1, ...P.map((d) => d[1])), bw = W / P.length;
      $('#pulse').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line class="ax" x1="0" y1="${H - 14}" x2="${W}" y2="${H - 14}"/>${P.map(([d, c], i) => {
        const h = Math.max(1, c / top * (H - 30)), x = i * bw + 3, pk = c === top;
        return `<rect class="bar${pk ? ' pk' : ''}" x="${x}" y="${H - 14 - h}" width="${bw - 6}" height="${h}"/><text x="${x + (bw - 6) / 2}" y="${H - 16 - h - 3}" text-anchor="middle" class="${pk ? 'lbl' : ''}">${c}</text><text x="${x + (bw - 6) / 2}" y="${H - 2}" text-anchor="middle">${esc(d.split(' ')[0])}</text>`;
      }).join('')}</svg>`;
      motion(() => G.fromTo($$('#pulse rect'), { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.5, stagger: 0.03, ease: 'power3.out' }));
    };
    const hist = () => {
      const v = ALL.map((r) => r.np).filter((x) => x > 0); if (!v.length) return;
      const max = Math.max(...v), B = 24, bins = Array(B).fill(0); v.forEach((x) => bins[Math.min(B - 1, Math.floor(x / max * B))]++);
      const W = 276, H = 92, top = Math.max(...bins), bw = W / B, med = v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)];
      const mx = med / max * W;
      $('#hist').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line class="ax" x1="0" y1="${H - 14}" x2="${W}" y2="${H - 14}"/>${bins.map((c, i) => {
        const h = c ? Math.max(1, c / top * (H - 26)) : 0; return `<rect class="bar${i === B - 1 ? ' pk' : ''}" x="${i * bw + 1}" y="${H - 14 - h}" width="${bw - 2}" height="${h}"/>`;
      }).join('')}<line class="gd" x1="${mx}" y1="6" x2="${mx}" y2="${H - 14}"/><text x="${mx + 4}" y="12">median ${med.toFixed(1)}</text><text x="0" y="${H - 2}">0</text><text x="${W}" y="${H - 2}" text-anchor="end">${max.toFixed(0)}</text></svg>`;
      motion(() => G.fromTo($$('#hist rect'), { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.45, stagger: 0.015 }));
    };

    /* matches tab */
    let mPage = 1, mSeq = 0;
    const loadM = async () => {
      const el = $('#mt'), my = ++mSeq; el.innerHTML = '<p class="ld">Loading matches</p>';
      try {
        const r = await fetch(`/api/concept/${S}/matches?page=${mPage}${F.co ? '&country=' + encodeURIComponent(F.co) : ''}`).then((x) => x.json());
        if (my !== mSeq) return;
        const pages = Math.max(1, Math.ceil(r.total / 10));
        el.innerHTML = r.rows.map((m, i) => {
          const o = m.o || { p: null, tm: [] }, red = m.side === 'blue' ? o : m, blue = m.side === 'blue' ? m : o;
          const rs = red.p, bs = blue.p, rw = rs != null && bs != null && rs > bs, bw2 = rs != null && bs != null && bs > rs;
          const al = (a, c, won) => `<div class="al ${c}${won ? '' : ' lose'}">${(a.tm || []).map((t) => `<a href="${team(t.n)}">${esc(t.m)}<small>${t.n}</small></a>`).join('')}</div>`;
          const rank = (mPage - 1) * 10 + i + 1;
          return `<div class="mt-r${rank === 1 ? ' top1' : ''}"><span class="rk">${rank}</span>${al(red, 'r', rw)}
            <div class="sc"><b class="${rw ? 'w' : ''}">${rs ?? '–'}</b><i>:</i><b class="${bw2 ? 'w' : ''}">${bs ?? '–'}</b></div>${al(blue, 'b', bw2)}
            <div class="mt-e"><span>${esc(m.ev)}</span>${esc(m.no ?? m.lv)} · ${day(m.d)}</div></div>`;
        }).join('') || '<p class="ld">No matches for this filter.</p>';
        pager($('#mpg'), mPage, pages, (p) => { mPage = p; loadM(); });
        cascade($$('.mt-r', el));
      } catch { el.innerHTML = '<p class="ld">Could not load matches.</p>'; }
    };

    /* records tab: six compact panels */
    const REC = [
      { k: 'np', u: 'npOPR', h: 'Best robot', dp: 1 },
      { k: 'mx', u: 'pts', h: 'High score', dp: 0, sub: 'no fouls' },
      { k: 'uw', u: 'wins', h: 'Win streak', dp: 0, e: 'uwe', sub: 'one event' },
      { k: 'ba', u: 'OPR', h: 'Autonomous', dp: 1, e: 'bae' },
      { k: 'te', u: 'OPR', h: 'TeleOp', dp: 1 },
      { k: 'bv', u: 'pts', h: 'Best average', dp: 1, e: 'bve', sub: 'one event' },
    ];
    const drawRec = () => {
      const rows = ALL.filter(inScope);
      $('#rc').innerHTML = REC.map((R, i) => {
        const list = rows.filter((r) => r[R.k] > 0).sort((a, b) => b[R.k] - a[R.k]).slice(0, 6);
        if (!list.length) return '';
        const [t, ...rest] = list, top = t[R.k];
        return `<section class="fr" data-fr><header class="fr-h"><span class="ix">R${String(i + 1).padStart(2, '0')}</span><h2>${R.h}</h2><span class="fr-m">${R.sub || 'season'}</span></header>
          <div class="rp-b"><div><span class="badge">Record</span><div class="rp-who"><img src="${logo(t.n, t.lg)}" alt="" width="22" height="22" loading="lazy"><a href="${team(t.n)}">${esc(t.m)}</a><small>${t.n}</small></div></div>
            <div style="text-align:right"><div class="rp-v" data-to="${top}" data-dp="${R.dp}">${Number(top).toFixed(R.dp)}<small>${R.u}</small></div><div class="rp-x">${esc((R.e && t[R.e]) || t.ev || '')}</div></div></div>
          <ol class="rp-l">${rest.map((r, j) => `<li><span>${j + 2}</span><a href="${team(r.n)}">${esc(r.m)}</a><i><b style="width:${(r[R.k] / top * 100).toFixed(1)}%"></b></i><em>${Number(r[R.k]).toFixed(R.dp)}</em></li>`).join('')}</ol></section>`;
      }).join('');
      const fr = $$('#rc .fr');
      motion(() => {
        G.fromTo(fr, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.45, ease: 'power4.out', stagger: 0.07, clearProps: 'clipPath' });
        grow($$('#rc .rp-l b'));
        $$('#rc .rp-v').forEach((el) => { const to = +el.dataset.to, dp = +el.dataset.dp, u = el.querySelector('small').outerHTML, o = { v: 0 };
          G.to(o, { v: to, duration: 0.8, ease: 'power2.out', onUpdate: () => { el.innerHTML = o.v.toFixed(dp) + u; } }); });
      });
    };

    /* worlds / nationals */
    const QC = new Map();
    const qGet = (stage, region) => { const k = stage + region; if (!QC.has(k)) QC.set(k, fetch(`/api/concept/${S}/qualified?stage=${stage}&region=${encodeURIComponent(region)}`).then((x) => (x.ok ? x.json() : Promise.reject())).catch((e) => { QC.delete(k); throw e; })); return QC.get(k); };
    const CODE = new Map(); D.top.forEach((r) => r.co && r.c && CODE.set(r.co, String(r.c).toUpperCase()));
    const loadQ = async (tab) => {
      const el = $('#q-' + tab); let regions = ['All'];
      if (tab === 'nationals') {
        ALL.forEach((r) => r.co && r.c && CODE.set(r.co, String(r.c).toUpperCase()));
        if (!F.co) { el.innerHTML = '<div class="em"><b>Pick a country</b><span>Use the Country filter above.</span></div>'; return; }
        const code = CODE.get(F.co) || '', all = (await qGet('worlds', 'All').catch(() => ({ regions: [] }))).regions || [];
        if (all.includes(code)) regions = [code];
        else if (/^(US|CA)$/.test(code) && F.st) regions = all.filter((r) => r.startsWith(code + F.st));
        else { el.innerHTML = `<div class="em"><b>${/^(US|CA)$/.test(code) ? 'Pick a state' : 'No national seats listed'}</b><span>${/^(US|CA)$/.test(code) ? 'Each state runs its own championship.' : esc(F.co) + ' has no national seats from FIRST yet.'}</span></div>`; return; }
        if (!regions.length) { el.innerHTML = '<div class="em"><b>No region found</b><span>Try another state.</span></div>'; return; }
      }
      el.innerHTML = '<p class="ld">Reading seats from FIRST</p>';
      try {
        const got = await Promise.all(regions.map((r) => qGet(tab, r)));
        let rows = got.flatMap((g) => g.rows), slots = got.reduce((a, g) => a + g.slots, 0), secured = got.reduce((a, g) => a + g.secured, 0);
        if (tab === 'worlds' && F.co) { rows = rows.filter((r) => r.c === F.co); slots = rows.length; secured = rows.filter((r) => r.n).length; }
        const won = rows.filter((r) => r.n).sort((a, b) => (b.d || '').localeCompare(a.d || '') || a.ec.localeCompare(b.ec) || a.s - b.s);
        const ev = new Map(); rows.forEach((r) => { if (!ev.has(r.ec)) ev.set(r.ec, { ...r, k: 0 }); ev.get(r.ec).k++; });
        const next = [...ev.values()].filter((e) => e.a === 'upcoming').sort((a, b) => (a.d || '').localeCompare(b.d || ''));
        const played = [...ev.values()].length - next.length, pct = slots ? secured / slots * 100 : 0;
        const LG = new Map(ALL.map((r) => [r.n, r.lg])), pmax = Math.max(1, ...won.map((r) => r.p || 0));
        el.innerHTML = `<div class="g2">${`<section class="fr" data-fr><header class="fr-h"><span class="ix">01</span><h2>${tab === 'worlds' ? 'Qualified for Houston' : 'Qualified for nationals'}</h2><span class="fr-m">${tab === 'worlds' ? 'FIRST Championship' : esc(F.co) + (F.st ? ' · ' + esc(F.st) : '')}</span></header>
          <div class="qs"><dl><div><dt>Seats taken</dt><dd>${n0(secured)}/${n0(slots)}</dd></div><div><dt>Events played</dt><dd>${played}</dd></div><div><dt>To play</dt><dd>${next.length}</dd></div></dl><div class="qs-bar" data-pct="${pct.toFixed(0)}%"><b style="width:${pct.toFixed(1)}%"></b></div></div>
          <div class="tw"><table class="tb"><thead><tr><th class="rk">#</th><th>Team</th><th>Event</th><th class="hide-s">How</th><th class="n">Adv pts</th><th class="n hide-s">OPR</th></tr></thead><tbody>
          ${won.map((r, i) => `<tr><td class="rk">${i + 1}</td><td class="tm"><div class="tm-c"><img src="${logo(r.n, LG.get(r.n))}" alt="" width="22" height="22" loading="lazy"><div><a href="${team(r.n)}">${esc(r.m)}</a><small>${r.n}</small></div></div></td>
            <td><div class="ev">${flag(CODE.get(r.c))}${esc(r.ev)}<small>${day(r.d)} · seat ${r.s}</small></div></td><td class="hide-s"><span class="aw">${esc((r.aw || 'Advancement points').split(',')[0])}</span></td>
            <td class="n"><div class="bv"><i><b style="width:${((r.p || 0) / pmax * 100).toFixed(1)}%"></b></i><span>${r.p ?? '–'}</span></div></td><td class="n hide-s">${r.o != null ? r.o.toFixed(1) : '–'}</td></tr>`).join('') || '<tr><td colspan="6" class="ld">No seats won yet.</td></tr>'}
          </tbody></table></div></section>`}
          <aside class="rail"><section class="fr" data-fr><header class="fr-h"><span class="ix">02</span><h2>Still to play</h2><span class="fr-m">${next.length} events</span></header>
          <ol class="nx">${next.map((e, i) => `<li${i >= 12 ? ' hidden' : ''}><span>${day(e.d)}</span><b>${flag(CODE.get(e.c))}${esc(e.ev)}</b><em>${e.k}</em></li>`).join('')}</ol>${next.length > 12 ? `<button class="more" type="button">Show all ${next.length}</button>` : ''}</section></aside></div>`;
        const more = $('.more', el); if (more) more.onclick = () => { $$('li[hidden]', el).forEach((li) => { li.hidden = false; }); more.remove(); };
        revealFrames($$('[data-fr]', el)); cascade($$('tbody tr', el)); grow($$('.bv b, .qs-bar b', el));
      } catch { el.innerHTML = '<p class="ld">Could not read seats. Try again in a minute.</p>'; }
    };

    onTab = (name) => { if (name === 'matches') { mPage = 1; loadM(); } else if (name === 'records') { if (full) drawRec(); else $('#rc').innerHTML = '<p class="ld">Counting every team</p>'; } else if (name === 'worlds' || name === 'nationals') loadQ(name); };

    /* first paint, then the full list */
    draw(false); pulse();
    fetch(`/api/concept/${S}/teams`).then((x) => x.json()).then((rows) => {
      if (!Array.isArray(rows) || !rows.length) return;
      ALL = rows; full = true; fill(); draw(false); hist();
      if (loaded.has('records')) drawRec();
    }).catch(() => {});

    const m = /tab=(\w+)/.exec(location.hash); select(m ? m[1] : 'teams', true);
    motion(() => {
      words($('h1'));
      count($$('.ph-m dd[data-count]'));
      G.fromTo($$('.ph-m > div'), { y: 8, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.04, duration: 0.3, delay: 0.1, clearProps: 'all' });
      revealFrames($$('#p-teams [data-fr]'));
      cascade($$('#rows tr')); grow($$('#rows .bv b'));
      ScrollTrigger.batch('.rail .lr li', { start: 'top 95%', once: true, onEnter: (b) => G.fromTo(b, { x: -6, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.03, duration: 0.25 }) });
    });
  }

  /* ================================================================ *
   * TEAM PAGE
   * ================================================================ */
  if (PAGE === 'team') {
    const N = D.team;
    const mini = (t) => `<a href="${team(t.n)}" class="${t.n === N ? 'me' : ''}">${esc(t.m)}<small>${t.n}</small></a>`;
    const evList = () => {
      const el = $('#ev-list'); if (!el) return;
      el.innerHTML = D.events.map((e, k) => `<section class="fr evb" data-fr><header class="fr-h"><span class="ix">E${String(k + 1).padStart(2, '0')}</span><h2>${esc(e.name)}</h2>
        <span class="fr-m">${day(e.start)}${e.rank ? ` · rank ${e.rank}${e.of ? '/' + e.of : ''}` : ''} · ${e.w}-${e.l}-${e.t}${e.np != null ? ` · npOPR ${e.np.toFixed(1)}` : ''}</span></header>
        <div class="tw"><table class="tb mtt"><thead><tr><th>Match</th><th></th><th>Red</th><th>Blue</th><th class="n">Score</th><th class="n">RP</th></tr></thead><tbody>
        ${e.matches.map((m) => {
          const own = [{ n: N, m: D.name }, ...m.with.filter((t) => t.n !== N)];
          const red = m.side === 'red' ? own : m.vs, blue = m.side === 'red' ? m.vs : own;
          const rs = m.side === 'red' ? m.p : m.opp, bs = m.side === 'red' ? m.opp : m.p;
          // Score always red : blue, like the columns; our side is bright.
          const sc = (v, mine) => (mine ? `<b>${v ?? '–'}</b>` : `<span>${v ?? '–'}</span>`);
          return `<tr class="me"><td>${esc(m.no)}</td><td class="res ${m.res || ''}">${m.res || ''}</td>
            <td class="alc r">${red.map(mini).join('')}</td><td class="alc b">${blue.map(mini).join('')}</td>
            <td class="sc2">${sc(rs, m.side === 'red')} <span>:</span> ${sc(bs, m.side !== 'red')}</td><td class="n">${m.rp ?? '–'}</td></tr>`;
        }).join('') || '<tr><td colspan="6" class="ld">No scored matches.</td></tr>'}</tbody></table></div></section>`).join('');
    };
    const chart = () => {
      const el = $('#ch'); if (!el) return;
      const E = D.events.slice().filter((e) => e.np != null).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      if (!E.length) { el.innerHTML = '<p class="ld">No npOPR yet.</p>'; return; }
      const W = 316, H = 156, pad = 22, max = Math.max(...E.map((e) => e.np)) * 1.1, x = (i) => (E.length === 1 ? W / 2 : pad + i * (W - pad * 2) / (E.length - 1)), y = (v) => H - 20 - v / max * (H - 36);
      const pk = E.reduce((a, e, i) => (e.np > E[a].np ? i : a), 0);
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><line class="ax" x1="0" y1="${H - 20}" x2="${W}" y2="${H - 20}"/>${[0.5, 1].map((f) => `<line class="gd" x1="0" y1="${y(max / 1.1 * f)}" x2="${W}" y2="${y(max / 1.1 * f)}"/><text x="0" y="${y(max / 1.1 * f) - 3}">${(max / 1.1 * f).toFixed(0)}</text>`).join('')}
        <g class="cg"><polyline class="ln" points="${E.map((e, i) => `${x(i)},${y(e.np)}`).join(' ')}"/>${E.map((e, i) => `<circle class="dt${i === pk ? ' pk' : ''}" cx="${x(i)}" cy="${y(e.np)}" r="3.5"/>`).join('')}
        <text class="lbl" x="${x(pk)}" y="${y(E[pk].np) - 9}" text-anchor="middle">${E[pk].np.toFixed(1)}</text></g>
        ${E.map((e, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${day(e.start)}</text>`).join('')}</svg>`;
      motion(() => G.fromTo($('.cg', el), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.9, ease: 'power2.inOut', delay: 0.2 }));
    };
    const phase = () => {
      const el = $('#ps'), r = D.row; if (!el || !r) return;
      const max = Math.max(r.au, r.te, r.en, 1);
      el.innerHTML = [['Auto', r.au], ['TeleOp', r.te], ['Endgame', r.en]].map(([k, v]) => `<div><span>${k}</span><i><b style="width:${(v / max * 100).toFixed(1)}%"></b></i><em>${v.toFixed(1)}</em></div>`).join('');
      grow($$('b', el));
    };
    const tables = {
      events: () => { $('#evt').innerHTML = `<thead><tr><th>Date</th><th>Event</th><th class="n">Rank</th><th class="n">W-L-T</th><th class="n">npOPR</th><th class="n hide-s">Best</th><th class="n hide-s">Avg</th></tr></thead><tbody>${
        (D.events.length ? D.events.map((e) => `<tr><td class="n" style="text-align:left">${day(e.start)}</td><td><div class="ev">${esc(e.name)}<small>${esc(e.where || '')}</small></div></td><td class="n">${e.rank ? e.rank + (e.of ? '/' + e.of : '') : '–'}</td><td class="n wl"><b>${e.w}</b>-<s>${e.l}</s>-${e.t}</td><td class="n">${e.np != null ? e.np.toFixed(1) : '–'}</td><td class="n hide-s">${e.mx ?? '–'}</td><td class="n hide-s">${e.avg ?? '–'}</td></tr>`)
          : D.apiEvents.map((e) => `<tr><td class="n" style="text-align:left">${day(e.start)}</td><td>${esc(e.name)}</td><td class="n" colspan="5">results not loaded</td></tr>`)).join('')}</tbody>`; cascade($$('#evt tbody tr')); },
      awards: () => { $('#awt').innerHTML = `<thead><tr><th class="n" style="text-align:left">Season</th><th>Award</th><th class="hide-s">Event</th></tr></thead><tbody>${D.banners.slice().sort((a, b) => b.season - a.season).map((b) => `<tr><td class="rk">${b.season}</td><td>${esc(b.name)}${b.series > 1 ? ` <small class="badge">${b.series}</small>` : ''}</td><td class="hide-s"><div class="ev">${esc(b.event)}</div></td></tr>`).join('') || '<tr><td colspan="3" class="ld">No awards.</td></tr>'}</tbody>`; cascade($$('#awt tbody tr')); },
      seasons: () => { $('#sst').innerHTML = `<thead><tr><th class="n" style="text-align:left">Season</th><th class="n">Events</th><th class="n">W-L-T</th><th class="n">Peak npOPR</th><th class="hide-s">Awards</th></tr></thead><tbody>${D.career.map((c) => `<tr><td class="rk"><a href="/en/${c.season}/teams/${N}?concept">${c.season}</a></td><td class="n">${c.events}</td><td class="n wl"><b>${c.w}</b>-<s>${c.l}</s>-${c.t}</td><td class="n">${c.peak != null ? c.peak.toFixed(1) : '–'}</td><td class="hide-s"><span class="aw">${esc(c.awards.join(', '))}</span></td></tr>`).join('') || '<tr><td colspan="5" class="ld">No seasons.</td></tr>'}</tbody>`; cascade($$('#sst tbody tr')); },
    };
    onTab = (name) => { if (tables[name]) tables[name](); };

    evList(); chart(); phase();
    const m = /tab=(\w+)/.exec(location.hash); select(m ? m[1] : 'matches', true);
    motion(() => {
      words($('h1'));
      G.fromTo('.th-logo', { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.5, ease: 'power4.out' });
      G.fromTo($$('.st'), { y: 8, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.05, duration: 0.3, delay: 0.15, clearProps: 'all' });
      revealFrames($$('#p-matches .rail [data-fr]'));
      ScrollTrigger.batch('#ev-list .evb', { start: 'top 92%', once: true, onEnter: (b) => {
        G.fromTo(b, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.45, ease: 'power4.out', stagger: 0.08, clearProps: 'clipPath' });
        b.forEach((x) => cascade($$('tbody tr', x)));
      } });
    });
  }
})();
