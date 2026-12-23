/* Wrapped: one event or the whole season as a 4:5 poster to save or send. What is on screen is the file itself. */
const W = 1080, H = 1350, M = 72, R = W - M, NARROW = '"Sofia Sans Condensed"', TEXT = '"Sofia Sans"';
const pic = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** The poster wears the team's own colour: the strongest hue of its logo, set to a depth its text can be read on. */
function colours(img) {
  const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }), hues = new Array(24).fill(0), sat = new Array(24).fill(0);
  if (img) { x.drawImage(img, 0, 0, 48, 48); const p = x.getImageData(0, 0, 48, 48).data;
    for (let i = 0; i < p.length; i += 4) { const [r, g, b] = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255], hi = Math.max(r, g, b), d = hi - Math.min(r, g, b); if (p[i + 3] < 128 || d < 0.12) continue;
      const h = (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 4, k = Math.round(h) % 24; hues[k] += d; sat[k] += d * (d / hi); } }
  const top = Math.max(...hues); if (top < 12) return { bg: '#23272b', ink: '#ffffff', rgb: '255,255,255' };
  const k = hues.indexOf(top), h = k * 15, st = Math.round(Math.min(0.82, Math.max(0.5, sat[k] / top)) * 100);
  return h >= 40 && h <= 75 ? { bg: `hsl(${h} ${st}% 58%)`, ink: '#14110a', rgb: '20,17,10' } : { bg: `hsl(${h} ${st}% ${h > 75 && h < 200 ? 25 : 33}%)`, ink: '#ffffff', rgb: '255,255,255' };
}

async function paint(cv, d) {
  const x = cv.getContext('2d'), said = JSON.stringify(d);
  const [crest, em] = await Promise.all([pic(d.src), pic(d.em), ...[`800 80px ${NARROW}`, `500 28px ${TEXT}`, `700 28px ${TEXT}`].map((f) => document.fonts.load(f, said).catch(() => {}))]);
  const { bg, ink, rgb } = colours(crest), soft = `rgba(${rgb},.74)`;
  const font = (size, w, f) => { x.font = `${w} ${size}px ${f}, sans-serif`; x.letterSpacing = f === NARROW ? `${-size * 0.022}px` : '0px'; };
  const text = (str, px, py, size, { c = ink, w = 500, f = TEXT, a = 'left', max = 0 } = {}) => {
    let t = String(str); x.textAlign = a; x.fillStyle = c; font(size, w, f);
    if (max && x.measureText(t).width > max) { while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    x.fillText(t, px, py); return x.measureText(t).width;
  };
  const big = (t, px, py, size, o = {}) => text(t, px, py, size, { f: NARROW, w: 800, ...o });
  /** The largest size at which the text still fits. */
  const fit = (t, from, room) => { let size = from; do font(size, 800, NARROW); while (x.measureText(t).width > room && (size -= 4) > 40); return size; };
  const box = (px, py, w, h, r, c) => { x.fillStyle = c; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); };
  const face = (i, px, py, size, r) => { if (!i) return; x.save(); x.beginPath(); x.roundRect(px, py, size, size, r); x.clip(); const k = Math.min(size / i.width, size / i.height); x.drawImage(i, px + (size - i.width * k) / 2, py + (size - i.height * k) / 2, i.width * k, i.height * k); x.restore(); };

  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  // Who
  face(crest, M, M, 120, 16); const nx = crest ? M + 148 : M, room = R - 128 - nx;
  big(d.m, nx, M + 64, fit(d.m, 76, room), { max: room }); text(`${d.n}, ${d.place}`, nx, M + 108, 30, { c: soft, max: room }); face(em, R - 100, M + 10, 100, 50);
  // The one figure
  const hero = d.hero.replace(/\u2013/g, '-'), hs = fit(hero, 520, R - M + 10); big(hero, M - hs * 0.03, 246 + hs * 0.71, hs);
  const hy = 246 + hs * 0.71 + 78, ls = Math.max(44, fit(d.line, 62, R - M)); big(d.line, M, hy, ls, { w: 700, max: R - M }); text(d.sub, M, hy + 46, 30, { c: soft, max: 520 });
  const kw = text('Opponents', R, hy + 46, 27, { c: soft, a: 'right' }), kx = R - kw - 30; box(kx, hy + 25, 20, 22, 4, `rgba(${rgb},.3)`); const aw = text('Alliance', kx - 24, hy + 46, 27, { c: soft, a: 'right' }); box(kx - 54 - aw, hy + 25, 20, 22, 4, ink);
  // Every match: this alliance beside the other one
  const y0 = 1058, y1 = hy + 130, n = d.seq.length, step = (R - M) / n, w = Math.min(64, (step - (n > 20 ? 4 : 14)) / 2), max = Math.max(...d.seq.flatMap((q) => [q[1], q[2]]), 1), best = d.seq.findIndex((q) => q[1] === Math.max(...d.seq.map((z) => z[1])));
  d.seq.forEach(([no, a, b], i) => {
    const px = M + i * step, h = (v) => Math.max(4, (v / max) * (y0 - y1));
    box(px, y0 - h(a), w, h(a), Math.min(5, w / 3), ink); box(px + w + 3, y0 - h(b), w, h(b), Math.min(5, w / 3), `rgba(${rgb},.3)`);
    if (n <= 12) { text(a, px + w / 2, y0 - h(a) - 12, 27, { w: 700, a: 'center' }); text(no, px + w, y0 + 36, 25, { c: soft, a: 'center' }); }
    else if (i === best) text(a, Math.max(px + w / 2, M + 22), y0 - h(a) - 12, 27, { w: 700, a: 'center' });
  });
  // Three facts
  d.facts.forEach(([k, v], i) => { const px = M + (i * (R - M)) / 3; text(k, px, 1158, 27, { c: soft }); big(v, px, 1224, 68, { max: (R - M) / 3 - 20 }); });
  // Whose numbers, and what was won
  x.strokeStyle = ink; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.arc(M + 13, 1287, 11, 0, 7); x.moveTo(M + 22, 1296); x.lineTo(M + 31, 1305); x.stroke();
  const used = text('FTC Analytics', M + 46, 1304, 30, { w: 700 }); if (d.aw) text(d.aw, R, 1304, 30, { w: 700, a: 'right', max: R - M - used - 90 });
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
