/* Shared by the concept's three.js scenes: renderer, sizing, visibility and an
 * on-demand loop. A scene draws only while something moves and it is on screen. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const phone = () => innerWidth < 760;
export const INK = 0xf2f1ec, MUTE = 0x5b5f66, BASE = 0x25282d, RED = 0xeb6263, BLUE = 0x4b8df0;
export const n0 = (n) => Number(n).toLocaleString('en-US');
export const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

/** gsap tween of a plain object, or its end state at once under reduced motion. */
export function tween(o, to) {
  if (window.gsap && !calm) return window.gsap.to(o, to);
  const { duration, ease, delay, overwrite, onUpdate, onComplete, ...end } = to;
  Object.assign(o, end); onUpdate?.(); onComplete?.(); return null;
}

export const three = () => import('https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js');
export const tiles = () => fetch('/ui3/globe.json').then((r) => { if (!r.ok) throw new Error('tiles'); return r.json(); });

/** `tick(dt)` returns true while the scene still moves; `onSeen` runs once, on first sight. */
export async function stage(host, { fov = 30, label = '' } = {}) {
  const T = await three(), canvas = document.createElement('canvas');
  if (label) { canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label); } else canvas.setAttribute('aria-hidden', 'true');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  host.prepend(canvas);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, 1, 0.01, 200);
  const s = { T, canvas, renderer, scene, camera, w: 0, h: 0, seen: false, tick: () => false, resize() {}, onSeen: null };
  let raf = 0, last = 0;
  const frame = (now) => {
    raf = 0; if (!s.seen || !s.w) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    const more = s.tick(dt); renderer.render(scene, camera); if (more) s.go();
  };
  s.go = () => { if (!raf && s.seen) raf = requestAnimationFrame(frame); };
  s.size = () => {
    s.w = host.clientWidth; s.h = host.clientHeight; if (!s.w || !s.h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone() ? 1.5 : 1.75)); renderer.setSize(s.w, s.h, false);
    camera.aspect = s.w / s.h; s.resize(); camera.updateProjectionMatrix(); s.go();
  };
  /** World point to CSS pixels inside the host. */
  s.px = (v) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * s.w, (1 - p.y) / 2 * s.h]; };
  /** Call when the scene is built: starts sizing and drawing. */
  s.start = () => {
    new ResizeObserver(s.size).observe(host);
    new IntersectionObserver((es) => { s.seen = es.at(-1).isIntersecting; if (!s.seen) return; last = performance.now(); s.go(); const f = s.onSeen; s.onSeen = null; f?.(); }).observe(host);
    s.size(); host.classList.add('on');
  };
  return s;
}

/** Pointer event -> raycaster in canvas space. */
export function rayFrom(s) {
  const ray = new s.T.Raycaster(), p = new s.T.Vector2();
  return (e) => { const b = s.canvas.getBoundingClientRect(); p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(p, s.camera); return ray; };
}

/** Names FIRST uses -> names Natural Earth uses. */
const ATLAS = { USA: 'United States of America', 'United States': 'United States of America', 'Türkiye': 'Turkey', 'Czech Republic': 'Czechia', 'Chinese Taipei': 'Taiwan' };
export const atlas = (name) => ATLAS[name] ?? name;

/** Flag colours for land tiles: `codes` maps an atlas name to a flag file code.
 *  Returns (tile) => [r, g, b] 0..1, or null for a country with no teams. Large
 *  countries carry their flag across the map; tiny ones take its main colour. */
export async function flagPaint(world, codes) {
  const box = new Map();
  for (let i = 0; i < world.t.length; i += 3) {
    const name = world.names[world.t[i + 2]]; if (!codes.get(name)) continue;
    const x = world.t[i], y = world.t[i + 1], b = box.get(name) ?? { a: x, b: x, c: y, d: y, n: 0 };
    b.a = Math.min(b.a, x); b.b = Math.max(b.b, x); b.c = Math.min(b.c, y); b.d = Math.max(b.d, y); b.n++; box.set(name, b);
  }
  // Alaska and Hawaii would stretch the flag over the Pacific: the stars start at the west coast.
  const us = box.get('United States of America'); if (us) Object.assign(us, { a: -1250, b: -670, c: 250, d: 490 });
  await Promise.all([...box].map(async ([name, b]) => { b.px = await flagPixels(codes.get(name)).catch(() => null); }));
  return (i) => {
    const b = box.get(world.names[world.t[i * 3 + 2]]); if (!b?.px) return null;
    if (b.n < 14) return b.px.main;
    const u = (world.t[i * 3] - b.a) / (b.b - b.a || 1), v = (b.d - world.t[i * 3 + 1]) / (b.d - b.c || 1);
    return b.px.at(Math.max(0, Math.min(0.999, u)), Math.max(0, Math.min(0.999, v)));
  };
}

/** One flag as pixels: `at(u, v)` and its main saturated colour. */
export async function flagPixels(code) {
  const img = new Image(); img.src = `/flags/${code.toLowerCase()}-80.png`; await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, w, h).data;
  // Near-black and navy parts of a flag would vanish on the dark ground.
  const lift = (r, g, b) => { const m = Math.max(r, g, b); if (m < 24) return [0.36, 0.37, 0.4]; const k = Math.max(1, 168 / m); return [r, g, b].map((x) => Math.min(1, x * k / 255 + (k > 1 ? 0.05 : 0))); };
  const bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g2 = d[i + 1], b = d[i + 2], hi = Math.max(r, g2, b), lo = Math.min(r, g2, b); if (d[i + 3] < 128 || hi - lo < 60) continue;
    const k = `${r >> 5},${g2 >> 5},${b >> 5}`, q = bins.get(k) ?? [0, 0, 0, 0]; q[0] += r; q[1] += g2; q[2] += b; q[3]++; bins.set(k, q);
  }
  const top = [...bins.values()].sort((a, b) => b[3] - a[3])[0];
  return { main: top ? lift(top[0] / top[3], top[1] / top[3], top[2] / top[3]) : [0.9, 0.9, 0.9],
    at: (u, v) => { const i = ((v * h | 0) * w + (u * w | 0)) * 4; return lift(d[i], d[i + 1], d[i + 2]); } };
}
