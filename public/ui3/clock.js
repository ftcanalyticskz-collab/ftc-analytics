/* Match Analysis: two YouTube players on one match clock. The server knows the second of its stream at which every match starts (src/lib/matchVideo.ts). */
const season = document.documentElement.dataset.season, $ = (s) => document.getElementById('sk-' + s), q = new URLSearchParams(location.search);
const at = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), day = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const LEN = 158, PH = [['Auto', 0, 30], ['Drivers get ready', 30, 38], ['TeleOp', 38, 138], ['Endgame', 138, LEN]], SIDES = ['A', 'B'];
const clamp = (x) => Math.min(LEN, Math.max(0, x)), names = (m) => m.tm.map((t) => t.m).join(' and '), tele = (m) => m.te + m.en, face = (t, px) => `<img src="${t.g ? (px > 48 ? `/team-logos/${t.n}.${t.g}` : `/team-logos/s/${t.n}.webp`) : `/api/avatar/${t.n}`}" alt="" width="${px}" height="${px}">`;
const api = async (p) => { const r = await fetch(`/api/concept/${season}/video${p}`); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const say = (s) => { $('msg').textContent = s; };

const pick = { A: null, B: null }, nudge = { A: 0, B: 0 }, P = {}, known = new Map();
let t = clamp(Number(q.get('t')) || 0), on = false, live = false, held = null, seekAt = 0, busyAt = 0, askedAt = 0, sound = 'A', drag = false, run = 0, list = [], shown = 10;
const base = (k) => pick[k].s + nudge[k], place = (k) => P[k].getCurrentTime() - base(k);
const clock = (x) => { const s = Math.round(x < 30 ? 150 - x : x < 38 ? 38 - x : LEN - x); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const trk = $('trk');
trk.innerHTML = PH.map(([n, a, b]) => `<div style="left:${a / LEN * 100}%;width:${(b - a) / LEN * 100}%"><i></i></div>${a === 30 ? '' : `<span style="left:${a / LEN * 100}%">${n}</span>`}`).join('') + '<u></u>';
trk.setAttribute('aria-valuemax', LEN);
const fills = [...trk.querySelectorAll('div i')], needle = trk.querySelector('u');
function show() {
  const ph = (PH.find((p) => t < p[2]) ?? PH[3])[0], c = clock(t);
  $('clk').textContent = c; $('ph').textContent = ph; needle.style.left = `${t / LEN * 100}%`;
  fills.forEach((f, i) => { f.style.transform = `scaleX(${Math.min(1, Math.max(0, (t - PH[i][1]) / (PH[i][2] - PH[i][1])))})`; });
  trk.setAttribute('aria-valuenow', Math.round(t)); trk.setAttribute('aria-valuetext', `${ph}, ${c}`);
  $('play').textContent = on ? 'Pause' : t >= LEN ? 'Play again' : 'Play both';
}

function draw() {
  const { A: a, B: b } = pick; $('play').disabled = !a || !b;
  for (const k of SIDES) { const m = pick[k]; if (!m) { $(k).innerHTML = ''; continue; }
    $(k).innerHTML = `<div class="sk-hd"><b>${m.p}</b><div class="sk-tm">${m.tm.map((x) => `<a href="/en/${season}/teams/${x.n}">${face(x, 22)}<span>${at(x.m)}</span></a>`).join('')}<small>${at(m.place)}</small><small class="sk-al ${m.side}" title="${m.side === 'red' ? 'Red' : 'Blue'} alliance">${m.side === 'red' ? 'Red' : 'Blue'} alliance</small></div><button type="button" class="sk-snd" data-s="${k}" aria-pressed="${sound === k}" aria-label="Sound of ${at(names(m))}">Sound</button></div>
      <div class="sk-v"><div class="sk-pre" id="sk-p${k}"><div>${m.tm.map((x) => face(x, 104)).join('')}</div>${at(m.ev)}, ${at(m.no)}<br>${day(m.d)}</div></div>`; }
  $('sync').innerHTML = SIDES.filter((k) => pick[k]).map((k) => `<p><button type="button" data-n="${k}-5" aria-label="5 seconds earlier">&minus;5</button><button type="button" data-n="${k}-.5" aria-label="Half a second earlier">&minus;</button><output id="sk-n${k}">${nudge[k].toFixed(1)} s</output><button type="button" data-n="${k}+.5" aria-label="Half a second later">+</button><button type="button" data-n="${k}+5" aria-label="5 seconds later">+5</button><span>${at(names(pick[k]))}</span></p>`).join('');
  $('gap').hidden = !a || !b || a.id === b.id;
  if (a && b) {
    const rows = [['Auto', a.au, b.au], ['TeleOp', tele(a), tele(b)], ['Without fouls', a.p, b.p]], max = Math.max(1, a.p, b.p), up = b.p >= a.p, gap = Math.abs(b.p - a.p);
    $('cmp').innerHTML = rows.map(([n, x, y]) => `<li><b>${x}</b><s><i style="width:${Math.max(0, x) / max * 100}%"></i></s><em>${n}</em><s><i style="width:${Math.max(0, y) / max * 100}%"></i></s><b>${y}</b></li>`).join('');
    const au = up ? b.au - a.au : a.au - b.au, te = gap - au, who = names(up ? b : a), more = au > te ? ['Auto', au] : ['TeleOp', te], less = au > te ? ['TeleOp', te] : ['Auto', au];
    $('say').textContent = !gap ? 'Both alliances scored the same.' : less[1] < 0 ? `${who} scored ${gap} more: ${more[1]} more in ${more[0]}, ${-less[1]} fewer in ${less[0]}.` : `${who} scored ${gap} more. ${more[0]} made ${more[1]} of those points.`;
  }
  drawList(); show();
}
function drawList() {
  $('li').innerHTML = list.slice(0, shown).map((m) => `<li><b>${m.p}</b><div><strong>${at(names(m))}</strong><small>${at([m.place, m.ev, m.no, day(m.d)].filter(Boolean).join(', '))}</small></div><span>${[['A', 'Left'], ['B', 'Right']].map(([k, n]) => `<button type="button" data-p="${k}${at(m.id)}" aria-pressed="${pick[k]?.id === m.id}" aria-label="${n}: ${at(names(m))}, ${m.p}">${n}</button>`).join('')}</span></li>`).join('');
  $('more').hidden = list.length <= shown;
}

/** YouTube's player answers to messages, the same ones its own script sends, so no outside script runs on this page. */
const YT = 'https://www.youtube-nocookie.com';
class Player {
  constructor(k, { onReady, onState, onError }) {
    const f = this.f = document.createElement('iframe'), m = pick[k];
    this.state = -1; this.time = 0; this.seen = 0; this.rate = 1;
    f.title = `${names(m)}, ${m.ev}`; f.allow = 'autoplay; fullscreen; picture-in-picture'; f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.src = `${YT}/embed/${encodeURIComponent(m.v)}?${new URLSearchParams({ enablejsapi: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1, start: Math.max(0, Math.floor(base(k) + t)), origin: location.origin })}`;
    this.hear = (e) => {
      if (e.source !== f.contentWindow || e.origin !== YT) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      const i = d.info;
      if (d.event === 'onError') onError();
      if (d.event === 'onReady') { clearInterval(this.hi); for (const x of ['onError', 'onStateChange']) this.call('addEventListener', x); onReady(); }
      if (d.event === 'onStateChange') { this.state = Number(i); onState(this.state); }
      if (!i || typeof i !== 'object') return;
      if (i.playerState != null) this.state = i.playerState;
      if (i.playbackRate != null) this.rate = i.playbackRate;
      if (i.currentTime != null && !(performance.now() < this.until && Math.abs(i.currentTime - this.goal) > 3)) { this.time = i.currentTime; this.seen = performance.now(); }
    };
    addEventListener('message', this.hear); $('p' + k).replaceWith(f);
    this.hi = setInterval(() => this.send({ event: 'listening' }), 250);
  }
  send(o) { this.f.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT); }
  call(func, ...args) { this.send({ event: 'command', func, args }); }
  getPlayerState() { return this.state; }
  /** Carried forward between two messages. */
  getCurrentTime() { return this.time + (this.state === 1 ? Math.min(1, (performance.now() - this.seen) / 1000) * this.rate : 0); }
  playVideo() { this.call('playVideo'); }
  pauseVideo() { this.call('pauseVideo'); }
  /** The old time still arrives for a moment after a jump; it is not taken. */
  seekTo(s) { this.time = this.goal = s; this.seen = performance.now(); this.until = this.seen + 1500; this.call('seekTo', s, true); }
  mute() { this.call('mute'); }
  unMute() { this.call('unMute'); }
  setPlaybackRate(r) { if (r !== this.rate) this.call('setPlaybackRate', r); }
  destroy() { clearInterval(this.hi); removeEventListener('message', this.hear); this.f.remove(); }
}
async function openPlayers() {
  const my = ++run; live = false; say('Loading both videos');
  await Promise.race([Promise.all(SIDES.map((k) => new Promise((onReady) => {
    P[k] = new Player(k, { onReady, onState: (s) => paused(k, s), onError: () => { if (my === run) { drop(); draw(); say(`The video of ${names(pick[k])} cannot be played here.`); } } });
  }))), new Promise((r) => { setTimeout(r, 15000, 'late'); })]).then((x) => { if (x === 'late' && my === run) { drop(); draw(); say('YouTube did not load. Check the connection and try again.'); } });
  if (my !== run) return;
  live = true; if (on) say(''); hear(); seek(t); if (on) go();
}
function hear() { for (const k of SIDES) if (live) P[k][k === sound ? 'unMute' : 'mute'](); document.querySelectorAll('.sk-snd').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === sound)); }
function go() { held = null; askedAt = performance.now(); P.A.playVideo(); P.B.playVideo(); }
function stop() { on = false; held = null; if (live) for (const k of SIDES) P[k].pauseVideo(); show(); }
/** Takes both players away; the pictures come back with draw(). */
function drop() { stop(); run++; live = false; for (const k of SIDES) { P[k]?.destroy(); delete P[k]; } }
function seek(x) { t = clamp(x); if (live) for (const k of SIDES) P[k].seekTo(base(k) + t, true); seekAt = performance.now() + 1500; show(); }
/** A pause made inside one player pauses both. */
function paused(k, s) { if (live && on && s === 2 && held !== k && P[k === 'A' ? 'B' : 'A'].getPlayerState() === 1) setTimeout(() => { if (on && held !== k && P[k].getPlayerState() === 2) stop(); }, 200); }
setInterval(() => {
  if (!live || !on) return;
  const a = P.A.getPlayerState(), b = P.B.getPlayerState(), now = performance.now();
  if (a === 1 || b === 1) askedAt = 0; else if (askedAt && now - askedAt > 7000) { askedAt = 0; say('If nothing plays, tap each video once.'); }
  if (held) { if (P[held === 'A' ? 'B' : 'A'].getPlayerState() === 1) { P[held].playVideo(); held = null; busyAt = now + 2500; say(''); } return; }
  // One is loading or shows an ad: the other waits for it.
  if ((a === 1 && b === 1) || busyAt < now - 1500) busyAt = now;
  else if (now - busyAt > 700) for (const [k, o, s, so] of [['A', 'B', a, b], ['B', 'A', b, a]]) if (s === 1 && so !== 1 && so !== 2) { held = k; P[k].pauseVideo(); say(`Waiting for ${names(pick[o])}`); return; }
  if (a !== 1 || b !== 1) return;
  const d = place('B') - place('A');
  if (Math.abs(d) > 1) { if (now > seekAt) { P.B.seekTo(base('B') + place('A') + .3, true); seekAt = now + 3000; } } else P.B.setPlaybackRate(d > .12 ? .75 : d < -.12 ? 1.25 : 1);
  if (drag) return; // the finger holds the mark, not the video
  t = clamp(place('A')); if (t >= LEN) stop(); else show();
}, 120);

