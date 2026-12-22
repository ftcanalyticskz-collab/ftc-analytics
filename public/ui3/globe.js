/* Countries: the same land tiles on a sphere, one prism each. A country stands
 * taller the more teams it has (log scale, like the list below it). */
import { stage, tiles, tween, calm, atlas, el, n0, rayFrom, flagPaint, INK, BASE } from './stage.js';

/** rows: [{ name, n, i, c }] (c: flag code), most teams first. onPick(i) on a click. */
export async function globe(host, rows, onPick) {
  const [s, world] = await Promise.all([stage(host, { fov: 28, label: 'Globe: the taller a country, the more teams it has' }), tiles()]);
  const { T, scene, camera, canvas } = s, N = world.t.length / 3, by = new Map(rows.map((r) => [atlas(r.name), r]));
  const paint = await flagPaint(world, new Map(rows.map((r) => [atlas(r.name), r.c])));
  const top = Math.log(1 + rows[0].n), ball = new T.Group(); scene.add(ball);
  scene.add(new T.HemisphereLight(0xffffff, 0x303338, 1.5));
  const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-2, 2.4, 3); scene.add(sun);
  ball.add(new T.Mesh(new T.SphereGeometry(0.997, 64, 48), new T.MeshBasicMaterial({ color: 0x14161a })));

  const geo = new T.CylinderGeometry(0.0112, 0.0112, 1, 6).translate(0, 0.5, 0), mesh = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), N);
  const aH = new Float32Array(N), aC = new Float32Array(N), aD = new Float32Array(N), dir = [], spot = new Map();
  const o = new T.Object3D(), up = new T.Vector3(0, 1, 0), col = new T.Color();
  for (let i = 0; i < N; i++) {
    const lo = world.t[i * 3] / 1800 * Math.PI, la = world.t[i * 3 + 1] / 1800 * Math.PI, r = by.get(world.names[world.t[i * 3 + 2]]);
    const v = new T.Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)), k = r ? Math.log(1 + r.n) / top : 0;
    dir.push(v); aH[i] = r ? 0.018 + 0.15 * k * k : 0.005; aC[i] = r ? r.i : -9; aD[i] = (v.x + 1) / 4 + (r ? 0.35 : 0);
    o.position.copy(v); o.quaternion.setFromUnitVectors(up, v); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    const c = r && paint(i); mesh.setColorAt(i, c ? col.setRGB(...c, T.SRGBColorSpace) : col.set(BASE));
    if (r) { if (!spot.has(r.i)) spot.set(r.i, new T.Vector3()); spot.get(r.i).add(v); }
  }
  spot.forEach((v) => v.normalize());
  for (const [k, a] of [['aH', aH], ['aC', aC], ['aD', aD]]) geo.setAttribute(k, new T.InstancedBufferAttribute(a, 1));
  const u = { uP: { value: calm ? 1 : 0 }, uC: { value: -1 }, uK: { value: 0 }, uHot: { value: new T.Color(INK) } };
  mesh.material.onBeforeCompile = (m) => {
    Object.assign(m.uniforms, u);
    m.vertexShader = m.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aH, aC, aD; uniform float uP, uC, uK; uniform vec3 uHot;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nfloat hit = step(abs(aC - uC), .5) * uK; vColor.rgb = mix(vColor.rgb, uHot, min(hit, 1.) * .45);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q = clamp(uP * 1.9 - aD, 0., 1.); q = 1. - pow(1. - q, 3.); transformed.y *= aH * q * (1. + .6 * hit) + .0005;');
  };
  mesh.frustumCulled = false; ball.add(mesh);

  const tag = el('g3-tag'); host.append(tag);
  let yaw = 2.6, pitch = 0.42, ty = yaw, tp = pitch, vy = 0, drag = null, cur = -1;
  const face = (i) => { const v = spot.get(i); if (!v) return; const a = -Math.atan2(v.x, v.z) - yaw; ty = yaw + Math.atan2(Math.sin(a), Math.cos(a)); tp = Math.max(-0.6, Math.min(0.95, Math.asin(v.y) * 0.8)); vy = 0; s.go(); };
  const mark = (i) => {
    if (i === cur) return; cur = i; const r = rows.find((x) => x.i === i);
    if (!r) { tween(u.uK, { value: 0, duration: 0.2, overwrite: true, onUpdate: s.go }); tag.classList.remove('on'); return; }
    u.uC.value = i; u.uK.value = 0; tween(u.uK, { value: 1, duration: 0.45, ease: 'back.out(2.2)', overwrite: true, onUpdate: s.go });
    tag.innerHTML = `<b>${r.name}</b> ${n0(r.n)} ${r.n === 1 ? 'team' : 'teams'}`; tag.classList.add('on'); s.go();
  };
  s.resize = () => { camera.position.set(0, 0, camera.aspect > 1 ? 4.95 : 4.95 / camera.aspect); camera.lookAt(0, 0, 0); };
  s.tick = (dt) => {
    if (!drag) { if (Math.abs(vy) > 0.0004) { ty += vy; vy *= 0.94; } yaw += (ty - yaw) * Math.min(1, dt * 4.2); pitch += (tp - pitch) * Math.min(1, dt * 4.2); }
    ball.rotation.set(pitch, yaw, 0);
    if (cur >= 0 && spot.has(cur)) { ball.updateMatrixWorld(); const v = spot.get(cur).clone().multiplyScalar(1.18).applyMatrix4(ball.matrixWorld), [x, y] = s.px(v); tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -120%)`; tag.classList.toggle('back', v.z < 0.1); }
    return !!drag || Math.abs(ty - yaw) + Math.abs(tp - pitch) > 0.001 || Math.abs(vy) > 0.0004;
  };

  // The globe tours the ten biggest countries until the reader takes over.
  let step = 0, timer = 0, held = calm;
  const btn = el('g3-btn', 'Pause', 'button'); btn.type = 'button'; if (!calm) host.append(btn);
  const next = () => { clearTimeout(timer); if (held) return; if (s.seen && !document.hidden) { const r = rows[step++ % Math.min(10, rows.length)]; face(r.i); mark(r.i); } timer = setTimeout(next, 2900); };
  const hold = (on) => { held = on; btn.textContent = on ? 'Play tour' : 'Pause'; if (on) clearTimeout(timer); else next(); };
  btn.onclick = () => hold(!held);
  s.onSeen = () => { tween(u.uP, { value: 1, duration: 1.9, ease: 'none', onUpdate: s.go }); if (calm) face(rows[0].i); else timer = setTimeout(next, 1300); };

  const cast = rayFrom(s), sphere = new T.Sphere(new T.Vector3(), 1.03), hit = new T.Vector3();
  const under = (e) => {
    if (!cast(e).ray.intersectSphere(sphere, hit)) return -1;
    ball.updateMatrixWorld(); const p = ball.worldToLocal(hit.clone()).normalize(); let best = 0.9994, at = -1;
    for (let i = 0; i < N; i++) { const d = dir[i].dot(p); if (d > best) { best = d; at = i; } }
    return at < 0 || aC[at] < 0 ? -1 : aC[at];
  };
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch, far: 0 }; vy = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) { if (e.pointerType !== 'mouse') return; const i = under(e); canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'; if (i >= 0) { hold(true); mark(i); } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 4) hold(true);
    const was = yaw; yaw = ty = drag.yaw + dx * 0.006; pitch = tp = Math.max(-0.9, Math.min(1.1, drag.pitch + dy * 0.005)); vy = (yaw - was) * 0.9; s.go();
  });
  canvas.addEventListener('pointerup', (e) => { if (!drag) return; const click = drag.far < 5; drag = null; s.go(); const i = click ? under(e) : -1; if (i >= 0) { hold(true); mark(i); face(i); onPick?.(i); } });
  canvas.addEventListener('pointercancel', () => { drag = null; s.go(); });
  s.start();
  return { focus(i) { hold(true); mark(i); face(i); } };
}
