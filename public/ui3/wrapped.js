/* Wrapped: one event or the whole season as a 4:5 picture to save or send. What is on screen is the file itself. */
const W = 1080, H = 1350, M = 64, R = W - M, ink = '#f4f6f7', dim = '#9aa3a7', line = '#2a2e31', gold = '#f0c552', good = '#4fae3f', red = '#ee3b40', blue = '#2979ff';
const PH = { Auto: '#4b8bea', TeleOp: '#46a98c', Endgame: '#d9713c' }, NARROW = '"Sofia Sans Condensed"', TEXT = '"Sofia Sans"';
const pic = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

async function paint(cv, d) {
  const x = cv.getContext('2d'), people = [...(d.red?.t ?? []), ...(d.blue?.t ?? []), ...(d.mate ? [d.mate] : [])];
  const all = JSON.stringify(d);
  const [crest, em, ...pics] = await Promise.all([pic(d.src), pic(d.em), ...people.map((t) => pic(t.src)), ...[`700 80px ${NARROW}`, `400 28px ${TEXT}`, `600 28px ${TEXT}`].map((f) => document.fonts.load(f, all).catch(() => {}))]);
  const img = new Map(people.map((t, i) => [t, pics[i]]));
  const text = (s, px, py, size, { c = ink, w = 600, f = TEXT, a = 'left', max = 0 } = {}) => {
    s = String(s); x.textAlign = a; x.fillStyle = c; x.font = `${w} ${size}px ${f}, sans-serif`;
    if (max && x.measureText(s).width > max) { while (s.length > 1 && x.measureText(`${s}…`).width > max) s = s.slice(0, -1); s = `${s.trimEnd()}…`; }
    x.fillText(s, px, py); return x.measureText(s).width;
  };
  const big = (s, px, py, size, o = {}) => text(s, px, py, size, { f: NARROW, w: 700, ...o });
  const box = (px, py, w, h, r, c) => { x.fillStyle = c; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); };
  const rule = (py) => box(M, py, R - M, 2, 0, line);
  const face = (i, px, py, s, r) => { if (!i) return; x.save(); x.beginPath(); x.roundRect(px, py, s, s, r); x.clip(); const k = Math.min(s / i.width, s / i.height); x.drawImage(i, px + (s - i.width * k) / 2, py + (s - i.height * k) / 2, i.width * k, i.height * k); x.restore(); };
  const phases = (py) => {
    const sum = d.parts.reduce((a, p) => a + Math.max(0, p[1]), 0); if (!sum) return;
    let px = M; for (const [k, v] of d.parts) { const w = (Math.max(0, v) / sum) * (R - M); if (w > 4) box(px, py, w - 4, 22, 3, PH[k]); px += w; }
    px = M; for (const [k, v] of d.parts) { box(px, py + 47, 16, 16, 3, PH[k]); px += 28; px += text(k, px, py + 64, 28, { w: 400, c: dim }) + 10; px += text(v, px, py + 64, 28) + 44; }
    text('OPR by phase', R, py + 64, 28, { w: 400, c: dim, a: 'right' });
  };
  const strip = (py) => { const n = d.seq.length, w = Math.min(120, (R - M + 6) / n - 6); d.seq.forEach(([no, r], i) => { const px = M + i * (w + 6); box(px, py, w, 46, 4, r === 'W' ? good : r === 'L' ? red : '#4a5054'); if (w > 44) text(no, px + w / 2, py + 33, 26, { a: 'center', c: '#fff' }); }); };
  const facts = (py) => d.facts.forEach(([k, v, s], i) => { const px = M + (i * (R - M)) / d.facts.length; text(k, px, py, 28, { w: 400, c: dim }); big(v, px, py + 72, 78); if (s) text(s, px, py + 110, 26, { w: 400, c: dim }); });

  x.fillStyle = '#0a0b0d'; x.fillRect(0, 0, W, H);
  face(crest, M, M, 132, 14); face(em, R - 104, M + 14, 104, 52);
  const nx = crest ? M + 164 : M, room = R - 130 - nx; let size = 92; x.font = `700 ${size}px ${NARROW}`; while (size > 52 && x.measureText(d.m).width > room) x.font = `700 ${(size -= 4)}px ${NARROW}`;
  big(d.m, nx, M + 74, size, { max: room }); const nw = text(d.n, nx, M + 122, 34); text(d.place, nx + nw + 16, M + 122, 34, { w: 400, c: dim, max: room - nw - 16 });
  rule(226);
  big(d.title, M, 288, 54, { max: R - M }); text(d.sub, M, 330, 28, { w: 400, c: dim, max: R - M });

  if (d.red) {
    text(`Best match, ${d.no}`, M, 396, 28); if (d.clean != null) text(`${d.clean} points without fouls`, R, 396, 28, { w: 400, c: dim, a: 'right' });
    const mid = W / 2; for (const [s, px, c, a, tx] of [['red', M, red, 'right', mid - 36], ['blue', mid + 3, blue, 'left', mid + 36]]) {
      x.globalAlpha = d.win && d.win !== s ? 0.38 : 1; box(px, 416, mid - M - 3, 190, 6, c); x.globalAlpha = 1; big(d[s].s, tx, 572, 184, { a, c: '#fff' });
      d[s].t.slice(0, 3).forEach((t, i) => { const y = 626 + i * 54, l = a === 'left'; face(img.get(t), l ? mid + 3 : mid - 47, y, 44, 5); text(t.m, l ? mid + 63 : mid - 63, y + 33, 32, { a, w: t.n === d.n ? 700 : 400, c: t.n === d.n ? ink : '#c5ccd0', max: 390 }); });
    }
    text(d.rec, M, 802, 28); strip(820); facts(930); rule(1066); phases(1092);
  } else {
    big(d.np, M - 4, 548, 216); text('npOPR', M, 610, 34, { w: 400, c: dim });
    d.ranks.forEach(([k, v, of], i) => { const y = 418 + i * 76; text(k, 590, y, 30, { w: 400, c: dim, max: 210 }); const w = text(` of ${of}`, R, y, 26, { a: 'right', w: 400, c: dim }); big(`#${v}`, R - w, y, 56, { a: 'right', c: i || v > 1 ? ink : '#eb6263' }); });
    phases(650); facts(780); rule(918);
    if (d.bars.length > 1) { text('npOPR by event', M, 966, 28); const top = Math.max(...d.bars.map((b) => b[1]), 1), n = d.bars.length, w = (R - M + 16) / n - 16;
      d.bars.forEach(([k, v], i) => { const h = Math.max(4, (Math.max(0, v) / top) * 110), px = M + i * (w + 16); box(px, 1134 - h, w, h, 4, v === top ? '#eb6263' : '#4a5054'); text(v, px + w / 2, 1122 - h, 26, { a: 'center' }); text(k, px + w / 2, 1166, 24, { a: 'center', w: 400, c: dim, max: w }); }); }
    else { text(d.rec, M, 966, 28); strip(984); if (d.mate) { face(img.get(d.mate), M, 1066, 72, 8); text(d.mate.m, M + 92, 1096, 32, { max: 560 }); text(`Best partner, ${d.mate.note}`, M + 92, 1132, 26, { w: 400, c: dim }); } }
  }
  if (d.aw.length) { let px = M; for (const [k, note] of d.aw) { x.font = `600 32px ${TEXT}`; const need = x.measureText(k).width; if (px + need > R) break; px += text(k, px, 1230, 32, { c: k === 'Inspire' ? gold : ink }) + 10; if (note) { x.font = `400 26px ${TEXT}`; if (px + x.measureText(note).width < R) px += text(note, px, 1230, 26, { w: 400, c: dim }); } px += 34; } }
  rule(1262);
  x.strokeStyle = '#eb6263'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.arc(M + 19, 1301, 15, 0, 7); x.moveTo(M + 31, 1313); x.lineTo(M + 43, 1325); x.stroke();
  big('FTC Analytics', M + 62, 1318, 42); text('@ftcanalytics', R, 1316, 30, { a: 'right', w: 400, c: dim });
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
