/* Wrapped: one event of a team, its whole season, or an event itself, each a picture to save or send. What is on screen is the file itself.
 * One flat dark sheet: no boxes, thin rules, white figures. Colour only says something: an alliance, a win or a loss, a medal, an award. */
const W = 1080, H = 1440, P = 72, Q = W - P, COL = 444, NARROW = '"Oswald"', TEXT = '"Roboto"', NO = '"Roboto Mono"', AW = '"Roboto Slab"';
const C = { bg: '#0d0d0d', line: 'rgba(255,255,255,.16)', ink: '#fff', dim: '#a6a6a6', win: '#3ccb7f', loss: '#ff6b6f', al: { red: '#e8363b', blue: '#1f62ea' }, say: { red: '#ff4d52', blue: '#5b93ff' }, gold: '#f0c552', medal: ['#f0c552', '#cfd4d8', '#d98a4e'], auto: '#fff', tele: '#7d868d' };
const pic = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); setTimeout(ok, 9000, null); i.src = src; });
const place = (r) => C.medal[+String(r).replace('#', '') - 1] ?? C.ink;

/** The few strokes every card is made of. */
function pen(x, img) {
  // Four text sizes on a card: 28 to read, 38 and 50 for figures, 64 for the name. A long name turns narrower before it turns smaller, so names of one group keep one height.
  const snap = (n) => (n < 24 ? n : n < 34 ? 28 : n < 47 ? 38 : n < 60 ? 50 : n);
  const text = (s, px, y, size, { c = C.ink, w = 500, f = TEXT, a = 'left', max = 0, min = size, edge, k: cap = size } = {}) => {
    size = Math.min(snap(size), cap < size ? cap : Infinity); min = Math.min(min, size); let k = 'normal'; const face = (n) => { x.font = `${w} ${Math.floor(n)}px ${f}, sans-serif`; x.fontStretch = k; };
    let t = String(s).replace(/"([^"]*)"/g, '“$1”').replace(/'/g, '’').replace(' - FIRST Tech Challenge', ''); x.textAlign = a; x.fillStyle = c; face(size);
    if (max) for (const v of ['semi-condensed', 'condensed']) if (x.measureText(t).width > max) { k = v; face(size); }
    if (max && min < size) face(Math.max(min, Math.min(size, size * max / x.measureText(t).width)));
    if (max && x.measureText(t).width > max) { while (t.length > 1 && x.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    const m = x.measureText(t); x.fillText(t, edge ? px + m.actualBoundingBoxLeft : px, y); x.fontStretch = 'normal'; return m.width;
  };
  /** The size every name of a group can share: [name, room] each, so one long name does not stand out as the only small one. */
  const share = (list, size) => { const n = snap(size); x.font = `600 ${n}px ${NARROW}, sans-serif`; return Math.max(23, Math.floor(Math.min(n, ...list.map(([s, room]) => n * room / x.measureText(s).width)))); };
  const big = (s, px, y, size, o = {}) => text(s, px, y, size, { f: NARROW, w: 600, ...o });
  const box = (px, y, w, h, c, r = 0) => { x.fillStyle = c; x.beginPath(); x.roundRect(px, y, w, h, r); x.fill(); };
  const face = (t, px, y, s) => { const i = img.get(t.src); if (!i) { box(px, y, s, s, '#2b3036', 6); big(t.m.slice(0, 1), px + s / 2, y + s * 0.72, s * 0.62, { a: 'center' }); return; } x.save(); x.beginPath(); x.roundRect(px, y, s, s, 6); x.clip(); let k = Math.max(s / i.width, s / i.height); if (k > 3) { k = 2.5; box(px, y, s, s, '#1c1f22'); } x.drawImage(i, px + (s - i.width * k) / 2, y + (s - i.height * k) / 2, i.width * k, i.height * k); x.restore(); };
  /** Pieces of one line, each [text, size, colour, weight, narrow]; from the left, or ending at px. Returns the width. */
  const run = (list, px, y, right) => { const air = (t) => (/^ \S/.test(t) ? 5 : 0), w = (([t, n, , wt = 500, nar]) => { x.font = `${wt} ${snap(n)}px ${nar ? NARROW : TEXT}, sans-serif`; return x.measureText(t).width + air(t); }), all = list.reduce((a, v) => a + w(v), 0); let at = right ? px - all : px; for (const v of list) { const n = w(v); text(v[0], at + air(v[0]), y, v[1], { c: v[2] ?? C.ink, w: v[3] ?? 500, f: v[4] ? NARROW : TEXT }); at += n; } return all; };
  /** An award as a pennant, the way they hang in a pit. */
  const pennant = ([word, sup, gold], px, y) => { x.font = `600 28px ${AW}, serif`; const w = x.measureText(word).width + (sup ? 42 : 0) + 28, ink = gold ? '#14110a' : '#0b0d10';
    x.fillStyle = gold ? C.gold : '#dfe3e6'; x.beginPath(); x.moveTo(px, y); x.lineTo(px + w, y); x.lineTo(px + w, y + 44); x.lineTo(px + w / 2, y + 37); x.lineTo(px, y + 44); x.fill(); const n = text(word, px + 14, y + 29, 25, { f: AW, w: 600, c: ink }); if (sup) text(sup, px + 19 + n, y + 21, 17, { f: AW, w: 600, c: ink }); return w; };
  const label = (t, px, y, max = 0) => text(t, px, y + 26, 28, { c: C.dim, max, min: 24 });
  return { text, big, box, face, run, pennant, label, share };
}

/** The best match: its teams on both sides, the score between them, one line split by points and, when FIRST gave it, what the points came from. */
const matchBlock = ({ text, big, box, face, run, label, share }, b, title, note, cut) => [cut ? 292 : 206, (y) => {
  label(title, P, y); text(note, Q, y + 26, 28, { a: 'right', c: C.dim, max: 560, min: 24 });
  const top = b.red.s === b.blue.s ? '' : b.red.s > b.blue.s ? 'red' : 'blue', sum = Math.max(b.red.s + b.blue.s, 1), w = (Q - P - 6) * b.red.s / sum;
  const room = (c) => { const w = big(b[c].s, -4000, 0, 84); return Math.min(250, W / 2 - 98 - P - w); }, k = share(['red', 'blue'].flatMap((c) => b[c].t.slice(0, 2).map((t) => [t.m, room(c)])), 26);
  ['red', 'blue'].forEach((c, i) => {
    const sw = big(b[c].s, W / 2 + (i ? 14 : -14), y + 140, 84, { a: i ? 'left' : 'right', c: c === top ? C.say[c] : top ? C.dim : C.ink });
    const l = b[c].t.slice(0, 2); l.forEach((t, j) => { const ty = y + (l.length > 1 ? 56 + j * 58 : 85); face(t, i ? Q - 46 : P, ty, 46); text(t.m, i ? Q - 60 : P + 60, ty + 32, 26, { f: NARROW, w: 600, a: i ? 'right' : 'left', max: Math.min(250, W / 2 - 98 - P - sw), min: 22, k }); });
    box(i ? P + w + 6 : P, y + 190, i ? Q - P - 6 - w : w, 8, C.al[c], 2);
    if (cut) { const px = i ? W / 2 + 90 : P; cut[c].forEach(([k, v], j) => run([[String(v), 32, C.ink, 600, 1], [` ${k}`, 26, C.dim]], px + (j % 2 ? 190 : 0), y + 238 + (j > 1 ? 42 : 0))); }
  });
}];

/** Sections one under another with a thin rule between them; what is left of the sheet goes into the gaps. */
function flow({ box }, top, list) {
  list = list.filter(Boolean); const gap = Math.min(124, (H - 116 - top - list.reduce((a, [h]) => a + h, 0)) / list.length); let y = top;
  for (const [h, paint] of list) { box(P, y + gap / 2 - 1, Q - P, 1.5, C.line); y += gap; paint(y); y += h; }
}
function frame(x, { text, box }, img, d, right) {
  box(0, 0, W, H, C.bg); x.imageSmoothingQuality = 'high';
  const em = img.get(d.em); if (em) { const k = Math.min(210 / em.width, 150 / em.height); x.drawImage(em, Q - em.width * k, 60, em.width * k, em.height * k); }
  const f = H - 50; x.strokeStyle = C.ink; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.arc(P + 12, f - 12, 10, 0, 7); x.moveTo(P + 20, f - 4); x.lineTo(P + 28, f + 4); x.stroke(); text('ftcanalytics.kz', P + 42, f, 29, { w: 600 }); text(right, Q, f, 26, { a: 'right', c: C.dim, max: 620, min: 22 });
}

/** A team: its season, or one event of it. */
function draw(x, d, img, cut) {
  const p = pen(x, img), { text, big, box, face, run, pennant, label, share } = p; frame(x, p, img, d, d.card);
  face(d, P, 60, 128); const nx = P + 156, nm = Q - 240 - nx, fl = img.get(d.flag);
  big(d.m, nx, 112, 64, { max: nm, min: 40 }); let px = nx + text(d.n, nx, 152, 30, { f: NO, w: 600 }) + 14; if (fl) { x.drawImage(fl, px, 129, 36, 36 * fl.height / fl.width); px += 48; } text(d.st, px, 152, 30, { c: C.dim }); text(d.title, nx, 190, 28, { c: C.dim, max: nm, min: 23 });
  const figures = (list, y) => list.forEach(([k, v, of], i) => { const w = (Q - P) / list.length, at = P + i * w; label(k, at, y, w - 12); run([...(Array.isArray(v) ? wl(v, 50) : [[String(v), 50, String(v)[0] === '#' ? place(v) : C.ink, 600, 1]]), [of ? ` ${of}` : '', 26, C.dim]], at, y + 82); });
  const wl = ([w, l, t], size) => [[String(w), size, C.win, 600, 1], ['–', size, C.dim, 600, 1], [String(l), size, l ? C.loss : C.ink, 600, 1], ...(t ? [['–', size, C.dim, 600, 1], [String(t), size, C.ink, 600, 1]] : [])];
  const hero = [d.phase ? 298 : 214, (y) => {
    label(d.hero[0], P, y); big(d.hero[1], P, y + 194, 176, { max: 520, min: 110, edge: 1 });
    d.places.forEach(([k, r, of], i) => { const ty = y + 74 + i * 60, w = text(k, 620, ty, 29, { w: 600, max: 210, min: 24 }), n = big(of ? `#${r}` : r, Q, ty + 4, 50, { a: 'right', c: of ? place(r) : C.ink }); x.font = `500 26px ${TEXT}, sans-serif`; if (of && x.measureText(`of ${of}`).width < Q - n - 646 - w) text(`of ${of}`, 632 + w, ty, 26, { c: C.dim }); });
    if (d.phase) { const [[a, ar], [t, tr]] = d.phase, w = (Q - P - 6) * a / Math.max(a + t, 0.1), rk = (r) => (r ? [[`  #${r}`, 29, place(r), 600], [' in world', 27, C.dim]] : []); box(P, y + 236, w, 8, C.auto, 2); box(P + w + 6, y + 236, Q - P - 6 - w, 8, C.tele, 2);
      run([[a.toFixed(1), 38, C.ink, 600, 1], [' Auto', 27, C.dim], ...rk(ar)], P, y + 290); run([[t.toFixed(1), 38, C.ink, 600, 1], [' TeleOp + End', 27, C.dim], ...rk(tr)], Q, y + 290, 1); }
  }];
  const season = d.season && [88, (y) => figures(d.season.facts, y)];
  // Scores of every match in the order they were played: a green line under a win, a red one under a loss.
  const n = d.parts.reduce((a, v) => a + v.seq.length, 0), step = Math.min(118, (Q - P - (d.parts.length - 1) * 36) / Math.max(n, 1));
  const parts = d.parts.length && [d.figures.length ? 232 : 112, (y) => { let at = P; for (const v of d.parts) { const w = Math.max(v.seq.length * step, d.parts.length > 1 ? 200 : 0); const t = label(v.title, at, y); run([['  ', 28], ...wl(v.wl, 34)], at + t, y + 28); v.seq.forEach(([r, s], i) => { const cx = at + i * step; big(s, cx, y + 84, step < 90 ? 28 : 38, { w: 600 }); box(cx, y + 98, step - 10, 6, r === 'W' ? C.win : r === 'L' ? C.loss : C.dim, 2); }); at += w + 36; } if (d.figures.length) figures(d.figures, y + 146); }];
  const mates = d.mates.length && [68, (y) => d.mates.forEach(([k, t, note], i) => { const at = P + i * (COL + 48), full = d.mates.length === 1, r = text(note, full ? Q : at + COL, y + 58, 26, { a: 'right', c: C.dim }); face(t, at, y, 66); text(k, at + 84, y + 24, 26, { c: C.dim }); text(t.m, at + 84, y + 58, 31, { f: NARROW, w: 600, max: (full ? Q - P : COL) - 100 - r, min: 24 }); })];
  const ev = d.season?.bars ?? [], bars = ev.length && [ev.length === 1 ? 82 : ev.some((b) => b.tags.length) ? 214 : 160, (y) => { if (ev.length === 1) { const [b] = ev; label('Event', P, y); let tx = Q; for (const t of [...b.tags].reverse()) { x.font = `600 28px ${AW}, serif`; tx -= x.measureText(t[0]).width + (t[1] ? 42 : 0) + 28; pennant(t, tx, y + 36); tx -= 12; } const r = run([...wl(b.wl, 28), [b.rank ? `  #${b.rank}` : '', 28, C.dim]], -4000, 0); run([...wl(b.wl, 28), [b.rank ? `  #${b.rank}` : '', 28, C.dim]], P + text(b.m, P, y + 68, 28, { f: NARROW, w: 600, max: tx - P - r - 40, min: 24 }) + 20, y + 68); return; } label('npOPR at each event', P, y); const g = 28, w = (Q - P - g * (ev.length - 1)) / ev.length, hi = Math.max(...ev.map((b) => b.v)), k = share(ev.map((b) => [b.m, w]), 26);
    ev.forEach((b, i) => { const at = P + i * (w + g); big(b.v.toFixed(1).replace('-', '−'), at, y + 78, 42); box(at, y + 92, w, 6, 'rgba(255,255,255,.12)', 2); box(at, y + 92, Math.max(6, w * b.v / hi), 6, b.v === hi ? C.ink : '#7d868d', 2); text(b.m, at, y + 128, 26, { f: NARROW, w: 600, max: w, min: 23, k }); run([...wl(b.wl, 26), [b.rank && w > 200 ? `  #${b.rank}` : '', 26, C.dim]], at, y + 160);
      let tx = at; for (const t of b.tags) { x.font = `600 28px ${AW}, serif`; const tw = x.measureText(t[0]).width + (t[1] ? 42 : 0) + 28; if (tx + tw > at + w + 1) break; tx += pennant(t, tx, y + 176) + 8; } }); }];
  const tags = d.tags.length && [44, (y) => { let tx = P + text('Awards', P, y + 30, 28, { c: C.dim }) + 24; for (const t of d.tags) { x.font = `600 28px ${AW}, serif`; if (tx + x.measureText(t[0]).width + 72 > Q) break; tx += pennant(t, tx, y) + 12; } }];
  flow(p, 214, [hero, season, parts, d.best && matchBlock(p, d.best, d.best.label, d.best.note, d.season ? null : cut), mates, bars, tags]);
}

/** An event: who won, who goes on, who scored best. */
function drawEvent(x, d, img, cut) {
  const p = pen(x, img), { text, big, box, face, label, share } = p; frame(x, p, img, d, d.count); const fl = img.get(d.flag);
  big(d.m, P, 116, 68, { max: Q - P - 240, min: 38 }); if (fl) x.drawImage(fl, P, 136, 38, 38 * fl.height / fl.width); text(d.where, P + (fl ? 52 : 0), 160, 29, { max: 610, min: 24 }); text(d.when, P, 198, 28, { c: C.dim, max: 670, min: 24 });
  const k = d.go?.rows.length ?? 0, RH = k > 8 ? 46 : d.go ? 50 : 58, X2 = P + COL + 48;
  const list = (at, y, title, rows, k) => { label(title, at, y, COL); rows.forEach(([t, v, n], i) => { const ty = y + 46 + i * RH, r = big(v, at + COL, ty + 35, 36, { a: 'right' }); text(n, at, ty + 33, 29, { c: C.dim }); face(t, at + 44, ty, 46); text(t.m, at + 106, ty + 33, 29, { f: NARROW, w: 600, max: COL - 122 - r, min: 23, k }); }); };
  const two = (title, unit, rows) => { const n = Math.ceil(rows.length / 2), h = 34 + RH * n; return n && [h, (y) => { text(unit, Q, y + 26, 28, { a: 'right', c: C.dim }); const k = share(rows.map(([t, v]) => [t.m, COL - 122 - big(v, -4000, 0, 36)]), 29); list(P, y, title, rows.slice(0, n), k); if (rows[n]) list(X2, y, '', rows.slice(n), k); }]; };
  const team = (t, at, y, s, w, n) => { face(t, at, y, s); text(t.m, at + s + 18, y + s / 2 - 1, n, { f: NARROW, w: 600, max: w - s - 18, min: 24 }); text(t.n, at + s + 18, y + s / 2 + 29, 26, { f: NO, w: 400, c: C.dim }); };
  // Winners over finalists on the left, the Inspire places on the right: space alone holds them apart.
  const [win, fin] = d.sides, [one, ...next] = d.inspire, most = Math.max(...d.sides.map((v) => v.t.length), 2), S = most > 2 && k > 4 ? 52 : most > 2 || k > 8 ? 60 : 72, half = 44 + most * (S + 14) - 14, GAP = k > 4 ? 40 : 56;
  const side = (title, v, y, at = P) => { label(title, at, y); v.t.forEach((t, i) => team(t, at, y + 44 + i * (S + 14), S, COL, 32)); };
  const inspire = (at, y) => {
    const [n, t] = one, solo = !next.length, s = solo ? 220 : half - 44, tx = solo ? at : at + s + 22, ty = solo ? y + 44 + s + 48 : y + 44 + s / 2 - 22; label('Inspire Award', at, y); face(t, at, y + 44, s);
    big(['1st', '2nd', '3rd'][n - 1], tx, ty, 50, { c: C.medal[n - 1] }); text(t.m, tx, ty + 42, 32, { f: NARROW, w: 600, max: at + COL - tx, min: 22 }); text(t.n, tx, ty + 76, 26, { f: NO, w: 400, c: C.dim });
    next.slice(0, 2).forEach(([m, u], i) => { const ry = y + half + GAP + 44 + i * (S + 14), w = big(['1st', '2nd', '3rd'][m - 1], at + COL, ry + S / 2 + 13, 36, { a: 'right', c: C.dim }); team(u, at, ry, S, COL - w - 16, 30); });
  };
  // Without an Inspire winner and an advance list the pairs stand side by side, so no half of the card is empty.
  const podium = win && fin && !one ? [half, (y) => { side('Winning Alliance', win, y); side('Finalist Alliance', fin, y, X2); }] : (win || one) && [win && !fin && !next.length ? Math.max(half, one ? 400 : 0) : half * 2 + GAP, (y) => {
    if (win) side('Winning Alliance', win, y); if (fin) side('Finalist Alliance', fin, y + half + GAP); if (one) inspire(win ? X2 : P, y);
  }];
  flow(p, 218, [
    podium,
    two('Best npOPR', 'points per match', d.top.slice(0, d.go ? 4 : 10)),
    d.go && two(d.go.title, d.go.title.startsWith('Most') ? '' : 'advancement points', d.go.rows),
    d.best && matchBlock(p, d.best, 'Highest score', d.best.no, null),
  ]);
}

/** Regions: the record on top, the places after it below. One country shows its own best matches. */
function drawRegion(x, d, img) {
  const p = pen(x, img), { text, big, face, label, share } = p, [one, ...rest] = d.rows, fl = img.get(d.flag), X2 = P + COL + 48; frame(x, p, img, d, d.card);
  big(d.m, P, 116, 68, { max: Q - P - 240, min: 38 }); if (fl) x.drawImage(fl, P, 136, 38, 38 * fl.height / fl.width); text(d.sub, P + (fl ? 52 : 0), 160, 29, { max: 610, min: 24 }); text(`Ranked by ${d.col === 'With penalty' ? 'score with penalty' : d.col === 'No penalty' ? 'score, no penalty' : d.col}`, P, 198, 28, { c: C.dim });
  const mark = (r, at, y, w) => { const f = img.get(r.flag); if (f) x.drawImage(f, at, y, w, w * f.height / f.width); return f ? w + 14 : 0; };
  const hero = [274, (y) => {
    label(one.m ? 'Best region' : 'Record', P, y); big(one.v, P, y + 188, 168, { max: COL, edge: 1 }); text(one.ev, P, y + 234, 28, { max: COL, min: 24 }); text(one.when, P, y + 270, 28, { c: C.dim, max: COL });
    let ty = y; if (one.m) { const f = mark(one, X2, y + 4, 56), w = big(one.m, X2 + f, y + 42, 50, { max: COL - f, min: 28 }); if (one.st) text(one.st, X2 + f + w + 14, y + 42, 28, { c: C.dim, max: COL - f - w - 14, min: 24 }); ty += 74; }
    const n = one.t.length, s = n > 2 ? 54 : 76, k = share(one.t.map((t) => [t.m, COL - s - 18]), 32); one.t.forEach((t, i) => { const at = ty + i * (s + 14); face(t, X2, at, s); text(t.m, X2 + s + 18, at + s / 2 - 1, 32, { f: NARROW, w: 600, max: COL - s - 18, min: 22, k }); text(t.n, X2 + s + 18, at + s / 2 + 27, 26, { f: NO, w: 400, c: C.dim }); });
  }];
  const figures = [82, (y) => one.figures.forEach(([k, v], i) => { const at = P + i * (Q - P) / 4; label(k, at, y); big(v, at, y + 80, 50, { c: k === d.col ? C.ink : C.dim }); })];
  const RH = 54, lead = d.best ? 0 : 230, room = Q - P - 44 - lead - 84, short = (r) => room / r.t.length - 72, k = share(rest.flatMap((r) => r.t.map((t) => [t.m, short(r)])), 29);
  const places = rest.length && [RH * rest.length - 8, (y) => rest.forEach((r, i) => { const ry = y + i * RH; text(r.k, P, ry + 33, 29, { c: C.dim });
    if (lead) { const f = mark(r, P + 44, ry + 8, 40); text(r.m, P + 44 + f, ry + 33, 29, { w: 600, max: lead - f - 16, min: 23 }); }
    r.t.forEach((t, j) => { const at = P + 44 + lead + j * room / r.t.length; face(t, at, ry, 44); text(t.m, at + 54, ry + 33, 29, { f: NARROW, w: 600, max: short(r), min: 22, k: Math.max(k, 25) }); }); big(r.v, Q, ry + 36, 38, { a: 'right' }); })];
  const b = one.match; flow(p, 218, [hero, figures, rest.length < 6 && b.red?.s != null && b.blue?.s != null && b.red.t.length && b.blue.t.length ? matchBlock(p, b, 'The match', '', null) : null, places]);
}

/** Where the points of a match came from: auto, teleop, endgame and the other side's fouls. */
async function breakdown(b, season) {
  if (!b?.key) return null;
  const j = await fetch(`/api/concept/${season}/match?event=${encodeURIComponent(b.ec)}&key=${encodeURIComponent(b.key)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!j?.red || !j.blue) return null;
  const of = (a, rival) => { const end = a.end ?? a.parts.filter(([k]) => /park|ascent|ascend|endgame|hang|climb|level|base/i.test(k) && !/auto/i.test(k)).reduce((s, v) => s + v[1], 0); return [['Auto', a.auto], ['TeleOp', a.teleop - end], ['Endgame', end], ['Penalty', rival.foulPts]]; };
  return j.red.total === b.red.s && j.blue.total === b.blue.s ? { red: of(j.red, j.blue), blue: of(j.blue, j.red) } : null;
}

const sides = (b) => (b ? [...b.red.t, ...b.blue.t] : []);
export async function wrap(el) {
  if (el.dataset.done) return; el.dataset.done = 1;
  const d = JSON.parse(el.dataset.w), cv = el.querySelector('canvas'), say = el.querySelector('[aria-live]'), [save, send] = el.querySelectorAll('.wr-b button'), img = new Map();
  const ev = d.kind === 'event', reg = d.kind === 'region', all = reg ? [d.em, d.flag, ...d.rows.flatMap((r) => [r.flag, ...r.t.map((t) => t.src)]), ...sides(d.rows[0].match).map((t) => t.src)] : ev ? [d.em, d.flag, ...d.sides.flatMap((s) => s.t), ...[...d.inspire.map((v) => v[1]), ...(d.go?.rows ?? []).map((v) => v[0]), ...d.top.map((v) => v[0])], ...sides(d.best)].map((t) => t?.src ?? t) : [d.src, d.em, d.flag, ...sides(d.best).map((t) => t.src), ...d.mates.map((m) => m[1].src)], said = JSON.stringify(d);
  const cut = ev || reg ? null : breakdown(d.best, d.season_);
  await Promise.all([...new Set(all)].filter(Boolean).map(async (s) => img.set(s, await pic(s))).concat([`600 60px ${NARROW}`, `600 28px ${TEXT}`, `600 30px ${NARROW}`, `500 30px ${TEXT}`, `600 30px ${TEXT}`, `600 30px ${NO}`, `400 30px ${NO}`, `600 30px ${AW}`].map((f) => document.fonts.load(f, said).catch(() => {}))));
  cv.width = W; cv.height = H; const x = cv.getContext('2d'); if (reg) drawRegion(x, d, img); else if (ev) drawEvent(x, d, img); else draw(x, d, img, await cut); el.classList.add('ready');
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
