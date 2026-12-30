/* Shared by the concept's three.js scenes: renderer, sizing, visibility and an
 * on-demand loop. A scene draws only while something moves and it is on screen. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Wide enough for the 3D maps: a computer, also with a narrow window. */
export const wide = matchMedia('(min-width: 900px), (min-width: 701px) and (hover: hover)');
/** Not innerWidth: reading it makes a phone lay the whole page out. */
export const phone = () => matchMedia('(max-width: 759px)').matches;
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
