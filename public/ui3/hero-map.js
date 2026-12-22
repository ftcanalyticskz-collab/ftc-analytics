/* Front page: the world as dots behind the headline. Dots fly in and settle into
 * the map in their flags' colours; scrolling tilts it and lifts each country by its number of teams;
 * a ring opens over every country whose event has just been scored. */
import { stage, tiles, tween, calm, atlas, flagPaint, INK } from './stage.js';

/** rows: [{ name, teams, c }] with c the flag code; pings: flag codes of the latest events. */
export async function heroMap(host, rows, pings) {
  const [s, world] = await Promise.all([stage(host, { fov: 26 }), tiles()]);
  const { T, scene, camera } = s, N = world.t.length / 3;
  const by = new Map(rows.map((r) => [atlas(r.name), r.teams])), paint = await flagPaint(world, new Map(rows.map((r) => [atlas(r.name), r.c]))), named = new Map(rows.map((r) => [r.c, atlas(r.name)]));
  const tint = new T.Color(), base = new T.Color(0x3a3e45), aCol = new Float32Array(N * 3), top = Math.log(1 + Math.max(1, ...by.values()));
  const pos = new Float32Array(N * 3), from = new Float32Array(N * 3), lift = new Float32Array(N), delay = new Float32Array(N), sum = new Map();
  for (let i = 0; i < N; i++) {
    const name = world.names[world.t[i * 3 + 2]], x = world.t[i * 3] / 400, y = (world.t[i * 3 + 1] / 10 - 14) / 34;
    const a = Math.random() * 6.283, r = 1.5 + Math.random() * 5;
    pos.set([x, y, 0], i * 3);
    from.set([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, 1 + Math.random() * 5], i * 3);
    lift[i] = by.has(name) ? 0.15 + 0.85 * Math.log(1 + by.get(name)) / top : 0;
    delay[i] = (x + 4.5) / 9;
    const c = paint(i); if (c) tint.setRGB(...c, T.SRGBColorSpace); else tint.copy(base); aCol.set([tint.r, tint.g, tint.b], i * 3);
    const q = sum.get(name) ?? [0, 0, 0]; q[0] += x; q[1] += y; q[2]++; sum.set(name, q);
  }
  const geo = new T.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['aFrom', from, 3], ['aLift', lift, 1], ['aDelay', delay, 1], ['aCol', aCol, 3]]) geo.setAttribute(k, new T.BufferAttribute(a, n));
  const u = { uP: { value: calm ? 1 : 0 }, uRise: { value: 0 }, uSize: { value: 3 } };
  const points = new T.Points(geo, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aFrom, aCol; attribute float aLift, aDelay; uniform float uP, uRise, uSize; varying float vL, vA; varying vec3 vC;
      void main() { float k = clamp(uP * 1.7 - aDelay * .7, 0., 1.); k = 1. - pow(1. - k, 4.);
        vec3 p = mix(aFrom, position, k); p.z += aLift * uRise * k; vL = aLift; vA = k; vC = aCol;
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        gl_PointSize = uSize * (1. + aLift * .3) * (12. / -m.z); }`,
    fragmentShader: `varying float vL, vA; varying vec3 vC;
      void main() { if (length(gl_PointCoord - .5) > .5) discard;
        gl_FragColor = vec4(vC, (vL > 0. ? .5 + .4 * vL : .75) * vA);
        #include <colorspace_fragment>
      }` }));
  points.frustumCulled = false;
  const plane = new T.Group(); plane.add(points); scene.add(plane);

  const ringGeo = new T.RingGeometry(0.93, 1, 64), rings = [];
  if (!calm) [...new Set(pings)].forEach((code, i) => {
    const q = sum.get(named.get(code)); if (!q) return;
    const m = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(q[0] / q[2], q[1] / q[2], 0.02); m.userData.at = 1.8 + i * 0.6; plane.add(m); rings.push(m);
  });

  let scroll = 0, tilt = 0, mx = 0, my = 0, ex = 0, ey = 0, clock = 0, dist = 10;
  s.resize = () => { dist = Math.max(9.2 / camera.aspect / 2 / Math.tan(13 * Math.PI / 180), 7.4); u.uSize.value = Math.max(1.6, s.w / 520) * s.renderer.getPixelRatio(); };
  s.tick = (dt) => {
    clock += dt; tilt += (scroll - tilt) * Math.min(1, dt * 7); ex += (mx - ex) * Math.min(1, dt * 4); ey += (my - ey) * Math.min(1, dt * 4);
    plane.rotation.set(-tilt * 0.95 + ey * 0.03, ex * 0.05, 0); u.uRise.value = tilt * 1.1;
    camera.position.set(0, -tilt * 0.3, dist - tilt * 1.4); camera.lookAt(0, 0, 0);
    // Three rounds of rings, then the map rests.
    let ringing = false;
    for (const r of rings) {
      const since = clock - r.userData.at, t = (since % 4.2) / 1.9, on = since > 0 && since < 12.6 && t < 1; ringing ||= since < 12.6; r.visible = on;
      if (on) { r.scale.setScalar(0.04 + 0.34 * (1 - (1 - t) ** 3)); r.material.opacity = 0.8 * (1 - t); }
    }
    return ringing || Math.abs(scroll - tilt) > 0.001 || Math.abs(mx - ex) + Math.abs(my - ey) > 0.004;
  };
  s.onSeen = () => tween(u.uP, { value: 1, duration: 2.1, ease: 'none', onUpdate: s.go });
  if (!calm) {
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; s.go(); }, { passive: true });
    window.ScrollTrigger?.create({ trigger: host.parentElement, start: 'top top', end: 'bottom top', onUpdate: (t) => { scroll = t.progress; s.go(); } });
  }
  s.start();
}
