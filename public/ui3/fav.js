/* Favourite teams and events: kept in this browser by /api/watchlist, shown as stars and in one window. */
const URLS = { team: '/api/watchlist', event: '/api/watchlist/events' }, season = document.documentElement.dataset.season;
export const fav = { team: new Set(), event: new Set() };
const at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
export const star = (kind, id, name) => `<button class="star" type="button" data-fav="${kind}" data-id="${at(id)}" data-name="${at(name)}" aria-pressed="${fav[kind].has(String(id))}">${SVG}</button>`;
export function paint() {
  for (const b of document.querySelectorAll('.star')) { const on = fav[b.dataset.fav].has(b.dataset.id); b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Remove from favourites' : 'Add to favourites'; b.setAttribute('aria-label', `${on ? 'Remove' : 'Add'} ${b.dataset.name} ${on ? 'from' : 'to'} favourites`); }
  const f = document.querySelector('.bar-f'), n = fav.team.size + fav.event.size; if (!f) return;
  f.classList.toggle('has', n > 0); f.lastChild.hidden = !n; f.lastChild.textContent = n; f.setAttribute('aria-label', `Favourites, ${n}`);
}
const set = (kind, j) => { const l = kind === 'team' ? j?.teams : j?.events; if (l) fav[kind] = new Set(l.map(String)); };
const tell = () => { paint(); document.dispatchEvent(new Event('fav')); };
Promise.all(Object.entries(URLS).map(([k, u]) => fetch(u).then((r) => r.json()).then((j) => set(k, j)).catch(() => {}))).then(tell);

// One request at a time: each answer rewrites the cookie the next one starts from.
let queue = Promise.resolve();
document.addEventListener('click', (e) => {
  const b = e.target.closest('.star'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const { fav: kind, id } = b.dataset, add = !fav[kind].has(id);
  fav[kind][add ? 'add' : 'delete'](id); tell();
  queue = queue.then(() => fetch(URLS[kind], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [kind === 'team' ? 'team' : 'code']: id, action: add ? 'add' : 'remove' }) }))
    .then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => set(kind, j)).catch(() => { fav[kind][add ? 'delete' : 'add'](id); }).then(tell);
}, true);

const dlg = document.createElement('dialog'); dlg.className = 'ctd fv'; dlg.setAttribute('aria-labelledby', 'fv-h'); document.body.append(dlg);
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.ctd-x')) dlg.close(); });
const shell = (html) => { dlg.innerHTML = `<div class="ctd-card"><button class="ctd-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button><h2 id="fv-h">Favourites</h2>${html}</div>`; paint(); };
document.querySelector('.bar-f')?.addEventListener('click', async () => {
  shell('<p class="em">Loading&hellip;</p>'); dlg.showModal(); await queue;
  try {
    const r = await fetch(`/api/watchlist/${season}`); if (!r.ok) throw 0; const j = await r.json();
    const day = (iso) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Date to come');
    const teams = j.teams.map((t) => `<div class="tt"><a href="/en/${season}/teams/${t.n}"><img src="${t.g ? `/team-logos/${t.n}.${t.g}` : `/api/avatar/${t.n}`}" alt="" width="28" height="28"><span><b>${at(t.m)}</b><em>${t.n}${t.r ? `, #${t.r.toLocaleString('en-US')} in the world` : ''}</em></span></a>${star('team', t.n, t.m)}</div>`).join('');
    const events = j.events.map((v) => `<div class="tt"><a href="/en/${season}/events/${encodeURIComponent(v.k)}">${v.c ? `<img src="/flags/${v.c}-80.png" alt="" width="28" height="16">` : ''}<span><b>${at(v.n)}</b><em>${day(v.a)}, ${v.v === 'live' ? 'live now' : v.v === 'upcoming' ? 'upcoming' : 'finished'}</em></span></a>${star('event', v.k, v.n)}</div>`).join('');
    shell(teams || events ? (teams ? `<h3>Teams</h3>${teams}` : '') + (events ? `<h3>Events</h3>${events}` : '') : '<p class="em">Nothing here yet. Press the star next to a team or an event to keep it here.</p>');
  } catch { shell('<p class="em">Favourites are not loading. Close this window and try again.</p>'); }
});
