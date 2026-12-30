/* The world with every FTC country cut out of its own flag. Three uses: the
 * ground behind the front page, the flat map on Countries, one country behind a team. */
import { atlas, calm, phone } from './stage.js';
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
let uid = 0;

/** The parts of a country, biggest first, each with its box. */
const parts = (d) => d.split(/(?=M)/).filter(Boolean).map((s) => {
  const n = s.match(/-?[\d.]+/g).map(Number); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, area = 0;
  for (let i = 0; i < n.length; i += 2) {
    const x = n[i], y = n[i + 1], j = (i + 2) % n.length; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); area += x * n[j + 1] - n[j] * y;
  }
  return { s, x0, y0, x1, y1, area: Math.abs(area) };
}).sort((a, b) => b.area - a.area);

/** The mainland with the islands near it, and what lies apart (Alaska, Hawaii): each group wears a whole flag. */
export function groups(d) {
  const out = [];
  for (const p of parts(d)) {
    const g = out.find((q) => { const mx = (q.x1 - q.x0) * 0.3 + 2, my = (q.y1 - q.y0) * 0.3 + 2, x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2; return x > q.x0 - mx && x < q.x1 + mx && y > q.y0 - my && y < q.y1 + my; });
    if (g) { g.s += p.s; g.x0 = Math.min(g.x0, p.x0); g.y0 = Math.min(g.y0, p.y0); g.x1 = Math.max(g.x1, p.x1); g.y1 = Math.max(g.y1, p.y1); } else out.push({ ...p });
  }
  return out;
}

/** Paths of one country filled with its flag; the pattern goes into `defs`. */
export const flagged = (defs, d, code, px = 480) => groups(d).map((g) => {
  const id = `fg${uid++}`, w = g.x1 - g.x0, h = g.y1 - g.y0, box = { x: g.x0, y: g.y0, width: w, height: h };
  const pat = svgEl('pattern', { id, patternUnits: 'userSpaceOnUse', ...box });
  pat.append(svgEl('image', { href: `/flags/${code.toLowerCase()}-${px}.webp`, width: w, height: h, preserveAspectRatio: 'xMidYMid slice' })); defs.append(pat);
  const p = svgEl('path', { d: g.s, fill: `url(#${id})` }); p.box = g; return p;
});

const world = () => fetch('/ui3/world.json').then((r) => { if (!r.ok) throw new Error('world'); return r.json(); });
const land = (svg, W, skip) => svg.append(svgEl('path', { class: 'fm-land', d: Object.entries(W).filter(([k]) => !skip.has(k)).map(([, d]) => d).join('') }));

/** Front page. rows: [{ name, teams, c }], biggest first; pings: flag codes of the latest events. */
export async function worldGround(host, rows, pings) {
  const W = await world(), svg = svgEl('svg', { viewBox: '0 0 1000 440', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }), defs = svgEl('defs');
  svg.append(defs); const on = rows.filter((r) => W[atlas(r.name)]), at = new Map();
  land(svg, W, new Set(on.map((r) => atlas(r.name))));
  const gs = on.map((r) => { const g = svgEl('g'), ps = flagged(defs, W[atlas(r.name)], r.c); g.append(...ps); svg.append(g); const b = ps[0].box; at.set(r.c, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); return g; });
  host.append(svg); host.classList.add('on');
  const G = window.gsap; if (!G || calm || phone()) return;
  // Countries light up from the one with the most teams to the one with the fewest.
  G.from(gs, { opacity: 0, duration: 0.7, stagger: 0.05, delay: 0.25, ease: 'power2.out' });
  // A ring on every country whose event was just scored, twice: an endless one redraws the whole map in every frame.
  const rings = [...new Set(pings)].filter((c) => at.has(c)).map((c) => { const [cx, cy] = at.get(c), r = svgEl('circle', { class: 'fm-ring', cx, cy, r: 1 }); svg.append(r); return r; });
  if (rings.length) G.fromTo(rings, { attr: { r: 1 }, opacity: 1 }, { attr: { r: 22 }, opacity: 0, duration: 1.8, ease: 'power2.out', stagger: { each: 0.3, repeat: 1, repeatDelay: 2.4 }, delay: 2 });
}

/** Team page: the camera goes from the world to the team's country; a known city gets a pin in the free ground between the name and the robot card. */
const PIN = [0.57, 0.62];
export async function countryGround(host, name, code, { at = '', city = '' } = {}) {
  const W = await world(), d = W[atlas(name)]; if (!d) throw new Error('no outline for ' + name);
  const svg = svgEl('svg', { viewBox: '0 0 1000 440', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }), defs = svgEl('defs');
  svg.append(defs); land(svg, W, new Set([atlas(name)])); const ps = flagged(defs, d, code, phone() ? 480 : 960); svg.append(...ps); host.append(svg); host.classList.add('on');
  // world.json: longitude -180..180 over 1000 units, latitude 84..-58 over 440.
  const [lon, lat] = at.split(',').map(Number), px = (lon + 180) / 0.36, py = (84 - lat) * 440 / 142;
  const b = ps[0].box, to = () => { const k = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1), h = Math.max((b.y1 - b.y0) * 1.25, (b.x1 - b.x0) * 1.5 / k, 22), w = h * k; return at ? `${px - w * PIN[0]} ${py - h * PIN[1]} ${w} ${h}` : `${(b.x0 + b.x1 - w) / 2} ${(b.y0 + b.y1 - h) / 2} ${w} ${h}`; };
  if (window.gsap && !calm) window.gsap.to(svg, { attr: { viewBox: to() }, duration: 1.6, delay: 0.2, ease: 'expo.inOut', onComplete: () => window.gsap.to(svg, { scale: 1.07, transformOrigin: at ? `${PIN[0] * 100}% ${PIN[1] * 100}%` : '50% 50%', duration: 8, ease: 'power1.out' }) }); else svg.setAttribute('viewBox', to());
  addEventListener('resize', () => svg.setAttribute('viewBox', to()));
  if (!at) return;
  const pin = document.createElement('div'); pin.className = 'tp-pin'; pin.style.left = `${PIN[0] * 100}%`; pin.style.top = `${PIN[1] * 100}%`; pin.innerHTML = '<i></i><b></b><span></span>'; pin.lastChild.textContent = city; host.after(pin);
  if (window.gsap && !calm) window.gsap.timeline({ delay: 1.55 }).from(pin.children[1], { y: -28, opacity: 0, duration: 0.35, ease: 'power2.in' }).from(pin.lastChild, { opacity: 0, y: -4, duration: 0.25 }).fromTo(pin.firstChild, { scale: 0.2, opacity: 1 }, { scale: 1, opacity: 0, duration: 1.4, repeat: 1, ease: 'power2.out' }, 0.35);
}
