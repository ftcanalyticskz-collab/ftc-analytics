/* The world in relief, every country cut out of its own flag and as high as its number.
 * It stays still on the screen behind a page. three.js on a computer; the same map drawn flat on a phone, or where WebGL is missing. */
import { stage, tween, calm, atlas, rayFrom, wide } from './stage.js';
import { groups, flagged } from './flag-map.js';
const NS = 'http://www.w3.org/2000/svg', LAND = 0x484848, SIDE = 0x262626, LIT = 0xe4e6e8, SHADE = 0x757a80;
const ground = () => (document.documentElement.classList.contains('light') ? [0xc6cdd1, 0xa3acb1] : [LAND, SIDE]);
const world = () => fetch('/ui3/world.json').then((r) => { if (!r.ok) throw new Error('world'); return r.json(); });
const rings = (d) => d.split(/(?=M)/).filter(Boolean).map((s) => { const n = s.match(/-?[\d.]+/g).map(Number), p = []; for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]); return p; }).filter((p) => p.length > 3);
const boxOf = (ps) => { const x = ps.map((p) => p[0]), y = ps.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
/** The box of a country's mainland: Alaska and the islands do not pull the camera away. */
const home = (d) => { const all = rings(d).map(boxOf), size = (b) => (b[2] - b[0]) * (b[3] - b[1]); return all.sort((a, b) => size(b) - size(a))[0]; };
/** Longitude and latitude in the units of world.json. */
const at = (lon, lat) => [(lon + 180) / 0.36, (84 - lat) * 440 / 142];

/** The kit both maps are cut with. Edges carry the colour of the flag at that point, a shade darker, so a country reads as one solid piece. */
function cutter(s, root) {
  const { T } = s, load = new T.TextureLoader(), uv = (v, i) => new T.Vector2(v[i * 3], v[i * 3 + 1]), UVGenerator = { generateTopUV: (g, v, a, b, c) => [uv(v, a), uv(v, b), uv(v, c)], generateSideWallUV: (g, v, a, b, c, d) => [uv(v, a), uv(v, b), uv(v, c), uv(v, d)] };
  const solid = (d) => { const m = new T.Mesh(new T.ExtrudeGeometry(rings(d).map((r) => new T.Shape(r.map(([x, y]) => new T.Vector2(x - 500, 220 - y)))), { depth: 1, bevelEnabled: false, UVGenerator }), ground().map((color) => new T.MeshBasicMaterial({ color }))); m.scale.z = 0.8; root.add(m); return m; };
  // The flag covers the box of the country, cut at the sides or at the top, never stretched.
  const flag = (m, g, code, done) => load.load(`/flags/${code.toLowerCase()}-960.webp`, (t) => { const w = g.x1 - g.x0, h = g.y1 - g.y0, k = t.image.width / t.image.height, W1 = Math.max(w, h * k), H1 = W1 / k; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(1 / W1, 1 / H1); t.offset.set(0.5 - ((g.x0 + g.x1) / 2 - 500) / W1, 0.5 - (220 - (g.y0 + g.y1) / 2) / H1); for (const f of m.material) { f.map = t; f.needsUpdate = true; } done(); });
  return { solid, flag };
}

/** set(Map of country -> { n, c }) raises the countries: a number and a flag code. `to`: the one country a page is about, `code` its flag, `pin`: [lon, lat] in it. */
export async function relief(host, { to = '', code = '', pin = null } = {}) {
  const W = await world(), one = to && W[atlas(to)] ? atlas(to) : '';
  if (!wide.matches) return flat(host, W, one, code);
  let s; try { s = await stage(host, { fov: 24 }); } catch { return flat(host, W, one, code); }
  const { T, scene, camera } = s, root = new T.Group(), M = new Map(), { solid, flag } = cutter(s, root); scene.add(root);
  for (const [name, d] of Object.entries(W)) if (name !== 'Antarctica') M.set(name, { v: 0, d, ms: groups(d).map((g) => Object.assign(solid(g.s), { box: g })) });
  const bare = () => ground().map((k) => new T.Color(k));
  let off = bare(); const lit = [LIT, SHADE].map((k) => new T.Color(k)), LIFT = one ? 0.03 : 16; let span = 1;
  const paint = (o) => { const k = o.flag ? Math.min(1, o.v * 2.5) : 0; for (const m of o.ms) { m.scale.z = 0.8 + o.v * LIFT * span; m.material.forEach((f, i) => f.color.copy(off[i]).lerp(lit[i], k)); } };
  const wear = (o, c) => { if (!c || o.c) return; o.c = c; let left = o.ms.length; for (const m of o.ms) flag(m, m.box, c, () => { if (--left) return; o.flag = true; paint(o); s.go(); }); };
  let dot = null; if (one && pin) { const [x, y] = at(...pin); dot = new T.Vector3(x - 500, 220 - y, 0); }

  // The camera: the whole world a little from the south, then, for one country, down to it.
  const cam = { x: 0, y: 4, w: 800 }, end = { ...cam }; let moved = false;
  s.resize = () => {
    if (one) { const b = home(W[one]), k = s.w / s.h, w = Math.max((b[2] - b[0]) * 2.2, (b[3] - b[1]) * k * 1.5, 60); span = w; end.w = w; end.x = (b[0] + b[2]) / 2 - 500 - w * 0.12; end.y = 220 - (b[1] + b[3]) / 2 - w / k * 0.04; }
    if (moved || calm || !one) Object.assign(cam, end); look(); for (const o of M.values()) paint(o);
  };
  const look = () => { const dist = cam.w / 2 / Math.tan(camera.fov * Math.PI / 360) / Math.max(camera.aspect, 0.1), a = 0.62, y = cam.y; camera.far = dist * 4; camera.near = dist / 50; camera.position.set(cam.x, y - Math.sin(a) * dist, Math.cos(a) * dist); camera.lookAt(cam.x, y, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
  const label = dot ? host.querySelector('span') : null;
  const place = () => { if (!label) return; dot.z = M.get(one).ms[0].scale.z; const [x, y] = s.px(dot); label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
  // Every step of a tween asks for one frame, so the last frame is always the finished state.
  s.tick = () => { look(); place(); return false; };
  const run = (o, v) => { tween(o, { ...v, onUpdate: () => { v.onUpdate?.(); s.go(); }, onComplete: () => { v.onComplete?.(); s.go(); } }); s.go(); };
  const set = (nums) => {
    const top = Math.log(Math.max(1, ...[...nums.values()].map((q) => q.n)) + 1), want = new Map([...nums].map(([k, q]) => [atlas(k), q]));
    for (const [name, o] of M) { const q = want.get(name), v = q ? Math.log(q.n + 1) / top : 0; wear(o, q?.c); if (o.want === v) continue; o.want = v; run(o, { v, duration: 0.7, delay: moved ? 0 : 0.15 + home(o.d)[0] / 1000 * 0.45, ease: 'power3.out', overwrite: true, onUpdate: () => paint(o) }); }
  };
  s.onSeen = () => { if (one) { run(cam, { ...end, duration: 1.2, ease: 'expo.inOut', onComplete: () => { moved = true; host.classList.add('there'); } }); set(new Map([[one, { n: 1, c: code }]])); } else moved = true; };
  document.addEventListener('theme', () => { off = bare(); for (const o of M.values()) paint(o); s.go(); });
  s.start(); return { set };
}

/** The same map without a third dimension. */
function flat(host, W, one, code) {
  const svg = document.createElementNS(NS, 'svg'), b = one ? home(W[one]) : [60, 40, 960, 330], w = b[2] - b[0], h = b[3] - b[1], path = (d, c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (c) p.setAttribute('class', c); return p; };
  svg.setAttribute('viewBox', one ? `${b[0] - w * 0.5} ${b[1] - h * 0.2} ${w * 1.6} ${h * 1.4}` : `${b[0]} ${b[1]} ${w} ${h}`); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('aria-hidden', 'true');
  const by = new Map(Object.entries(W).map(([k, d]) => [k, path(d)])); svg.append(...by.values()); host.prepend(svg); host.classList.add('on', 'flat');
  const defs = document.createElementNS(NS, 'defs'), worn = new Map(); svg.prepend(defs);
  const set = (nums) => { const want = new Map([...nums].map(([k, q]) => [atlas(k), q])); for (const [k, q] of want) if (q.c && W[k] && !worn.has(k)) { const ps = flagged(defs, W[k], q.c); for (const p of ps) p.style.fill = p.getAttribute('fill'); svg.append(...ps); worn.set(k, ps); } for (const [k, ps] of worn) for (const p of ps) p.style.opacity = want.has(k) ? 1 : 0; };
  if (one) set(new Map([[one, { n: 1, c: code }]])); return { set };
}

/** Countries: every country wears its flag and stands as high as its number of teams. rows: [{ i, name, n, c }], biggest first.
 * The SVG map stays under the scene for readers; `on(i, event, type)` hands the pointer over to it. */
export async function flagRelief(host, rows, on) {
  const W = await world(), s = await stage(host, { fov: 24 }), { T, scene, camera, canvas } = s, root = new T.Group(), hits = [], by = new Map(); scene.add(root);
  const { solid, flag } = cutter(s, root), top = Math.log(rows[0].n + 1), named = new Map(rows.map((r) => [atlas(r.name), r]));
  for (const [name, d] of Object.entries(W)) {
    if (name === 'Antarctica') continue; const r = named.get(name); if (!r?.c) { solid(d); continue; }
    const o = { z: 0.8, high: 3 + 21 * Math.log(r.n + 1) / top, up: 0, r, ms: [] }; by.set(r.i, o);
    for (const g of groups(d)) { const m = solid(g.s); m.userData.o = o; o.ms.push(m); hits.push(m); flag(m, g, r.c, () => { m.material[0].color.set(LIT); m.material[1].color.set(SHADE); s.go(); }); }
  }
  const place = (o) => { for (const m of o.ms) m.scale.z = Math.max(0.8, o.z + o.up); s.go(); };
  s.resize = () => { const a = 0.6, dist = Math.max(960 / camera.aspect, 372) / 2 / Math.tan(camera.fov * Math.PI / 360); camera.near = dist / 50; camera.far = dist * 4; camera.position.set(0, 18 - Math.sin(a) * dist, Math.cos(a) * dist); camera.lookAt(0, 18, 0); };
  // Height by teams and the lift under the pointer are two objects, so one tween never stops the other.
  for (const o of by.values()) o.hand = { up: 0 };
  const lift = (i, yes) => { const o = by.get(i); if (o) tween(o.hand, { up: yes ? 9 : 0, duration: 0.25, ease: 'power2.out', overwrite: true, onUpdate: () => { o.up = o.hand.up; place(o); } }); };
  const ray = rayFrom(s); let now = null;
  const over = (e) => { const o = (e.type !== 'pointerleave' && ray(e).intersectObjects(hits, false)[0]?.object.userData.o) || null; if (o !== now) { if (now) { on(now.r.i, e, 'pointerleave'); lift(now.r.i, false); } now = o; canvas.style.cursor = now ? 'pointer' : ''; if (now) { on(now.r.i, e, 'pointerenter'); lift(now.r.i, true); } } if (now) on(now.r.i, e, 'pointermove'); };
  canvas.addEventListener('pointermove', over); canvas.addEventListener('pointerleave', over); canvas.addEventListener('click', (e) => { over(e); if (now) on(now.r.i, e, 'click'); });
  // The one scene of the page: countries rise from the most teams to the fewest.
  s.onSeen = () => { [...by.values()].forEach((o, k) => tween(o, { z: o.high, duration: 0.7, delay: 0.1 + k * 0.018, ease: 'power3.out', onUpdate: () => place(o) })); };
  s.start(); return { lift };
}
