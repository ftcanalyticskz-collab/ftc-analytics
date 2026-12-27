/* Alliance pick: who fits your team best, and who is likely gone before your turn. */
import { redChance } from './chance.js';
import { setTeams, teams } from './sim.js';
const box = document.getElementById('pk'), sel = box.querySelector('select'), note = box.querySelector('[aria-live]'), body = box.querySelector('tbody'), gone = box.querySelector('.pk-g');
const all = [...teams.values()].sort((a, b) => b.r[0] - a.r[0]), size = +box.dataset.n, PHASE = ['Auto', 'TeleOp', 'Endgame'];
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), season = location.pathname.split('/')[2];
const dd = window.ftcDD(sel, (v) => teams.get(v).src);
const count = size <= 10 ? 2 : size <= 20 ? 4 : size <= 40 ? 6 : 8;
/* A team's place at this event in each phase, best first. */
const spots = PHASE.map((_, k) => new Map(all.filter((x) => x.p).sort((a, b) => b.p[k] - a.p[k]).map((x, i) => [x.n, i]))), top = Math.max(3, Math.ceil(spots[0].size / 4));

/* Alliances are chosen in rank order: a captain, then the strongest team still free. On the events of 2026-27 already played, 3 of 4 teams this names as gone really were. */
function before(me) {
  const order = all.filter((x) => x.rk).sort((a, b) => a.rk - b.rk), out = new Map();
  for (let seed = 1; seed <= count; seed += 1) {
    const cap = order.find((x) => !out.has(x.n)); if (!cap) break;
    if (cap === me) return { out, seed };
    out.set(cap.n, seed);
    const next = all.find((x) => !out.has(x.n)); if (next) out.set(next.n, seed);
    if (next === me) { out.delete(me.n); return { out, by: cap, at: seed }; }
  }
  out.delete(me.n); return { out, late: true };
}

const who = (x) => `<b>${esc(x.m)}</b>`;
function draw() {
  const me = teams.get(sel.value), ranked = !!me.rk, picked = all.some((x) => x.s), turn = ranked ? before(me) : null;
  const weak = me.p ? [0, 1, 2].sort((a, b) => spots[b].get(me.n) - spots[a].get(me.n))[0] : -1, soft = weak >= 0 && spots[weak].get(me.n) >= top;
  // Without a turn of its own a team is chosen, it does not choose: nobody is crossed off then.
  const out = turn?.seed ? turn.out : new Map(), free = all.filter((x) => x !== me && !out.has(x.n)).slice(0, 10);
  note.innerHTML = [`${me.r[0].toFixed(1)} expected points${soft ? `, weakest in ${PHASE[weak]}` : ''}.`,
    !ranked ? 'After the qualification matches this list also shows who is likely gone before your turn.'
      : turn.seed ? `Rank ${me.rk}, so you choose ${turn.seed === 1 ? 'first' : `as captain ${turn.seed} of ${count}`}.`
        : turn.by ? `Rank ${me.rk}. ${who(turn.by)}, captain ${turn.at}, would likely invite you.` : `Rank ${me.rk}, outside the ${count} captains, so another team has to invite you.`,
    picked ? 'The alliances here are already made: this shows how the choice looked.' : ''].filter(Boolean).join(' ');
  body.innerHTML = free.map((x, i) => {
    const rest = all.filter((y) => y !== me && y !== x).slice(0, 2), pct = redChance([me.r, x.r], rest.map((y) => y.r)), covers = soft && x.p && spots[weak].get(x.n) < top;
    return `<tr><td class="et-p">${i + 1}</td><td><a href="/en/${season}/teams/${x.n}"><img src="${esc(x.src)}" alt="" width="28" height="28" loading="lazy"><span><b>${esc(x.m)}</b><em>${x.n}${picked && x.s && x.s === me.s ? ', your partner here' : covers ? `, strong ${PHASE[weak]}` : ''}</em></span></a></td>
      <td class="r"><b>${Math.round(me.r[0] + x.r[0])}</b></td><td class="r">${pct}%</td>${PHASE.map((_, k) => `<td class="r${covers && k === weak ? ' on' : ''}">${x.p ? x.p[k].toFixed(1) : '&ndash;'}</td>`).join('')}<td class="r"><button type="button" class="cc-btn" data-t="${[me.n, x.n, ...rest.map((y) => y.n)]}" aria-label="Simulate a match with ${esc(x.m)}"><span>Simulate</span></button></td></tr>`;
  }).join('');
  gone.innerHTML = out.size ? `<b>Likely gone before your turn:</b> ${[...out.keys()].map((n) => esc(teams.get(String(n)).m)).join(', ')}.` : '';
}
try { const v = localStorage.getItem('ftc-my-team'); if (teams.has(v)) { sel.value = v; dd.sync(); } } catch {}
sel.addEventListener('change', () => { try { localStorage.setItem('ftc-my-team', sel.value); } catch {} draw(); });
body.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; setTeams(b.dataset.t.split(',')); const t = document.getElementById('st-sim'); t.click(); t.focus(); });
draw();
