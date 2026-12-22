/* Team page: the season match by match. The front bar is our score in the colour
 * of the alliance we played for; the opponent stands behind it in grey. */
import { stage, tween, calm, el, rayFrom, RED, BLUE } from './stage.js';

/** events: [{ name, np, ms: [{ no, side, p, o, r, ec, key }] }] in playing order. */
export async function season(host, events, onPick) {
  const list = [], groups = []; let x = 0;
  for (const e of events) {
    const ms = e.ms.filter((m) => m.p != null); if (!ms.length) continue;
    groups.push({ e, a: x, b: x + ms.length - 1 }); for (const m of ms) list.push({ ...m, x: x++ }); x += 1.4;
  }
  if (!list.length) throw new Error('no matches');
  const s = await stage(host, { fov: 24, label: `${list.length} matches as bars: our score in front, the opponent behind` });
  const { T, scene, camera, canvas } = s, n = list.length, span = x - 2.4, max = Math.max(...list.map((m) => Math.max(m.p, m.o ?? 0))), H = 4.6;
  scene.add(new T.HemisphereLight(0xffffff, 0x2a2c30, 1.7));
  const sun = new T.DirectionalLight(0xffffff, 2); sun.position.set(-3, 6, 8); scene.add(sun);
  const geo = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), d = new T.Object3D(), c = new T.Color();
  const ours = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), n), theirs = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ color: 0x3b3f46 }), n);
  ours.frustumCulled = theirs.frustumCulled = false; scene.add(theirs, ours);
  let hot = -1; const up = { v: calm ? 1 : 0 };
  const paint = () => { list.forEach((m, i) => ours.setColorAt(i, c.set(m.side === 'red' ? RED : BLUE).multiplyScalar(hot < 0 ? (m.r === 'L' ? 0.5 : 1) : i === hot ? 1.1 : 0.35))); ours.instanceColor.needsUpdate = true; };
  const put = (mesh, i, px, pz, v) => { d.position.set(px, 0, pz); d.scale.set(0.64, Math.max(0.02, v), 0.5); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix); };
  const build = () => {
    list.forEach((m, i) => { const k = Math.max(0, Math.min(1, up.v * (1 + n * 0.05) - i * 0.05)), e = 1 - (1 - k) ** 3; put(ours, i, m.x, 0.34, m.p / max * H * e); put(theirs, i, m.x + 0.12, -0.42, (m.o ?? 0) / max * H * e); });
    ours.instanceMatrix.needsUpdate = theirs.instanceMatrix.needsUpdate = true; s.go();
  };
  paint(); build();
  const V = (a, b, z) => new T.Vector3(a, b, z);
  scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(groups.flatMap((g) => [V(g.a - 0.5, 0, 0.85), V(g.b + 0.6, 0, 0.85)])), new T.LineBasicMaterial({ color: 0x5b5f66 })));

  const tags = groups.map((g) => { const t = el('s3-ev', `<b>${g.e.name}</b>${g.e.np != null ? `npOPR ${g.e.np.toFixed(1)}` : ''}`); host.append(t); return { t, g }; });
  const tip = el('s3-tip'); host.append(tip);
  let view = 1, min = 0, end = 0, want = null, cx = 0, dist = 1, drag = null, own = false; const cam = { turn: calm ? 0 : 1 };
  s.resize = () => {
    const half = Math.tan(12 * Math.PI / 180); dist = (H + 2.6) / 2 / half; view = 2 * dist * half * camera.aspect;
    if (span + 3 > view) { min = view / 2 - 1.6; end = span - view / 2 + 1.6; } else min = end = span / 2;
    if (want == null) cx = want = min; want = Math.max(min, Math.min(end, want));
  };
  s.tick = (dt) => {
    cx += (want - cx) * Math.min(1, dt * 6);
    camera.position.set(cx - 2.6 - cam.turn * 7, 3.9 + cam.turn * 3, dist - cam.turn * 4); camera.lookAt(cx, H / 2 - 0.75, 0); camera.updateMatrixWorld();
    for (const { t, g } of tags) { const [a, y] = s.px(V(g.a - 0.5, 0, 0.9)), [b] = s.px(V(g.b + 0.6, 0, 0.9)); t.style.transform = `translate(${a}px, ${y + 10}px)`; t.style.width = Math.max(72, b - a) + 'px'; }
    if (hot >= 0) { const m = list[hot], [a, y] = s.px(V(m.x, Math.max(m.p, m.o ?? 0) / max * H, 0)); tip.style.transform = `translate(${Math.max(70, Math.min(s.w - 70, a))}px, ${y}px) translate(-50%, -115%)`; }
    return !!drag || Math.abs(want - cx) > 0.003;
  };
  s.onSeen = () => {
    tween(up, { v: 1, duration: 1.1 + Math.min(1.4, n * 0.02), ease: 'none', onUpdate: build });
    tween(cam, { turn: 0, duration: 1.8, ease: 'expo.out', onUpdate: s.go });
  };
  // A long season travels past as the section scrolls by, until it is dragged.
  if (!calm) window.ScrollTrigger?.create({ trigger: host, start: 'top 70%', end: 'bottom 20%', onUpdate: (t) => { if (!own && end > min) { want = min + (end - min) * t.progress; s.go(); } } });

  const cast = rayFrom(s), under = (e) => { ours.boundingSphere = theirs.boundingSphere = null; return cast(e).intersectObjects([ours, theirs])[0]?.instanceId ?? -1; };
  const heat = (i) => {
    canvas.style.cursor = i >= 0 ? 'pointer' : end > min ? 'grab' : ''; if (i === hot) return; hot = i; paint(); tip.classList.toggle('on', i >= 0);
    if (i >= 0) { const m = list[i]; tip.innerHTML = `<b>${m.p} : ${m.o ?? '&ndash;'}</b>${m.no}, ${m.r === 'W' ? 'won' : m.r === 'L' ? 'lost' : 'tied'}`; } s.go();
  };
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, w: want, far: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) { heat(under(e)); return; } const k = e.clientX - drag.x; drag.far = Math.max(drag.far, Math.abs(k)); if (drag.far > 4) own = true; want = Math.max(min, Math.min(end, drag.w - k / s.w * view)); s.go(); });
  canvas.addEventListener('pointerup', (e) => { const g = drag; drag = null; if (g && g.far < 5) { const i = under(e); if (i >= 0) { heat(i); onPick?.(list[i]); } } });
  canvas.addEventListener('pointercancel', () => { drag = null; }); canvas.addEventListener('pointerleave', () => { if (!drag) heat(-1); });
  s.start();
}
