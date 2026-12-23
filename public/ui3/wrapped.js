/* Wrapped: one event or the whole season as a 4:5 picture to save or send. What is on screen is the file itself.
   The picture is the run of matches: own score up, opponents down, each in the alliance colour it was played in. */
const W = 1080, H = 1350, M = 64, R = W - M, NARROW = '"Sofia Sans Condensed"', TEXT = '"Sofia Sans"';
const BG = '#0a0b0d', INK = '#f4f5f6', DIM = '#a3a9b0', LINE = 'rgba(255,255,255,.16)', SIDE = { red: '#ee3b40', blue: '#2979ff' }, OTHER = { red: '#173f86', blue: '#7d2327' };
const pic = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

async function paint(cv, d) {
  const x = cv.getContext('2d'), said = JSON.stringify(d);
  const [crest, em] = await Promise.all([pic(d.src), pic(d.em), ...[`800 80px ${NARROW}`, `500 28px ${TEXT}`, `700 28px ${TEXT}`].map((f) => document.fonts.load(f, said).catch(() => {}))]);
  const font = (size, w, f) => { x.font = `${w} ${size}px ${f}, sans-serif`; x.letterSpacing = f === NARROW ? `${-size * 0.015}px` : '0px'; };
  const text = (str, px, py, size, { c = INK, w = 500, f = TEXT, a = 'left', max = 0 } = {}) => {
    let t = String(str); x.textAlign = a; x.fillStyle = c; font(size, w, f);
    if (max && x.measureText(t).width > max) { while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    x.fillText(t, px, py); return x.measureText(t).width;
  };
  const big = (t, px, py, size, o = {}) => text(t, px, py, size, { f: NARROW, w: 800, ...o });
  /** The largest size at which the text still fits. */
  const fit = (t, from, room) => { let size = from; do font(size, 800, NARROW); while (x.measureText(t).width > room && (size -= 2) > 36); return size; };
  const face = (i, px, py, size, r) => { if (!i) return; x.save(); x.beginPath(); x.roundRect(px, py, size, size, r); x.clip(); const k = Math.min(size / i.width, size / i.height); x.drawImage(i, px + (size - i.width * k) / 2, py + (size - i.height * k) / 2, i.width * k, i.height * k); x.restore(); };

  x.fillStyle = BG; x.fillRect(0, 0, W, H);
  // Who
  face(crest, M, 60, 128, 12); const nx = crest ? M + 154 : M, room = R - 116 - nx;
  big(d.m, nx, 124, fit(d.m, 78, room), { max: room }); text(`${d.n}, ${d.place}`, nx, 172, 30, { c: DIM, max: room }); face(em, R - 88, 68, 88, 44);
  // The result, with the figures behind it
  const cx = 676, hero = d.hero.replace(/\u2013/g, '-'), hs = fit(hero, 370, cx - M - 40), base = 262 + 254; big(hero, M - hs * 0.03, base, hs);
  d.facts.forEach(([k, v], i) => { const y = 262 + i * 85; x.fillStyle = LINE; x.fillRect(cx, y - 1, R - cx, 2); text(k, cx, y + 56, 28, { c: DIM }); big(v, R, y + 60, 54, { a: 'right' }); });
  big(d.line, M, 600, fit(d.line, 60, R - M), { max: R - M }); text(d.sub, M, 646, 29, { c: DIM });
  text('Alliance score up, opponents down', R, 646, 29, { c: DIM, a: 'right' });

  // The run of matches, edge to edge
  const y0 = 716, y1 = 1226, n = d.seq.length, few = n <= 14, mid = few ? 46 : 6, step = W / n, w = step - (few ? 8 : 3), top = Math.max(...d.seq.map((q) => q[1])), low = Math.max(...d.seq.map((q) => q[2]));
  const k = (y1 - y0 - mid) / Math.max(top + low, 1), ax = y0 + top * k, num = Math.min(36, w * 0.42), best = d.seq.findIndex((q) => q[1] === top);
  d.seq.forEach(([no, a, b, side], i) => {
    const px = i * step + (step - w) / 2, c = px + w / 2, up = Math.max(3, a * k), dn = Math.max(3, b * k), by = ax + mid;
    x.fillStyle = SIDE[side]; x.fillRect(px, ax - up, w, up); x.fillStyle = OTHER[side]; x.fillRect(px, by, w, dn);
    if (!few) return void (i === best && big(a, Math.min(R, Math.max(M, c)), ax - up - 12, 40, { a: 'center' }));
    text(no, c, ax + 32, Math.min(26, w * 0.4), { a: 'center', c: a > b ? INK : DIM, w: 700 });
    big(a, c, up > num * 1.7 ? ax - up + num * 1.12 : ax - up - 10, num, { a: 'center' }); big(b, c, dn > num * 1.7 ? by + dn - num * 0.42 : by + dn + num * 0.95, num, { a: 'center' });
  });

  // Whose numbers, and what was won
  x.strokeStyle = '#eb6263'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.arc(M + 13, 1291, 11, 0, 7); x.moveTo(M + 22, 1300); x.lineTo(M + 31, 1309); x.stroke();
  const used = text('FTC Analytics', M + 46, 1308, 30, { w: 700 }); if (d.aw) text(d.aw, R, 1308, 30, { w: 700, a: 'right', c: '#f0c552', max: R - M - used - 90 });
}

export async function wrap(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  const d = JSON.parse(el.dataset.w), cv = el.querySelector('canvas'), say = el.querySelector('[aria-live]'), [save, send] = el.querySelectorAll('.wr-b button');
  await paint(cv, d); el.classList.add('ready');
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
