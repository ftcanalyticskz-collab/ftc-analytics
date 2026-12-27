/* What stands behind each page, and how it moves. All of it is still under reduced motion. */
import { calm, stage, tween } from './stage.js';
const NS = 'http://www.w3.org/2000/svg', G = window.gsap;
const el = (t, a, kids = []) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
const ground = (cls, box, kids, par = 'xMidYMin slice') => { const d = document.createElement('div'); d.className = `gnd ${cls}`; d.append(el('svg', { viewBox: box, preserveAspectRatio: par, 'aria-hidden': 'true' }, kids)); document.querySelector('main').prepend(d); return d; };
/** Runs `on` only while the ground is on screen. */
const seen = (host, on) => new IntersectionObserver((es) => on(es.at(-1).isIntersecting)).observe(host);
const draw = (els, o) => { for (const e of els) { const l = e.getTotalLength(); G.fromTo(e, { strokeDasharray: l, strokeDashoffset: l }, { strokeDashoffset: 0, ease: 'power2.inOut', ...o(e), onComplete: () => e.removeAttribute('style') }); } };

/** About: the mark draws itself, then its sight keeps turning. */
export function mark() {
  const ring = el('circle', { cx: 42, cy: 40, r: 28, 'stroke-width': 9 }), arm = el('path', { d: 'M62 60L86 84', 'stroke-width': 13 }), ticks = ['M42 5V19', 'M42 75V61', 'M7 40H21', 'M77 40H63'].map((d) => el('path', { d, 'stroke-width': 7 }));
  const sight = el('g', {}, ticks), all = el('g', {}, [ring, sight, arm]), host = ground('g-mk', '0 0 96 92', [all], 'xMidYMid meet'); if (!G || calm) return;
  draw([ring], () => ({ duration: 0.9 })); draw([arm], () => ({ duration: 0.35, delay: 0.75 })); draw(ticks, () => ({ duration: 0.4, delay: 1 }));
  const t = G.timeline({ repeat: -1, delay: 2 }); t.to(sight, { rotation: '+=90', svgOrigin: '42 40', duration: 1.1, ease: 'expo.inOut' }).to({}, { duration: 2.2 }); seen(host, (v) => t.paused(!v));
}

