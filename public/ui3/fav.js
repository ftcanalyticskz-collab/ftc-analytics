/* Favourite teams and events: kept in this browser by /api/watchlist, shown as stars and on the Favourites page. */
const URLS = { team: '/api/watchlist', event: '/api/watchlist/events' };
export const fav = { team: new Set(), event: new Set() };
const at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
export const star = (kind, id, name) => `<button class="star" type="button" data-fav="${kind}" data-id="${at(id)}" data-name="${at(name)}" aria-pressed="${fav[kind].has(String(id))}">${SVG}</button>`;
export function paint() {
  for (const b of document.querySelectorAll('.star')) { const on = fav[b.dataset.fav].has(b.dataset.id); b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Remove from favourites' : 'Add to favourites'; b.setAttribute('aria-label', `${on ? 'Remove' : 'Add'} ${b.dataset.name} ${on ? 'from' : 'to'} favourites`); }
  const f = document.querySelector('.tab-f'), n = fav.team.size + fav.event.size; if (!f) return;
  f.classList.toggle('has', n > 0); f.lastChild.hidden = !n; f.lastChild.textContent = n; f.setAttribute('aria-label', `Favourites, ${n}`);
}
const waiting = []; // presses the server has not answered yet: an older answer must not undo them
const set = (kind, j) => { const l = kind === 'team' ? j?.teams : j?.events; if (l) fav[kind] = new Set(l.map(String)); for (const w of waiting) fav[w.kind][w.add ? 'add' : 'delete'](w.id); };
const tell = () => { paint(); document.dispatchEvent(new Event('fav')); };
const loaded = Promise.all(Object.entries(URLS).map(([k, u]) => fetch(u).then((r) => r.json()).then((j) => set(k, j)).catch(() => {}))).then(tell);

// One request at a time: each answer rewrites the cookie the next one starts from.
export let queue = Promise.resolve();
document.addEventListener('click', (e) => {
  const b = e.target.closest('.star'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const { fav: kind, id } = b.dataset, add = !fav[kind].has(id); b.dataset.want = add ? '1' : '';
  const me = { kind, id, add }, done = () => waiting.splice(waiting.indexOf(me), 1); waiting.push(me); fav[kind][add ? 'add' : 'delete'](id); tell();
  queue = Promise.all([loaded, queue]).then(() => fetch(URLS[kind], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [kind === 'team' ? 'team' : 'code']: id, action: add ? 'add' : 'remove' }) }))
    .then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => { done(); set(kind, j); }, () => { done(); fav[kind][add ? 'delete' : 'add'](id); set(); }).then(tell);
}, true);