function choose(k, m) {
  drop();
  const o = k === 'A' ? 'B' : 'A'; if (pick[o]?.id === m.id) { pick[o] = pick[k]; nudge[o] = nudge[k]; } // the match of the other side: they swap
  pick[k] = m; nudge[k] = 0; t = 0; say(''); draw();
}
$('play').onclick = () => { if (on) { stop(); return; } if (t >= LEN) seek(0); on = true; show(); if (live) go(); else openPlayers(); };
document.querySelector('.sk').addEventListener('click', (e) => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.j) seek(t + Number(d.j));
  if (d.s) { sound = d.s; hear(); }
  if (d.n) { const k = d.n[0]; nudge[k] = Math.round((nudge[k] + Number(d.n.slice(1))) * 10) / 10; $('n' + k).textContent = `${nudge[k].toFixed(1)} s`; if (live) P[k].seekTo(base(k) + t, true); }
  if (d.p) { choose(d.p[0], known.get(d.p.slice(1))); document.querySelector(`[data-p="${d.p}"]`)?.focus({ preventScroll: true }); }
});
$('link').onclick = async () => {
  if (!pick.A || !pick.B) return;
  const u = new URL(location.href); u.search = new URLSearchParams({ a: pick.A.id, b: pick.B.id, t: String(Math.round(t)) }); history.replaceState(history.state, '', u);
  try { await navigator.clipboard.writeText(u.href); say('Link copied. It opens these two matches at this second.'); } catch { say('The link is in the address bar.'); }
};
const where = (e) => { const r = trk.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width * LEN); };
trk.onpointerdown = (e) => { trk.setPointerCapture(e.pointerId); drag = true; t = where(e); show(); };
trk.onpointermove = (e) => { if (drag) { t = where(e); show(); } };
trk.onpointerup = (e) => { if (drag) { drag = false; seek(where(e)); } };
trk.onpointercancel = () => { if (drag) { drag = false; seek(t); } };
trk.onkeydown = (e) => { const j = { ArrowLeft: -5, ArrowRight: 5, Home: -LEN, End: LEN }[e.key]; if (j) { e.preventDefault(); seek(t + j); } };

