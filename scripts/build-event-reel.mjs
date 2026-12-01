#!/usr/bin/env node
/**
 * Собирает HyperFrames-проект ролика про турнир из данных:
 * `node scripts/build-event-reel.mjs press/posts/video/event-data.json press/video/kzalq2-reel`
 *
 * Сцены пишутся как обычный HTML с готовой разметкой, а не строятся скриптом в
 * рантайме: так ролик остаётся редактируемым в HyperFrames, а пересборка нужна
 * только когда поменялись данные.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const dataPath = process.argv[2] ?? 'press/posts/video/event-data.json';
const projectDir = process.argv[3] ?? 'press/video/kzalq2-reel';
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const roster = JSON.parse(fs.readFileSync(path.join(path.dirname(dataPath), 'kzalq2-roster.json'), 'utf8'));

/** Имя с афиши -- то, под которым команду знают зрители. */
const posterName = new Map(roster.teams.filter((t) => t.number).map((t) => [t.number, t.poster]));

const W = 1080;
const H = 1920;
const FPS = 30;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Школа в том виде, в каком её стоит показать: FTC пишет туда и склейки через `&`. */
function school(team) {
  const raw = (team.school ?? '').split('&')[0].trim().replace(/^LLP\s*"|"$/g, '');
  if (!raw || raw === 'Home School' || raw === 'Family/Community') return 'частная команда';
  return raw.length > 26 ? `${raw.slice(0, 25)}…` : raw;
}

const city = (t) => (t.city ?? '').trim().replace(/,.*$/, '').replace(/^\w/, (c) => c.toUpperCase());
const label = (t) => posterName.get(t.number) ?? t.name;

const teams = data.teams;
const withOpr = teams.filter((t) => t.prior).sort((a, b) => b.prior.opr - a.prior.opr);
const cities = [...new Set(teams.map(city).filter(Boolean))];
const rookies = teams.filter((t) => t.rookieYear === data.season).length;
const unlisted = data.unlisted ?? [];
const total = teams.length + unlisted.length;

// ---------------------------------------------------------------- сцена 1: заголовок

const TITLE_DUR = 6.5;
const line1 = 'ALMATY';
const line2 = 'PALANTYR';

/** Буква падает с неба и ударяется о свою строку. */
function letters(word, idPrefix) {
  return [...word]
    .map((ch, i) => `<span class="ltr" id="${idPrefix}-${i}">${esc(ch)}</span>`)
    .join('');
}

const titleScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--ground); overflow: hidden; font-family: "Archivo Black", sans-serif; }
    #title-kicker { position: absolute; left: 120px; width: 660px; top: 330px; font-family: Oswald, sans-serif; font-size: 36px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--accent); }
    #title-glow { position: absolute; left: -20%; top: 18%; width: 140%; height: 50%; background: radial-gradient(ellipse at center, rgba(255,107,26,0.35), transparent 65%); }
    #title-stack { position: absolute; left: 120px; width: 660px; top: 500px; text-align: center; }
    .word { display: block; line-height: 0.92; white-space: nowrap; }
    .ltr { display: inline-block; color: var(--ink); font-size: 126px; letter-spacing: -0.02em; will-change: transform; }
    #title-l2 .ltr { color: var(--accent); font-size: 104px; }
    #title-rule { position: absolute; left: 120px; top: 860px; width: 660px; height: 8px; background: var(--accent); transform-origin: left center; }
    #title-sub { position: absolute; left: 120px; width: 660px; top: 900px; text-align: center; font-family: Oswald, sans-serif; font-size: 50px; letter-spacing: 0.16em; color: var(--ink); text-transform: uppercase; }
    #title-meta { position: absolute; left: 120px; width: 660px; top: 990px; text-align: center; font-family: Inter, sans-serif; font-weight: 700; font-size: 38px; letter-spacing: 0.06em; color: var(--muted); }
  </style>
  <div id="root" data-composition-id="title" data-width="${W}" data-height="${H}">
    <div id="title-glow" class="clip" data-start="0" data-duration="${TITLE_DUR}" data-track-index="0"></div>
    <div id="title-kicker" class="clip" data-start="0" data-duration="${TITLE_DUR}" data-track-index="0">FTC Казахстан · 2026</div>
    <div id="title-stack" class="clip" data-start="0" data-duration="${TITLE_DUR}" data-track-index="1">
      <span class="word" id="title-l1">${letters(line1, 'a')}</span>
      <span class="word" id="title-l2">${letters(line2, 'b')}</span>
    </div>
    <div id="title-rule" class="clip" data-start="2.6" data-duration="${TITLE_DUR - 2.6}" data-track-index="2"></div>
    <div id="title-sub" class="clip" data-start="2.8" data-duration="${TITLE_DUR - 2.8}" data-track-index="2">FIRST Regional 2026</div>
    <div id="title-meta" class="clip" data-start="3.4" data-duration="${TITLE_DUR - 3.4}" data-track-index="2">28 ноября · Алматы</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const fall = (sel, at) => {
      tl.fromTo(sel, { y: -1500, rotation: -14, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: 0.44, ease: "power3.in" }, at);
      // Отдача от удара: строка проседает и возвращается.
      tl.to(sel, { scaleY: 0.78, scaleX: 1.12, duration: 0.06, ease: "none" }, at + 0.44);
      tl.to(sel, { scaleY: 1, scaleX: 1, duration: 0.34, ease: "elastic.out(1, 0.4)" }, at + 0.5);
    };
    ${[...line1].map((_, i) => `fall("#a-${i}", ${(0.15 + i * 0.13).toFixed(2)});`).join('\n    ')}
    ${[...line2].map((_, i) => `fall("#b-${i}", ${(1.25 + i * 0.12).toFixed(2)});`).join('\n    ')}
    tl.fromTo("#title-glow", { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out" }, 0.4);
    tl.fromTo("#title-rule", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power4.out" }, 2.6);
    tl.fromTo("#title-sub", { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 2.8);
    tl.fromTo("#title-meta", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 3.4);
    tl.to("#title-stack", { y: -40, duration: 1.4, ease: "none" }, ${TITLE_DUR - 1.5});
    window.__timelines["title"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- сцена 2: масштаб

const SCALE_DUR = 4.2;
const scaleRows = [
  { n: total, label: 'команд на поле' },
  { n: cities.length, label: 'городов Казахстана' },
  { n: rookies, label: 'из них новички сезона' },
];

const scaleScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--ground); overflow: hidden; }
    #scale-list { position: absolute; left: 140px; width: 640px; top: 560px; }
    .srow { display: flex; align-items: baseline; gap: 32px; margin-bottom: 76px; }
    .snum { font-family: "Archivo Black", sans-serif; font-size: 150px; line-height: 0.9; color: var(--accent); min-width: 230px; }
    .slab { font-family: Inter, sans-serif; font-weight: 700; font-size: 40px; color: var(--ink); letter-spacing: 0.01em; }
  </style>
  <div id="root" data-composition-id="scale" data-width="${W}" data-height="${H}">
    <div id="scale-list" class="clip" data-start="0" data-duration="${SCALE_DUR}" data-track-index="0">
${scaleRows.map((r, i) => `      <div class="srow" id="scale-row-${i}"><span class="snum" id="scale-num-${i}">0</span><span class="slab">${esc(r.label)}</span></div>`).join('\n')}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const count = (sel, to, at) => {
      const node = document.querySelector(sel);
      const box = { v: 0 };
      tl.fromTo(box, { v: 0 }, { v: to, duration: 0.7, ease: "power2.out", onUpdate: () => { node.textContent = Math.round(box.v); } }, at);
    };
${scaleRows.map((r, i) => `    tl.fromTo("#scale-row-${i}", { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, ${(0.1 + i * 0.75).toFixed(2)});
    count("#scale-num-${i}", ${r.n}, ${(0.1 + i * 0.75).toFixed(2)});`).join('\n')}
    window.__timelines["scale"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- сцена 3: состав

const PAGE_SIZE = 9;
const rosterEntries = [
  ...teams.map((t) => ({ num: t.number, name: label(t), city: city(t), school: school(t) })),
  ...unlisted.map((name) => ({ num: null, name, city: '', school: '' })),
];
const pages = [];
for (let i = 0; i < rosterEntries.length; i += PAGE_SIZE) pages.push(rosterEntries.slice(i, i + PAGE_SIZE));

const PAGE_DUR = 4.0;
const ROSTER_DUR = pages.length * PAGE_DUR;

const chipMarkup = (e, id) => `        <div class="chip" id="${id}">
          <span class="cnum">${e.num ? '#' + e.num : '—'}</span>
          <span class="cbody"><span class="cname">${esc(e.name)}</span><span class="cschool">${esc(e.school || e.city || '')}</span></span>
        </div>`;

const rosterScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--ground); overflow: hidden; }
    #roster-head { position: absolute; left: 120px; width: 660px; top: 330px; font-family: Oswald, sans-serif; font-size: 46px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); }
    .page { position: absolute; left: 120px; width: 660px; top: 430px; }
    .chip { display: flex; align-items: center; gap: 22px; background: #15161c; border-left: 8px solid var(--accent); border-radius: 14px; padding: 14px 22px; margin-bottom: 14px; height: 72px; overflow: hidden; }
    .cnum { font-family: "Space Mono", monospace; font-size: 28px; color: var(--accent); min-width: 112px; }
    .cbody { display: flex; flex-direction: column; gap: 4px; overflow: hidden; min-width: 0; }
    .cname { font-family: Inter, sans-serif; font-weight: 800; font-size: 32px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cschool { font-family: Inter, sans-serif; font-weight: 500; font-size: 28px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  </style>
  <div id="root" data-composition-id="roster" data-width="${W}" data-height="${H}">
    <div id="roster-head" class="clip" data-start="0" data-duration="${ROSTER_DUR}" data-track-index="0">Кто играет</div>
${pages
  .map(
    (page, p) => `    <div class="page clip" id="roster-page-${p}" data-start="${(p * PAGE_DUR).toFixed(2)}" data-duration="${PAGE_DUR.toFixed(2)}" data-track-index="1">
${page.map((e, i) => chipMarkup(e, `chip-${p}-${i}`)).join('\n')}
    </div>`,
  )
  .join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${pages
  .map((page, p) => {
    const base = p * PAGE_DUR;
    const ins = page
      .map((_, i) => `    tl.fromTo("#chip-${p}-${i}", { opacity: 0, x: 90 }, { opacity: 1, x: 0, duration: 0.26, ease: "power3.out" }, ${(base + 0.02 + i * 0.3).toFixed(2)});`)
      .join('\n');
    const out = `    tl.to("#roster-page-${p}", { opacity: 0, duration: 0.25, ease: "power2.in" }, ${(base + PAGE_DUR - 0.22).toFixed(2)});`;
    const reset = `    tl.set("#roster-page-${p}", { opacity: 1 }, ${base.toFixed(2)});`;
    return [reset, ins, out].join('\n');
  })
  .join('\n')}
    window.__timelines["roster"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- сцена 4: форма

const FORM_TOP = withOpr.slice(0, 7);
const FORM_DUR = 7.2;
const maxOpr = Math.max(...FORM_TOP.map((t) => t.prior.opr), 1);

const formScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--ground); overflow: hidden; }
    #form-head { position: absolute; left: 120px; width: 660px; top: 330px; font-family: Oswald, sans-serif; font-size: 46px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); }
    #form-note { position: absolute; left: 120px; width: 660px; top: 404px; font-family: Inter, sans-serif; font-weight: 500; font-size: 28px; line-height: 1.3; color: var(--muted); }
    #form-list { position: absolute; left: 120px; width: 660px; top: 512px; }
    .frow { margin-bottom: 26px; }
    .fhead { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 10px; }
    .fname { font-family: Inter, sans-serif; font-weight: 800; font-size: 34px; color: var(--ink); }
    .fnum { font-family: "Space Mono", monospace; font-size: 28px; color: var(--muted); margin-left: 14px; }
    .fval { font-family: "Archivo Black", sans-serif; font-size: 38px; color: var(--accent); }
    .ftrack { height: 16px; border-radius: 8px; background: #1c1d24; overflow: hidden; }
    .fbar { height: 100%; border-radius: 8px; background: var(--accent); transform-origin: left center; }
  </style>
  <div id="root" data-composition-id="form" data-width="${W}" data-height="${H}">
    <div id="form-head" class="clip" data-start="0" data-duration="${FORM_DUR}" data-track-index="0">Форма команд</div>
    <div id="form-note" class="clip" data-start="0" data-duration="${FORM_DUR}" data-track-index="0">OPR с прошлого турнира сезона — турнир ещё не начался</div>
    <div id="form-list" class="clip" data-start="0.2" data-duration="${FORM_DUR - 0.2}" data-track-index="1">
${FORM_TOP.map(
  (t, i) => `      <div class="frow" id="form-row-${i}">
        <div class="fhead"><span><span class="fname">${esc(label(t))}</span><span class="fnum">#${t.number}</span></span><span class="fval" id="form-val-${i}">0</span></div>
        <div class="ftrack"><div class="fbar" id="form-bar-${i}" style="width: ${Math.max(6, Math.round((t.prior.opr / maxOpr) * 100))}%"></div></div>
      </div>`,
).join('\n')}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const count = (sel, to, at) => {
      const node = document.querySelector(sel);
      const box = { v: 0 };
      tl.fromTo(box, { v: 0 }, { v: to, duration: 0.5, ease: "power2.out", onUpdate: () => { node.textContent = box.v.toFixed(1); } }, at);
    };
${FORM_TOP.map((t, i) => {
  const at = (0.3 + i * 0.62).toFixed(2);
  return `    tl.fromTo("#form-row-${i}", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.28, ease: "power3.out" }, ${at});
    tl.fromTo("#form-bar-${i}", { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: "power3.out" }, ${at});
    count("#form-val-${i}", ${t.prior.opr}, ${at});`;
}).join('\n')}
    window.__timelines["form"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- сцена 5: за кем следить

const WATCH = withOpr.slice(0, 3);
const WATCH_DUR = 8.0;
const why = (t, i) => {
  const q = roster.teams.find((r) => r.number === t.number)?.qualified;
  if (q) return `уже с путёвкой на ${q}`;
  if (i === 0) return `лучший OPR состава: ${t.prior.opr}`;
  return `${t.prior.opr} OPR на ${t.prior.eventCode}`;
};

const watchScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--ground); overflow: hidden; }
    #watch-glow { position: absolute; left: -20%; bottom: -10%; width: 140%; height: 55%; background: radial-gradient(ellipse at center, rgba(255,107,26,0.3), transparent 65%); }
    #watch-head { position: absolute; left: 120px; width: 660px; top: 350px; font-family: "Archivo Black", sans-serif; font-size: 80px; line-height: 1.0; color: var(--ink); }
    #watch-list { position: absolute; left: 120px; width: 660px; top: 560px; }
    .wrow { background: #15161c; border-radius: 20px; padding: 26px 30px; margin-bottom: 22px; border-left: 10px solid var(--accent); }
    .wtop { display: flex; align-items: baseline; gap: 18px; }
    .wname { font-family: "Archivo Black", sans-serif; font-size: 48px; color: var(--ink); }
    .wnum { font-family: "Space Mono", monospace; font-size: 28px; color: var(--accent); }
    .wwhy { font-family: Inter, sans-serif; font-weight: 600; font-size: 29px; color: var(--muted); margin-top: 8px; }
    .wschool { font-family: Inter, sans-serif; font-weight: 500; font-size: 28px; color: #7c8089; margin-top: 6px; }
    #watch-foot { position: absolute; left: 120px; width: 660px; top: 1180px; font-family: Oswald, sans-serif; font-size: 38px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); }
  </style>
  <div id="root" data-composition-id="watch" data-width="${W}" data-height="${H}">
    <div id="watch-glow" class="clip" data-start="0" data-duration="${WATCH_DUR}" data-track-index="0"></div>
    <div id="watch-head" class="clip" data-start="0" data-duration="${WATCH_DUR}" data-track-index="1">За кем<br />следить</div>
    <div id="watch-list" class="clip" data-start="0.5" data-duration="${WATCH_DUR - 0.5}" data-track-index="1">
${WATCH.map(
  (t, i) => `      <div class="wrow" id="watch-row-${i}">
        <div class="wtop"><span class="wname">${esc(label(t))}</span><span class="wnum">#${t.number}</span></div>
        <div class="wwhy">${esc(why(t, i))}</div>
        <div class="wschool">${esc(school(t))} · ${esc(city(t))}</div>
      </div>`,
).join('\n')}
    </div>
    <div id="watch-foot" class="clip" data-start="5.6" data-duration="${WATCH_DUR - 5.6}" data-track-index="2">ftcanalytics.kz</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#watch-glow", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out" }, 0);
    tl.fromTo("#watch-head", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.1);
${WATCH.map((_, i) => `    tl.fromTo("#watch-row-${i}", { opacity: 0, x: 70 }, { opacity: 1, x: 0, duration: 0.38, ease: "power3.out" }, ${(0.7 + i * 0.5).toFixed(2)});`).join('\n')}
    tl.fromTo("#watch-foot", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power2.out" }, 5.6);
    window.__timelines["watch"] = tl;
    tl.seek(0);
  </script>
</template>
`;


// ---------------------------------------------------------------- звук
//
// Эффекты найдены через `media-use resolve --type sfx` (Openverse/бандл), ничего
// не синтезировано. Пик каждого файла измерен `hyperframes audio`, поэтому клип
// ставится так, чтобы удар пришёлся на кадр после картинки, а не до неё.
const SFX = {
  hit: { file: 'assets/sfx/sfx_001.mp3', peak: 0.0, vol: 1.6, len: 0.10 },
  tick: { file: 'assets/sfx/sfx_002.mp3', peak: 0.0, vol: 2.2, len: 0.23 },
  whoosh: { file: 'assets/sfx/sfx_003.mp3', peak: 0.517, vol: 0.9, len: 1.21 },
  bass: { file: 'assets/sfx/sfx_005.mp3', peak: 0.101, vol: 0.5, len: 1.6 },
  swipe: { file: 'assets/sfx/sfx_007.mp3', peak: 0.162, vol: 0.8, len: 0.45 },
};

const FRAME = 1 / FPS;
const cues = [];
/** `at` -- момент на картинке; клип сдвигается так, чтобы пик попал на кадр после него. */
function cue(kind, at, lane = 1) {
  const s = SFX[kind];
  const start = Math.max(0, at + FRAME - s.peak);
  cues.push({ kind, start, lane, file: s.file, vol: s.vol, len: s.len });
}

// ---------------------------------------------------------------- корень

const scenes = [
  { id: 'title', dur: TITLE_DUR },
  { id: 'scale', dur: SCALE_DUR },
  { id: 'roster', dur: ROSTER_DUR },
  { id: 'form', dur: FORM_DUR },
  { id: 'watch', dur: WATCH_DUR },
];
let at = 0;
const hosts = scenes.map((s) => {
  const start = at;
  at += s.dur;
  return `      <div
        id="${s.id}"
        data-composition-id="${s.id}"
        data-composition-src="compositions/${s.id}.html"
        data-start="${start.toFixed(2)}"
        data-duration="${s.dur.toFixed(2)}"
        data-track-index="0"
        data-track-kind="graphics"
        data-width="${W}"
        data-height="${H}"
      ></div>`;
});
const TOTAL = at;
const sceneAt = Object.fromEntries(scenes.map((sc) => [sc.id, 0]));
{
  let acc = 0;
  for (const sc of scenes) { sceneAt[sc.id] = acc; acc += sc.dur; }
}

// Буквы: удар в тот кадр, когда буква садится на строку.
[...line1].forEach((_, i) => cue('hit', sceneAt.title + 0.15 + i * 0.13 + 0.44));
[...line2].forEach((_, i) => cue('hit', sceneAt.title + 1.25 + i * 0.12 + 0.44));
// Басовый удар -- под чертой, которая выезжает после последней буквы.
cue('bass', sceneAt.title + 2.6, 3);

// Склейки сцен.
for (const id of ['scale', 'roster', 'form', 'watch']) cue('whoosh', sceneAt[id], 2);

// Счётчики масштаба.
scaleRows.forEach((_, i) => cue('tick', sceneAt.scale + 0.1 + i * 0.75));

// Каждая карточка команды -- свой щелчок.
pages.forEach((page, p) => {
  page.forEach((_, i) => cue('tick', sceneAt.roster + p * PAGE_DUR + 0.02 + i * 0.3));
});

// Полосы формы.
FORM_TOP.forEach((_, i) => cue('tick', sceneAt.form + 0.3 + i * 0.62));

// Финал: три карточки и подпись.
WATCH.forEach((_, i) => cue('swipe', sceneAt.watch + 0.7 + i * 0.5, 4));
cue('bass', sceneAt.watch + 0.1, 3);
cue('tick', sceneAt.watch + 5.6);

/**
 * Подложка -- два трека из каталога HeyGen, а не один зациклённый.
 *
 * В каталоге треки по 30-35 с, а ролик идёт 50: петля дала бы слышный стык на
 * ровном месте. Вместо неё музыка меняется ровно там, где меняется и сам ролик
 * -- на переходе от «кто играет» к «кто в форме». Стык прикрыт вушем склейки.
 */
const MUSIC_SWITCH = sceneAt.form;
const music = [
  { file: 'assets/music/bgm_003.wav', start: 0, dur: MUSIC_SWITCH, vol: 0.45, fadeIn: 0.6, fadeOut: 0.6 },
  { file: 'assets/music/bgm_001.wav', start: MUSIC_SWITCH, dur: TOTAL - MUSIC_SWITCH, vol: 0.4, fadeIn: 0.3, fadeOut: 1.5 },
];
const musicTags = music
  .map(
    (m, i) => `      <audio
        id="music-${i + 1}"
        src="${m.file}"
        class="clip"
        data-start="${m.start.toFixed(2)}"
        data-duration="${m.dur.toFixed(2)}"
        data-volume="${m.vol}"
        data-fade-in="${m.fadeIn}"
        data-fade-out="${m.fadeOut}"
        data-track-index="5"
      ></audio>`,
  )
  .join(String.fromCharCode(10));

cues.sort((a, b) => a.start - b.start);
const audioTags = cues
  .map(
    (c, i) => `      <audio
        id="sfx-${String(i + 1).padStart(3, '0')}-${c.kind}"
        src="${c.file}"
        class="clip"
        data-start="${c.start.toFixed(3)}"
        data-duration="${c.len.toFixed(2)}"
        data-volume="${c.vol}"
        data-fade-out="0.05"
        data-track-index="${c.lane}"
      ></audio>`,
  )
  .join(String.fromCharCode(10));

const index = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {
        --ground: #0b0c10;
        --ink: #f3f4f6;
        --muted: #9fa3ac;
        --accent: #ff6b1a;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--ground); }
      #root { width: 100%; height: 100%; background: var(--ground); }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${TOTAL.toFixed(2)}"
      data-width="${W}"
      data-height="${H}"
    >
${hosts.join('\n')}
${audioTags}
${musicTags}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;

fs.mkdirSync(path.join(projectDir, 'compositions'), { recursive: true });
const write = (p, s) => fs.writeFileSync(path.join(projectDir, p), s);
write('index.html', index);
write('compositions/title.html', titleScene);
write('compositions/scale.html', scaleScene);
write('compositions/roster.html', rosterScene);
write('compositions/form.html', formScene);
write('compositions/watch.html', watchScene);

console.log(`${projectDir}: ${TOTAL.toFixed(1)} с, ${FPS} fps, ${W}x${H}`);
for (const s of scenes) console.log(`  ${s.id.padEnd(7)} ${s.dur.toFixed(1)} с`);
console.log(`состав: ${total} команд (${teams.length} с карточкой в FTC Events), ${pages.length} страниц по ${PAGE_SIZE}`);
console.log(`форма: ${FORM_TOP.length} строк, максимум OPR ${maxOpr}`);
console.log(`музыка: ${music.length} трека, смена на ${MUSIC_SWITCH.toFixed(1)} с`);
console.log(`звук: ${cues.length} эффектов (${[...new Set(cues.map((c) => c.kind))].join(', ')})`);
