/* Wrapped: an event or a season told in full-screen stories, one fact each. Every screen is drawn at 1080x1920, so any of them can be saved or sent. */
const W = 1080, H = 1920, M = 84, F = '"Sofia Sans Condensed"';
const C = { ink: '#0c0d10', paper: '#f6f4ee', yellow: '#ffd21f', red: '#ee2f36', blue: '#1c5cff', coral: '#ff7a5c', green: '#13b07c', orange: '#ff8a1f' };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const pics = new Map(), pic = (src) => { if (!src) return Promise.resolve(null); if (!pics.has(src)) pics.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; })); return pics.get(src); };
const clamp = (v) => Math.min(1, Math.max(0, v)), out = (p) => 1 - (1 - clamp(p)) ** 4, pop = (p) => { const q = clamp(p) - 1; return p <= 0 ? 0 : 1 + 2.2 * q ** 3 + 1.2 * q ** 2; }, num = (v) => Math.round(v).toLocaleString('en-US'), many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** Drawing tools bound to one canvas and one moment `t` (seconds since the screen opened). */
function tools(x, t, img) {
  const font = (size) => { x.font = `800 ${size}px ${F}, sans-serif`; x.letterSpacing = `${-size * 0.02}px`; };
  const fit = (s, size, max) => { font(size); const w = x.measureText(s).width; return w > max ? size * max / w : size; };
  const fill = (c, a = 0, b = 0, w = W, h = H) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  /** A line of type that rises out of its own baseline. */
  const line = (s, y, size, { c = C.ink, at = 0, a = 'left', px = a === 'center' ? W / 2 : a === 'right' ? W - M : M, max = W - 2 * M } = {}) => {
    const k = fit(s, size, max), e = out((t - at) / 0.6); if (!e) return k;
    x.save(); x.beginPath(); x.rect(0, y - k * 0.86, W, k * 1.12); x.clip(); font(k); x.textAlign = a; x.fillStyle = c; x.fillText(s, px, y + (1 - e) * k * 1.1); x.restore(); return k;
  };
  const shape = (kind, cx, cy, r) => { x.beginPath(); if (kind === 'hex') for (let i = 0; i < 6; i++) x.lineTo(cx + r * Math.sin(i * Math.PI / 3), cy - r * Math.cos(i * Math.PI / 3)); else if (kind === 'square') x.rect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8); else x.arc(cx, cy, r, 0, 7); x.closePath(); };
  /** A team's logo cut to a shape; without a logo, its number. */
  const crest = (tm, kind, cx, cy, r) => {
    if (r <= 0) return; const i = img.get(tm.src); x.save(); shape(kind, cx, cy, r); x.fillStyle = '#fff'; x.fill(); x.clip();
    if (i) { const k = 2 * r / Math.min(i.width, i.height) * (kind === 'square' ? 0.9 : 1); x.drawImage(i, cx - i.width * k / 2, cy - i.height * k / 2, i.width * k, i.height * k); }
    else { const k = fit(String(tm.n), r, r * 1.5); font(k); x.fillStyle = C.ink; x.textAlign = 'center'; x.fillText(tm.n, cx, cy + k * 0.34); } x.restore();
  };
  return { x, t, font, fit, fill, line, shape, crest };
}