const keep = (rows) => { for (const m of rows) known.set(m.id, m); return rows; };
$('more').onclick = () => { shown += 10; drawList(); };
/* The list below: the season's best, or the matches of a chosen team, of a chosen event, or of that team at that event. */
const by = { team: null, event: null }, res = $('r'), box = $('q');
let found = [], mark = 0, wait = 0, eager = false, ask = 0, load = 0;
const close = () => { res.hidden = true; box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); };
function hint() {
  res.innerHTML = found.map((x, i) => `<li role="option" id="sk-o${i}" data-i="${i}" aria-selected="${i === mark}">${x.kind === 'team' ? face({ n: x.number }, 32) : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4"/></svg>'}<span><b>${at(x.name)}</b><small>${at((x.kind === 'team' ? [x.number, x.city, x.country] : [x.start && day(x.start), x.city, x.country]).filter(Boolean).join(', '))}</small></span></li>`).join('');
  if (!found.length) { close(); return; }
  res.hidden = false; box.setAttribute('aria-expanded', 'true'); box.setAttribute('aria-activedescendant', `sk-o${mark}`); $('o' + mark).scrollIntoView({ block: 'nearest' });
}
async function filter() {
  const { team, event } = by, my = ++load, title = $('pt'), of = [team?.name, event?.name].filter(Boolean).join(' at ');
  $('on').hidden = !of; $('on').innerHTML = [['team', team], ['event', event]].filter(([, x]) => x).map(([k, x]) => `<button type="button" data-off="${k}" aria-label="Remove ${at(x.name)}">${at(x.name)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`).join('');
  shown = 10;
  if (!of) { list = top; title.textContent = 'Best matches with video'; drawList(); return; }
  title.textContent = `Looking for matches of ${of}`; list = []; drawList();
  try {
    let { rows } = await api(team ? `?team=${team.number}` : `?event=${encodeURIComponent(event.code)}`); if (my !== load) return;
    if (team && event) rows = rows.filter((m) => m.ec === event.code);
    list = keep(rows); title.textContent = rows.length ? (team ? `${of}: matches with video` : `${of}: best matches with video`) : `${of}: no match has a video yet`;
  } catch { if (my !== load) return; title.textContent = 'Matches did not load. Try again in a minute.'; }
  drawList();
}
function take(x) { if (!x) return; by[x.kind] = x; box.value = ''; found = []; ask++; close(); box.blur(); filter(); }
box.oninput = () => {
  clearTimeout(wait); eager = false; const w = box.value.trim(), my = ++ask; if (w.length < 2) { found = []; close(); return; }
  wait = setTimeout(async () => {
    const j = await fetch(`/api/search?season=${season}&q=${encodeURIComponent(w)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (my !== ask) return;
    typed = w;
    // Both kinds get room: a city is often a part of team names and of an event.
    const e = (j?.events ?? []).filter((x) => String(x.season) === season && !(x.start > new Date().toISOString().slice(0, 10))).slice(0, 4); found = [...(j?.teams ?? []).slice(0, 8 - e.length), ...e]; mark = 0; if (eager && found.length) { take(found[0]); return; } hint();
    if (!found.length) { res.innerHTML = `<li class="no">${j ? `Nothing found for &ldquo;${at(w)}&rdquo;` : 'Search did not answer. Try again.'}</li>`; res.hidden = false; box.setAttribute('aria-expanded', 'true'); }
  }, 200);
};
box.onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && found.length) { e.preventDefault(); mark = (mark + d + found.length) % found.length; hint(); } if (e.key === 'Escape') close(); };
box.onfocus = () => { if (found.length) hint(); };
// Enter may come before the suggestions: a number is a team as it stands, a name takes the first suggestion when it arrives.
let typed = '';
$('f').onsubmit = (e) => {
  e.preventDefault(); const w = box.value.trim(), ready = found.length && typed === w;
  if (/^\d{1,5}$/.test(w) && !(ready && mark)) take(found.find((x) => ready && x.number === Number(w)) ?? { kind: 'team', number: Number(w), name: `Team ${Number(w)}` });
  else if (ready) take(found[mark]); else eager = w.length > 1;
};
res.onpointerdown = (e) => e.preventDefault();
res.onclick = (e) => take(found[e.target.closest('[data-i]')?.dataset.i]);
box.onblur = close;
$('on').onclick = (e) => { const k = e.target.closest('[data-off]')?.dataset.off; if (k) { by[k] = null; filter(); box.focus({ preventScroll: true }); } };

let top = [];
const mine = (k) => (q.get(k) ? api(`?id=${encodeURIComponent(q.get(k))}`).catch(() => null) : null);
const bestP = api('').catch(() => null), [a, b] = await Promise.all([mine('a'), mine('b')]);
// A shared link opens at once; the list of the best matches may take longer.
if (a && b) { keep([a, b]); pick.A = a; pick.B = b; say(''); draw(); }
const best = await bestP;
top = keep(best?.rows ?? []); if (!by.team && !by.event) list = top; keep([a, b].filter(Boolean));
const other = (m) => top.find((x) => x.id !== m?.id && !x.tm.some((y) => m?.tm.some((z) => z.n === y.n))) ?? null;
// Without a choice: the best match with a video on the right, the next one of other teams on the left.
if (!a || !b) { pick.B = b ?? (a && a.id === top[0]?.id ? other(a) : top[0] ?? null); pick.A = a ?? other(pick.B); }
if (!on) say(!best ? 'Matches did not load. Reload the page in a minute.' : !top.length ? 'No match of this season has a video yet.' : (q.get('a') && !a) || (q.get('b') && !b) ? 'A match from this link has no video, so another one is shown.' : '');
if (a && b) drawList(); else draw();
