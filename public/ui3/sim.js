/* The match simulator of an event: two teams a side, the same forecast as before a real match. */
import { redChance } from './chance.js';
import { queue, queueLine } from './queue.js';
const box = document.getElementById('sim'), T = new Map(JSON.parse(box.querySelector('script').textContent).map((x) => [String(x.n), x]));
const sel = [...box.querySelectorAll('select')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let was = sel.map((s) => s.value);
const dd = sel.map((s) => window.ftcDD(s, (v) => T.get(v).src));
const show = (el, v) => { if (el.textContent === v) return; const first = !el.textContent; el.textContent = v; if (!first && !calm) el.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); };
const $ = (q) => box.querySelector(q), why = $('.sim-y'), hits = JSON.parse(why.dataset.hits), num = (n) => n.toLocaleString('en-US'), win = box.querySelectorAll('.sm-w b'), pts = box.querySelectorAll('.sim-p');
function draw() {
  const t = sel.map((s) => T.get(s.value)), pct = redChance([t[0].r, t[1].r], [t[2].r, t[3].r]), sum = [0, 2].map((k) => t[k].r[0] + t[k + 1].r[0]);
  show(win[0], `${pct}%`); show(win[1], `${100 - pct}%`); $('.sm-w').style.setProperty('--w', pct / 100);
  sum.forEach((v, i) => { show(pts[i], String(Math.max(0, Math.round(v)))); pts[i].classList.toggle('top', v > sum[1 - i]); });
  // What such a chance has been worth so far, so the figure can be checked and not only believed.
  const top = Math.max(pct, 100 - pct), ten = Math.floor(top / 10) * 10, [won, of] = hits[ten / 10 - 5];
  why.textContent = of ? `This season, alliances given ${ten}\u2013${ten + 9}% won ${num(won)} of ${num(of)} matches, ${Math.round(won / of * 100)}%.` : '';
  const parts = $('.cf-v'); parts.hidden = t.some((x) => !x.p);
  if (!parts.hidden) {
    const v = [0, 1, 2].map((k) => [t[0].p[k] + t[1].p[k], t[2].p[k] + t[3].p[k]]), most = Math.max(...v.flat(), 1);
    parts.querySelectorAll('div').forEach((row, k) => { const [r, b] = v[k], [n1, n2] = row.querySelectorAll('b'), [i1, i2] = row.querySelectorAll('i'); show(n1, r.toFixed(1)); show(n2, b.toFixed(1)); i1.style.setProperty('--w', Math.max(0, r / most)); i2.style.setProperty('--w', Math.max(0, b / most)); n1.className = r > b ? 'top' : ''; n2.className = b > r ? 'top' : ''; });
  }
  box.querySelectorAll('.sim-t').forEach((el, i) => { const [v, n] = t[i].r; el.innerHTML = `<b>${v.toFixed(1)}</b> points, ${n ? `${n} ${n === 1 ? 'match' : 'matches'} played` : 'from last season'}`; });
}
sel.forEach((s, i) => s.addEventListener('change', () => {
  // A team plays on one side only: picked twice, the two places swap.
  const twin = sel.findIndex((x, k) => k !== i && x.value === s.value);
  if (twin >= 0) { sel[twin].value = was[i]; dd[twin].sync(); }
  was = sel.map((x) => x.value); draw();
}));
draw();
/** Puts four teams on the field: red, red, blue, blue. */
export function setTeams(four) { four.forEach((n, i) => { sel[i].value = String(n); dd[i].sync(); }); was = sel.map((x) => x.value); draw(); }
export const teams = T;

/* The forecast list above: one team's matches, and a match to come opened in the simulator. */
const list = document.querySelector('.fc-l'), team = document.getElementById('fc-team');
if (team) { window.ftcDD(team, (v) => T.get(v)?.src); team.addEventListener('change', () => { for (const row of list.querySelectorAll('.cr-m')) row.hidden = !!team.value && !row.dataset.t.split(' ').includes(team.value); }); }
/* While qualification runs: how many matches the chosen team waits for. */
const wait = document.querySelector('.fc-q'); let said = '';
if (wait) {
  const all = JSON.parse(wait.dataset.q), tell = () => {
    const mine = team.value ? [...list.querySelectorAll('.cr-m[data-key^="qualification"]')].filter((r) => r.dataset.t.split(' ').includes(team.value)).map((r) => +r.dataset.key.split(':').pop()) : [], q = queue(all, mine, Date.now());
    const html = q ? queueLine(q, wait.dataset.z).map((x, i) => (i ? `<span>${x}</span>` : `<b>${x}</b>`)).join('') : ''; if (html !== said) wait.innerHTML = said = html; wait.hidden = !q;
  };
  team.addEventListener('change', tell); setInterval(tell, 60000); tell();
}
list?.addEventListener('click', (e) => { const b = e.target.closest('.fc-go'); if (!b) return; setTeams(b.dataset.t.split(',')); const t = document.getElementById('st-sim'); t.click(); t.focus(); });