/** The screens this team has something to say on: [length, spoken text, draw]. */
function screens(d) {
  const S = [], n = d.seq.length, win = d.seq.filter((q) => q[1] > q[2]).length, me = { n: d.n, src: d.src }, kind = d.season === 2026 ? 'hex' : 'circle';
  S.push([4.5, `${d.m}. ${d.title}`, ({ fill, line, shape, crest, x, t }) => {
    fill(C.yellow); const r = 236, dx = r * Math.sqrt(3), dy = r * 1.5, cx = W / 2, cy = 760;
    [[-1, 0, C.red], [1, 0, C.blue], [-0.5, -1, C.ink], [0.5, -1, C.paper], [-0.5, 1, C.paper], [0.5, 1, C.ink], [-1.5, -1, C.blue], [1.5, -1, C.red], [-1.5, 1, C.red], [1.5, 1, C.blue]].forEach(([a, b, c], i) => { const k = pop((t - 0.35 - i * 0.05) / 0.6); if (k > 0) { shape(kind, cx + a * dx * (0.6 + 0.4 * k), cy + b * dy * (0.6 + 0.4 * k), r * 0.96 * k); x.fillStyle = c; x.fill(); } });
    crest(me, kind, cx, cy, r * 1.04 * pop(t / 0.6));
    const k = line(d.m, 1500, 230, { at: 0.8 }); line(d.title, 1500 + Math.max(110, k * 0.62), 100, { at: 1 }); line(d.sub, 1740, 58, { at: 1.15 });
  }]);
  S.push([5, `${many(n, 'match', 'matches')}, ${many(win, 'win', 'wins')}`, ({ fill, line, shape, font, x, t }) => {
    fill(C.paper); line(many(n, 'match', 'matches'), 400, 230); line(many(win, 'win', 'wins'), 620, 230, { at: 0.35 + n * 0.05, c: win * 2 > n ? C.green : C.ink });
    const cols = n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : n <= 42 ? 6 : 8, rows = Math.ceil(n / cols), cell = Math.min((W - 2 * M) / cols, 1120 / rows), x0 = M + cell * 0.45, y0 = 1260 - rows * cell / 2 + cell / 2;
    d.seq.forEach(([, a, b, side], i) => {
      const k = pop((t - 0.3 - i * 0.05) / 0.45); if (k <= 0) return; const cx = x0 + (i % cols) * cell, cy = y0 + Math.floor(i / cols) * cell, r = cell * 0.44 * k, c = side === 'red' ? C.red : C.blue;
      shape(side === 'red' ? 'square' : 'circle', cx, cy, a > b ? r : r * 0.95); if (a > b) { x.fillStyle = c; x.fill(); } else { x.strokeStyle = c; x.lineWidth = cell * 0.045; x.stroke(); }
      font(cell * 0.38 * k); x.textAlign = 'center'; x.fillStyle = a > b ? '#fff' : c; x.fillText(a, cx, cy + cell * 0.13 * k);
    });
  }]);
  const b = d.best;
  S.push([5.5, `Best match, ${b.no}: ${b.red.s} to ${b.blue.s}`, ({ fill, line, crest, font, x, t }) => {
    fill(C.ink); const e = out(t / 0.7), go = out((t - 0.5) / 1.5), mid = H / 2 + 40;
    [['red', C.red, -W * (1 - e), 0, mid - 70], ['blue', C.blue, W * (1 - e), mid + 70, H - mid - 70]].forEach(([side, c, dx, y, h], i) => {
      fill(c, dx, y, W, h); const s = b[side], base = i ? y + 420 : h - 60; font(520); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(Math.round(s.s * go), M - 14 + dx, base);
      s.t.forEach((tm, j) => { const cy = i ? base + 130 + j * 128 : base - 520 + (j - 1) * 128, k = pop((t - 1.1 - j * 0.12) / 0.5); crest(tm, 'circle', M + 50, cy, 50 * k); line(tm.m, cy + 26, 76, { c: '#fff', px: M + 126, at: 1.1 + j * 0.12, max: W - 2 * M - 126 }); });
    });
    line(`Best match, ${b.no}`, mid + 30, 88, { c: C.yellow, at: 0.7 });
  }]);
  if (d.rank) { const { pos, of, line: where } = d.rank;
    S.push([6, `Number ${pos} of ${of} ${where}`, ({ fill, line, font, x, t }) => {
      fill(C.ink); const y0 = 900, area = H - y0, cols = Math.ceil(Math.sqrt(of * W / area)), step = W / cols, r = step * 0.33, my = Math.max(r, 36), at = (i) => [step * (0.5 + i % cols), y0 + step * (0.5 + Math.floor(i / cols))], [ox, oy] = at(pos - 1);
      const z = Math.exp(Math.log(Math.max(1, 330 / my)) * (1 - out((t - 0.7) / 2.2))), k = 1 - out((t - 0.7) / 2.2), tx = ox + (W / 2 - ox) * k, ty = oy + (H / 2 - oy) * k;
      x.save(); x.translate(tx, ty); x.scale(z, z); x.translate(-ox, -oy); x.fillStyle = '#5b6470'; x.beginPath(); for (let i = 0; i < of; i++) if (i !== pos - 1) { const [a, c] = at(i); x.moveTo(a + r, c); x.arc(a, c, r, 0, 7); } x.fill();
      x.fillStyle = C.yellow; x.beginPath(); x.arc(Math.max(ox, my + 14), Math.max(oy, y0 + my), my * pop(t / 0.5), 0, 7); x.fill(); x.restore();
      if (k < 0.45) { line(`#${num(1 + (pos - 1 + k * (of - pos)))}`, 610, 520, { c: C.yellow, at: 1.1 }); line(`of ${num(of)} ${where}`, 750, 100, { c: '#fff', at: 1.4 }); }
    }]); }
  const sum = d.parts.reduce((a, p) => a + p[1], 0), top = d.parts.reduce((a, p) => (p[1] > a[1] ? p : a), ['', 0]);
  if (sum > 0) S.push([5.5, `npOPR ${d.np}. ${Math.round(top[1] / sum * 100)}% of it came in ${top[0]}`, ({ fill, line, font, x, t }) => {
    fill(C.paper); line(`${Math.round(top[1] / sum * 100)}%`, 480, 380); line(`of its ${d.np} npOPR`, 610, 104, { at: 0.2 }); line(`came in ${top[0]}`, 720, 104, { at: 0.3 });
    const y0 = 800, room = H - y0, low = 150, tall = d.parts.map((p) => Math.max(low, p[1] / sum * room)), over = tall.reduce((a, v) => a + v, 0) - room, hi = Math.max(...tall); let y = y0;
    d.parts.forEach(([name, v], i) => { const h = tall[i] === hi ? tall[i] - over : tall[i], e = out((t - 0.5 - i * 0.2) / 0.8); fill([C.blue, C.green, C.orange][i], -W * (1 - e), y, W, h + 1);
      const s = Math.min(230, h * 0.72), base = y + h / 2 + s * 0.34; line(name, base, Math.min(130, s), { c: i === 2 ? C.ink : '#fff', at: 0.9 + i * 0.2 }); line((v * out((t - 0.9 - i * 0.2) / 1)).toFixed(1), base, s, { c: i === 2 ? C.ink : '#fff', a: 'right', at: 0.9 + i * 0.2 }); y += h; });
  }]);
  if (d.mate) S.push([5, `Best partner: ${d.mate.m}, ${many(d.mate.k, 'match', 'matches')} together, ${d.mate.s} points a match`, ({ fill, line, crest, t }) => {
    fill(C.coral); const e = out(t / 0.8), hit = pop((t - 0.55) / 0.5), r = 290; crest(me, 'circle', -r + (W / 2 - 226 + r) * e, 800, r - 14 * (hit - 1)); crest(d.mate, 'circle', W + r - (W / 2 - 226 + r) * e, 800, r + 14 * (hit - 1));
    line('Best partner', 390, 130, { at: 0.2 }); line(d.mate.m, 1400, 230, { at: 0.8 }); line(`${d.mate.s} points a match`, 1570, 120, { at: 1 }); line(`${many(d.mate.k, 'match', 'matches')} together, ${many(d.mate.w, 'win', 'wins')}`, 1710, 96, { at: 1.15 });
  }]);
  if (d.aw.length) S.push([5, `Awards: ${d.aw.join(', ')}`, ({ fill, fit, line, t }) => {
    fill(C.blue); const a = d.aw.slice(0, 6), size = Math.min(400, 1200 / a.length); fill(C.yellow, 0, 0, W, 470 * out(t / 0.6)); line(many(d.aw.length, 'award', 'awards'), 400, 190, { at: 0.35 });
    const tall = a.map((v) => fit(v, size, W - 2 * M)); let y = 1830 - tall.reduce((p, v) => p + v * 0.98, 0); a.forEach((v, i) => { y += tall[i] * 0.98; line(v, y - tall[i] * 0.12, tall[i], { c: '#fff', at: 0.7 + i * 0.25 }); });
  }]);
  S.push([9, `${d.m}, ${d.title}: ${d.rec}`, ({ fill, line, crest, font, x, t }) => {
    fill(C.ink); const box = (c, a, b, w, h, i) => { const e = out((t - i * 0.09) / 0.6); fill(c, a, b + (1 - e) * 500, w, h * (e > 0 ? 1 : 0)); };
    const cell = (k, v, px, y, max, c, at, size = 210) => { line(k, y, 54, { c, px, at, max }); line(v, y + 40 + size * 0.74, size, { c, px, at: at + 0.1, max }); }, half = W / 2, w = half - 100;
    box(C.yellow, 0, 0, W, 640, 0); crest(me, kind, M + 110, 310, 118 * pop((t - 0.2) / 0.5)); line(d.m, 330, 130, { px: M + 260, max: W - 2 * M - 260, at: 0.3 }); line(d.title, 400, 60, { px: M + 260, max: W - 2 * M - 260, at: 0.4 }); line(`${d.n}, ${d.place}`, 550, 54, { at: 0.45 });
    box(C.red, 0, 640, half, 390, 1); cell('Record', d.rec, 56, 740, w, '#fff', 0.5); box(C.blue, half, 640, half, 390, 2); cell('npOPR', d.np, half + 56, 740, w, '#fff', 0.55);
    box(C.paper, 0, 1030, half, 390, 3); cell(d.rank ? d.rank.short : 'Matches', d.rank ? `#${num(d.rank.pos)}` : String(n), 56, 1130, w, C.ink, 0.6); box(C.green, half, 1030, half, 390, 4); cell('Best match', `${b.own}-${b.opp}`, half + 56, 1130, w, C.ink, 0.65);
    box(C.coral, 0, 1420, W, 280, 5); cell(d.mate ? 'Best partner' : 'Matches', d.mate ? d.mate.m : String(n), 56, 1510, W - 112, C.ink, 0.7, 130);
    line('FTC Analytics', 1830, 76, { c: '#fff', px: 56, at: 0.8, max: 420 }); if (d.aw.length) line(d.aw.slice(0, 2).join(', '), 1830, 60, { c: C.yellow, a: 'right', px: W - 56, at: 0.85, max: 500 });
  }]);
  return S;
}