/** Event page: the real field of the season. It puts itself together, then pollen flies into the hives. Drag turns it. */
export async function field(host) {
  const [s, buf] = await Promise.all([stage(host, { fov: 26, label: 'The BioBuzz field in 3D. Drag to turn it.' }), fetch('/ui3/field.bin').then((r) => { if (!r.ok) throw new Error('field'); return r.arrayBuffer(); })]);
  const { T, scene, camera, renderer } = s, [n, m, b] = new Uint32Array(buf, 0, 3), geo = new T.BufferGeometry(), U = { value: calm ? 1 : 0 };
  geo.setAttribute('position', new T.BufferAttribute(new Int16Array(buf, 12, n * 4), 4, true)); geo.setAttribute('color', new T.BufferAttribute(new Uint8Array(buf, 12 + n * 8, n * 4), 4, true));
  geo.setIndex(new T.BufferAttribute(b === 2 ? new Uint16Array(buf, 12 + n * 12, m) : new Uint32Array(buf, 12 + n * 12, m), 1));
  const mat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, side: T.DoubleSide });
  // The colour's fourth byte says when the piece arrives: the floor first, from the middle out, then what stands on it.
  mat.onBeforeCompile = (p) => { p.uniforms.uT = U;
    p.vertexShader = 'uniform float uT; varying float vK;\n' + p.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(max(pow(color.rgb, vec3(2.2)) * (dot(color.rgb, vec3(.333)) > .7 ? .5 : color.r > .3 && color.r < .5 && color.b > .3 && color.b < .5 ? .28 : 1.), vec3(.02)), 1.);').replace('#include <begin_vertex>', 'vK = clamp((uT * 1.35 - color.a) / .35, 0., 1.); float e = 1. - pow(1. - vK, 4.); vec3 transformed = position; transformed.y += (1. - e) * (color.a < .23 ? -.5 : 1.1);');
    p.fragmentShader = 'varying float vK;\n' + p.fragmentShader.replace('void main() {', 'void main() { if (vK <= 0.) discard;'); };
  const K = 2.1, mesh = new T.Mesh(geo, mat), table = new T.Group(); mesh.scale.setScalar(K); mesh.frustumCulled = false; table.add(mesh); scene.add(table);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  scene.add(new T.HemisphereLight(0xe8eef2, 0x1a1c20, 1.1)); const key = new T.DirectionalLight(0xffffff, 2.1); key.position.set(3, 6, 4); scene.add(key);
  const hit = [[-0.33, 0xff3b40], [0.33, 0x2979ff]].map(([x, c]) => { const l = new T.PointLight(c, 0, 2.4); l.position.set(x, 0.75, x < 0 ? 0.6 : -0.6); table.add(l); return l; });
  // Pollen. In each hive one cell faces up: red towards +z, blue towards -z (read from the model). A ball leaves the floor
  // on that side, drops through the opening and stays inside; when all are in, they come back to the floor.
  const R = 0.045, FLOOR = -0.78, PER = 7, side = (i) => (i % 2 ? -1 : 1), at = (v, i) => new T.Vector3(v[0] * side(i), v[1], v[2] * side(i));
  const HOME = [[-1.25, 1.2], [0.35, 1.35], [-0.55, 1.5], [0.8, 1.05], [-0.95, 0.85], [-0.1, 1.05], [1.2, 1.45]], SLOT = [[-0.26, 0], [-0.17, 0], [-0.53, 1], [-0.44, 1], [-0.35, 1], [-0.26, 1], [-0.17, 1]];
  const home = (i) => at([HOME[i >> 1][0], FLOOR, HOME[i >> 1][1]], i), mouth = (i) => at([-0.325, 0.66, 0.4], i), rest = (i) => { const [x, r] = SLOT[i >> 1]; return at([x, 0.445 + r * 0.045, 0.245 + r * 0.078], i); };
  const ball = new T.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.55 }), sph = new T.SphereGeometry(R, 16, 12), wait = Array.from({ length: PER * 2 }, (_, i) => { const o = new T.Mesh(sph, ball); o.position.copy(home(i)); o.visible = calm; table.add(o); return o; });
  let yaw = -0.35, drag = 0, spin = 0, busy = 1, clock = 0, shot = 0; const fly = { k: 0 };
  const drop = () => { busy = 1; wait.forEach((o, i) => { o.visible = true; if (calm) return; o.position.copy(home(i)).y = 1.2; tween(o.position, { y: FLOOR, duration: 0.9, delay: i * 0.04, ease: 'bounce.out', onComplete: i === wait.length - 1 ? () => { shot = 0; busy = 0; clock = -0.4; } : undefined }); }); };
  const throwOne = () => {
    const i = shot++, o = wait[i], from = home(i), to = mouth(i), end = rest(i); busy = 1; fly.k = 0;
    tween(fly, { k: 1, duration: 0.95, ease: 'none', onUpdate: () => { const k = fly.k; o.position.lerpVectors(from, to, k); o.position.y += 2.3 * k * (1 - k); o.rotation.x += 0.2; }, onComplete: () => {
      tween(hit[i % 2], { intensity: 5, duration: 0.1, onComplete: () => tween(hit[i % 2], { intensity: 0, duration: 0.7 }) });
      tween(o.position, { x: end.x, y: end.y, z: end.z, duration: 0.22, ease: 'power1.in', onComplete: () => { busy = 0; if (shot === wait.length) { busy = 1; tween({ t: 0 }, { t: 1, duration: 1.6, onComplete: drop }); } } }); } });
  };
  s.tick = (dt) => { if (!calm) { clock += dt; if (!drag) spin *= 0.94; yaw += spin + (drag ? 0 : dt * 0.1); if (!busy && clock > 0.35) { clock = 0; throwOne(); } } table.rotation.y = yaw; return !calm; };
  s.resize = () => { const far = camera.aspect < 1.5 ? 9.2 * 1.5 / camera.aspect : 9.2; camera.position.set(0, far * 0.5, far * 0.866); camera.lookAt(0, -0.5, 0); };
  s.canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; s.canvas.setPointerCapture(e.pointerId); }); s.canvas.addEventListener('pointermove', (e) => { if (!drag) return; const d = (e.clientX - drag) * 0.007; drag = e.clientX || 1; spin = d; yaw += calm ? d : 0; s.go(); }); for (const t of ['pointerup', 'pointercancel']) s.canvas.addEventListener(t, () => { drag = 0; });
  s.onSeen = () => tween(U, { value: 1, duration: 2.6, ease: 'none', onComplete: drop });
  s.start();
}
