/* Wrapped: the season or one event of a team as a single dense picture to save or send. What is on screen is the file itself. */
const W = 1080, M = 44, P = 32, R = W - M - P, L = M + P, NARROW = '"Sofia Sans Condensed"', TEXT = '"Sofia Sans"';
const C = { bg: '#0b0c0e', panel: '#15171a', line: 'rgba(255,255,255,.11)', ink: '#f4f5f6', dim: '#a4abb2', red: '#ff4a4e', win: '#3ccb7f', loss: '#4a2226', al: { red: '#e8363b', blue: '#2b74ff' }, gold: '#f0c552' };
const pic = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** Draws the card and returns the height it needs. */
function draw(x, d, img, H) {
  const font = (size, w, f) => { x.font = `${w} ${size}px ${f}, sans-serif`; };
  const text = (s, px, y, size, { c = C.ink, w = 500, f = TEXT, a = 'left', max = 0 } = {}) => {
    let t = String(s); x.textAlign = a; x.fillStyle = c; font(size, w, f);
    if (max && x.measureText(t).width > max) { while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    x.fillText(t, px, y); return x.measureText(t).width;
  };
  const big = (s, px, y, size, o = {}) => text(s, px, y, size, { f: NARROW, w: 800, ...o });
  const box = (px, y, w, h, c, r = 8) => { x.fillStyle = c; x.beginPath(); x.roundRect(px, y, w, h, r); x.fill(); };
  const panel = (y, h, px = M, w = W - 2 * M) => { box(px, y, w, h, C.panel, 14); x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.roundRect(px + 1, y + 1, w - 2, h - 2, 13); x.stroke(); };
  const rule = (y, a = L, b = R) => { x.fillStyle = C.line; x.fillRect(a, y, b - a, 2); };
  const face = (src, px, y, s, r = 8) => { const i = img.get(src); if (!i) { box(px, y, s, s, '#262a2f', r); return; } x.save(); x.beginPath(); x.roundRect(px, y, s, s, r); x.clip(); const k = Math.max(s / i.width, s / i.height); x.drawImage(i, px + (s - i.width * k) / 2, y + (s - i.height * k) / 2, i.width * k, i.height * k); x.restore(); };
  /** One number per team, its name after it; the card's own team is brighter. */
  const team = (t, px, y, max) => { face(t.src, px, y - 27, 36, 6); const w = big(t.n, px + 48, y, 30, { w: 700 }); text(t.m, px + 58 + w, y, 26, { c: t.n === d.n ? C.ink : C.dim, max: max - 58 - w }); };
  const tiles = (seq, y) => { const n = seq.length, g = n > 20 ? 4 : 8, w = (R - L - g * (n - 1)) / n; seq.forEach(([no, r], i) => { const px = L + i * (w + g); box(px, y, w, 40, r === 'W' ? C.win : r === 'L' ? C.loss : '#33383e', 6); if (w > 34) big(no, px + w / 2, y + 28, Math.min(24, w * 0.5), { a: 'center', w: 700, c: r === 'W' ? '#06200f' : '#ffc9cb' }); }); };
  /** The best match as a scoreboard with both alliances beside it. */
  const match = (b, y) => {
    text(b.label, L, y + 8, 26, { c: C.dim }); text(b.note, R, y + 8, 26, { c: C.dim, a: 'right' }); const mid = W / 2, bw = 132, t = y + 28;
    ['red', 'blue'].forEach((s, i) => { const px = i ? mid + 3 : mid - 3 - bw; x.globalAlpha = b.win === s || !b.win ? 1 : 0.42; box(px, t, bw, 92, C.al[s], 6); x.globalAlpha = 1; big(b[s].s, px + bw / 2, t + 68, 64, { a: 'center' }); });
    b.red.t.forEach((v, i) => team(v, L, t + 38 + i * 44, mid - bw - 24 - L)); b.blue.t.forEach((v, i) => team(v, mid + bw + 24, t + 38 + i * 44, R - mid - bw - 24)); return t + 92;
  };
  const figures = (list, y) => { const w = (R - L) / list.length; list.forEach(([k, v, s], i) => { const px = L + i * w; text(k, px, y + 8, 26, { c: C.dim }); const n = big(v, px, y + 66, 58, { c: i ? C.ink : C.red }); if (s) text(s, px + n + 10, y + 66, 26, { c: C.dim }); }); return y + 66; };

  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  // Who, and what this card is about
  face(d.src, M, 44, 140, 16); let px = M + 168; px += big(d.n, px, 90, 64, { c: C.red }) + 18; const fl = img.get(d.flag); if (fl) { x.drawImage(fl, px, 58, 44, 44 * fl.height / fl.width); px += 56; } text(d.st, px, 88, 30, { w: 600 });
  big(d.m, M + 168, 140, 48, { max: 560 }); text(d.title, M + 168, 180, 30, { c: C.dim, max: 600 });
  x.strokeStyle = '#eb6263'; x.lineWidth = 5; x.lineCap = 'round'; const fw = big('FTC Analytics', W - M, 82, 40, { a: 'right' }), gx = W - M - fw - 40; x.beginPath(); x.arc(gx + 10, 66, 10, 0, 7); x.moveTo(gx + 18, 74); x.lineTo(gx + 26, 82); x.stroke();
  const em = img.get(d.em); if (em) { const k = Math.min(200 / em.width, 84 / em.height); x.drawImage(em, W - M - em.width * k, 102, em.width * k, em.height * k); } else text(d.sub, W - M, 124, 28, { a: 'right', c: C.dim });
  let y = 214; if (em || d.where) { text([d.where, d.when].filter(Boolean).join(', '), M, y + 18, 26, { c: C.dim, max: W - 2 * M }); y += 44; }

  // The season's best figures and where they stand
  if (d.table.length) {
    const h = 74 + d.table.reduce((a, _, i) => a + (i ? 66 : 96), 0); panel(y, h); const n = d.cols.length, x0 = 460, w = (R - x0) / n;
    text('Season best', L, y + 46, 26, { c: C.dim }); d.cols.forEach(([k, of], i) => { const cx = x0 + w * (i + 0.5); font(26, 600, TEXT); const a = Math.min(x.measureText(k).width, w - 100); font(26, 500, TEXT); const b = x.measureText(of).width, s = cx - (a + b + 10) / 2; text(k, s, y + 46, 26, { w: 600, max: w - 90 }); text(of, s + a + 10, y + 46, 26, { c: C.dim }); });
    let ry = y + 72; d.table.forEach(([v, k, places], r) => { const rh = r ? 66 : 96, base = ry + (r ? 46 : 70); rule(ry); const vw = big(v, L, base, r ? 42 : 76, { c: r ? C.ink : C.red }); text(k, L + vw + 12, base, 28, { c: C.dim }); places.forEach((p, i) => big(p ? `#${p}` : '–', x0 + w * (i + 0.5), base, r ? 38 : places.some((v) => v?.length > 3) ? 46 : 60, { a: 'center', c: p === '1' ? C.gold : C.ink })); ry += rh; });
    for (let i = 0; i < n; i++) { x.fillStyle = C.line; x.fillRect(x0 + w * i, y + 72, 2, h - 74); } y += h + 16;
  }
  // One panel per part of the event, or one for the season
  for (const s of d.parts) {
    const fh = s.figures.length ? 104 : 0, h = 128 + fh + (s.best ? 168 : 0); panel(y, h); big(s.title, L, y + 48, 36); const rw = big(s.rec, R, y + 48, 36, { a: 'right' }); text(s.role, R - rw - 16, y + 48, 26, { a: 'right', c: C.dim }); tiles(s.seq, y + 68);
    let ry = y + 146; if (fh) { figures(s.figures, ry); ry += fh; } if (s.best) { rule(ry - 16); match(s.best, ry + 16); } y += h + 16;
  }
  if (d.mates.length) { const g = 16, w = (W - 2 * M - g * (d.mates.length - 1)) / d.mates.length; d.mates.forEach(([k, t, a], i) => { const p0 = M + i * (w + g); panel(y, 140, p0, w); text(k, p0 + P, y + 46, 26, { c: C.dim }); face(t.src, p0 + P, y + 66, 50, 8); big(t.n, p0 + P + 64, y + 88, 32, { w: 700 }); text(t.m, p0 + P + 64, y + 116, 25, { c: C.dim, max: w - 2 * P - 64 }); text(a, p0 + w - P, y + 88, 26, { a: 'right', w: 600 }); }); y += 156; }
  if (d.bars.length) {
    const n = d.bars.length, g = 14, w = (R - L - g * (n - 1)) / n, top = Math.max(...d.bars.map((b) => b[1])), tall = 120, h = 260; panel(y, h); text('npOPR by event', L, y + 46, 26, { c: C.dim });
    d.bars.forEach(([name, v, aw], i) => { const p0 = L + i * (w + g), bh = Math.max(8, v / top * tall), by = y + h - 60 - bh, best = v === top; box(p0, by, w, bh, best ? C.red : '#3b4148', 6); big(v.toFixed(1), p0 + w / 2, by - 10, 32, { a: 'center', c: best ? C.ink : C.dim }); if (aw && w > 110 && bh > 44) text(aw, p0 + w / 2, by + 34, 23, { a: 'center', w: 700, c: best ? '#1c0607' : C.gold, max: w - 16 }); text(name, p0 + w / 2, y + h - 24, 22, { a: 'center', c: C.dim, max: w }); });
    y += h + 16;
  }
  if (d.aw) { panel(y, 72); const w = text('Awards', L, y + 46, 26, { c: C.dim }); text(d.aw, L + w + 24, y + 46, 28, { w: 700, c: C.gold, max: R - L - w - 24 }); y += 88; }
  text('ftcanalytics.kz', W / 2, y + 26, 28, { a: 'center', w: 600, c: C.dim }); return y + 58;
}

const sides = (b) => (b ? [...b.red.t, ...b.blue.t] : []);
export async function wrap(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  const d = JSON.parse(el.dataset.w), cv = el.querySelector('canvas'), say = el.querySelector('[aria-live]'), [save, send] = el.querySelectorAll('.wr-b button'), img = new Map();
  const all = [d.src, d.em, d.flag, ...d.parts.flatMap((p) => sides(p.best).map((t) => t.src)), ...d.mates.map((m) => m[1].src)], said = JSON.stringify(d);
  await Promise.all([...new Set(all)].filter(Boolean).map(async (s) => img.set(s, await pic(s))).concat([`800 60px ${NARROW}`, `700 30px ${NARROW}`, `500 28px ${TEXT}`, `700 28px ${TEXT}`].map((f) => document.fonts.load(f, said).catch(() => {}))));
  const x = cv.getContext('2d'); const h = Math.ceil(draw(x, d, img, 10)); cv.width = W; cv.height = h; cv.style.aspectRatio = `${W} / ${h}`; draw(x, d, img, h); el.classList.add('ready');
  const name = `${d.n}-${d.title}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png', blob = () => new Promise((ok) => cv.toBlob(ok, 'image/png'));
  save.addEventListener('click', async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  send.addEventListener('click', async () => {
    try {
      const files = [new File([await blob()], name, { type: 'image/png' })];
      if (navigator.canShare?.({ files })) await navigator.share({ files, title: `${d.m}, ${d.title}` });
      else { await navigator.clipboard.write([new ClipboardItem({ 'image/png': files[0] })]); say.textContent = 'Picture copied. Paste it into a chat.'; }
    } catch (e) { if (e.name !== 'AbortError') say.textContent = 'This browser cannot share pictures. Use Download.'; }
  });
}