async function ready(d) {
  const all = [d.src, d.mate?.src, ...d.best.red.t.map((v) => v.src), ...d.best.blue.t.map((v) => v.src)].filter(Boolean), img = new Map();
  await Promise.all([document.fonts.load(`800 80px ${F}`, JSON.stringify(d)).catch(() => {}), ...all.map(async (s) => img.set(s, await pic(s)))]);
  return { list: screens(d), img };
}
const show = (cv, fn, t, img) => { const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); fn(tools(x, t, img)); };

/** The first screen, standing still, as the cover in the event's tab. */
export async function wrap(el) { const { list, img } = await ready(JSON.parse(el.dataset.w)); show(el.querySelector('canvas'), list[0][2], 99, img); el.classList.add('ready'); }

let box;
/** Open the stories full screen. */
export async function play(d) {
  const { list, img } = await ready(d);
  if (!box) {
    box = document.createElement('dialog'); box.className = 'ws'; box.setAttribute('aria-label', 'Wrapped');
    const ic = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${p}"/></svg>`;
    box.innerHTML = `<div class="ws-f"><canvas width="${W}" height="${H}" aria-hidden="true"></canvas><div class="ws-n" aria-hidden="true"></div><button class="ws-l" type="button" aria-label="Previous"></button><button class="ws-r" type="button" aria-label="Next"></button><button class="ws-p" type="button"><span>${ic('M9 5v14M15 5v14')}</span><span>${ic('M8 5l11 7-11 7z')}</span></button><button class="ws-x" type="button" aria-label="Close">${ic('M6 6l12 12M18 6L6 18')}</button></div><div class="ws-a"><button type="button">Download</button><button type="button">Share</button></div><p class="sr" aria-live="polite"></p><p class="ws-m" role="status"></p>`;
    document.body.append(box); box.addEventListener('close', () => box.stop());
  }
  const q = (s) => box.querySelector(s), cv = q('canvas'), bars = q('.ws-n'), hold = q('.ws-p'), msg = q('.ws-m'), [save, send] = box.querySelectorAll('.ws-a button');
  let at = 0, t = 0, was = 0, off = still.matches, raf;
  bars.innerHTML = list.map(() => '<i><b></b></i>').join('');
  const state = () => { box.classList.toggle('off', off); hold.setAttribute('aria-label', off ? 'Play' : 'Pause'); };
  const go = (i) => { at = Math.min(list.length - 1, Math.max(0, i)); t = still.matches ? 99 : 0; msg.textContent = ''; q('[aria-live]').textContent = list[at][1]; };
  const tick = (now) => {
    raf = requestAnimationFrame(tick); const dt = Math.min(0.05, (now - was) / 1000); was = now; if (!off) t += dt;
    const len = list[at][0]; if (!off && t > len) { if (at < list.length - 1) go(at + 1); else { off = true; t = 99; state(); } }
    show(cv, list[at][2], t, img); [...bars.children].forEach((b, i) => { b.firstChild.style.transform = `scaleX(${i < at ? 1 : i > at ? 0 : clamp(t / len)})`; });
  };
  const step = (n) => { if (n < 0 && t > 1.2 && t < 99) return go(at); go(at + n); };
  q('.ws-l').onclick = () => step(-1); q('.ws-r').onclick = () => step(1); q('.ws-x').onclick = () => box.close(); box.onclick = (e) => { if (e.target === box) box.close(); };
  hold.onclick = () => { off = !off; if (!off && at === list.length - 1 && t > list[at][0]) go(0); state(); };
  box.onkeydown = (e) => { if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); };
  const name = `${d.n}-${d.title}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), file = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; show(c, list[at][2], 99, img); return new Promise((ok) => c.toBlob(ok, 'image/png')); };
  save.onclick = async () => { const a = document.createElement('a'), n = at + 1; a.href = URL.createObjectURL(await file()); a.download = `${name}-${n}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  send.onclick = async () => {
    try {
      const files = [new File([await file()], `${name}.png`, { type: 'image/png' })];
      if (navigator.canShare?.({ files })) await navigator.share({ files, title: `${d.m}, ${d.title}` });
      else { await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0] })]); msg.textContent = 'Picture copied. Paste it into a chat.'; }
    } catch (e) { if (e.name !== 'AbortError') msg.textContent = 'This browser cannot share pictures. Use Download.'; }
  };
  box.stop?.(); box.stop = () => cancelAnimationFrame(raf); go(0); state(); if (!box.open) box.showModal(); was = performance.now(); raf = requestAnimationFrame(tick);
}
