/* Records: the ten best teams of one record as blocks with their emblems.
 * Pick another record and the same teams walk to their new places. */
import { stage, tween, calm, phone, el, rayFrom } from './stage.js';

/** logo(n, ext) -> image url. show({ dp, list: [{ n, m, g, v, href }] }) draws a record. */
export async function podium(host, logo) {
  const s = await stage(host, { fov: 7, label: 'The ten best teams of the chosen record as blocks, tallest first' });
  const { T, scene, camera, canvas } = s, H = 3.1, live = new Map(), loader = new T.TextureLoader();
  scene.add(new T.HemisphereLight(0xffffff, 0x2a2c30, 1.8));
  const sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(-4, 7, 7); scene.add(sun);
  const box = new T.BoxGeometry(0.86, 1, 0.86).translate(0, 0.5, 0), face = new T.PlaneGeometry(0.5, 0.5), cam = { turn: calm ? 0 : 1 };
  let count = 10, dp = 1, dist = 10; const gap = phone() ? 1 : 1.3, face0 = phone() ? 1 : 1.18; // wide screens: wider blocks, room for names
  const build = (r) => {
    const g = new T.Group(), m = new T.Mesh(box, new T.MeshLambertMaterial({ color: 0x25282d }));
    const f = new T.Mesh(face, new T.MeshBasicMaterial({ transparent: true, opacity: 0 })); f.position.z = 0.436; g.add(m, f); scene.add(g);
    loader.load(logo(r.n, r.g), (t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const a = t.image.width / t.image.height; f.scale.set(Math.min(1, a), Math.min(1, 1 / a), 1); f.material.map = t; f.material.opacity = 1; f.material.needsUpdate = true; s.go(); }, undefined, () => {});
    const l = el('p3-t', '<b></b><a></a>'), a = l.lastChild; a.href = r.href; a.textContent = r.m; host.append(l);
    return { g, m, f, l, x: 0, h: 0.001, v: 0 };
  };
  const drop = (b) => { scene.remove(b.g); b.l.remove(); b.f.material.map?.dispose(); b.f.material.dispose(); b.m.material.dispose(); s.go(); };
  let last; document.addEventListener('theme', () => last && show(last));
  const show = (d) => {
    last = d;
    dp = d.dp; count = phone() ? 6 : 10; const list = d.list.slice(0, count), top = list[0]?.v || 1, ids = new Set(list.map((r) => r.n));
    live.forEach((b, id) => { if (ids.has(id)) return; live.delete(id); b.l.classList.add('off'); tween(b, { h: 0.001, duration: 0.35, ease: 'power3.in', overwrite: true, onUpdate: () => { place(b); s.go(); }, onComplete: () => drop(b) }); });
    list.forEach((r, i) => {
      let b = live.get(r.n); if (!b) { b = build(r); b.x = i; live.set(r.n, b); }
      b.l.classList.toggle('one', i === 0);
      const day = document.documentElement.classList.contains('light'), c = new T.Color(i ? (day ? 0xcfd5d9 : 0x3d3d3d) : day ? 0x2a2f33 : 0xf4f4f4).lerp(new T.Color(day ? 0xa9b2b8 : 0x1f1f1f), i / count); tween(b.m.material.color, { r: c.r, g: c.g, b: c.b, duration: 0.5 });
      tween(b, { x: i, h: Math.max(0.02, r.v / top * H), v: r.v, duration: 0.75, delay: i * 0.035, ease: 'back.out(1.25)', overwrite: true, onUpdate: s.go });
    });
    s.resize(); s.go();
  };
  const place = (b) => {
    const h = Math.max(0.001, b.h); const X = b.x * gap; b.g.position.x = X; b.m.scale.set(face0, h, 1); b.f.position.y = h - 0.36; b.f.visible = h > 0.7;
    const [x, y] = s.px(new T.Vector3(X, h, 0)), [x0, y0] = s.px(new T.Vector3(X, 0, 0.43)), [v, a] = b.l.children;
    v.textContent = b.v.toFixed(dp); v.style.transform = `translate(${x}px, ${y - 10}px) translate(-50%, -100%)`;
    a.style.transform = `translate(${x0}px, ${y0 + 8}px) translate(-50%, 0)`; a.style.maxWidth = s.px(new T.Vector3(X + gap, 0, 0.43))[0] - x0 - 8 + 'px';
  };
  s.resize = () => { const half = Math.tan(3.5 * Math.PI / 180); dist = Math.max((H + 1.7) / 2 / half, (count * gap + 0.3) / 2 / half / camera.aspect); camera.near = dist / 2; camera.updateProjectionMatrix(); };
  s.tick = () => { const mid = (count - 1) / 2 * gap; camera.position.set(mid - cam.turn * 9, 3.3 + cam.turn * 2, dist); camera.lookAt(mid, H / 2 - 0.08, 0); camera.updateMatrixWorld(); live.forEach(place); return false; };
  s.onSeen = () => tween(cam, { turn: 0, duration: 1.4, ease: 'expo.out', onUpdate: s.go });
  const cast = rayFrom(s), under = (e) => { const hit = cast(e).intersectObjects([...live.values()].map((b) => b.m))[0]; return hit && [...live.values()].find((b) => b.m === hit.object); };
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = under(e) ? 'pointer' : ''; });
  canvas.addEventListener('click', (e) => under(e)?.l.lastChild.click());
  s.start();
  return { show };
}
