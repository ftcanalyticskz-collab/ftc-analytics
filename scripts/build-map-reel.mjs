#!/usr/bin/env node
/**
 * «ALL ROADS TO ALMATY» -- ролик про то, как команды съезжаются на турнир.
 * `node scripts/build-map-reel.mjs press/posts/video/event-data.json press/video/kzalq2-reel`
 *
 * Один кадр без склеек: камера едет по карте Казахстана от дальнего города к
 * Алматы, и по дороге поднимаются команды. Поэтому вся сцена -- одна SVG, а
 * движение -- трансформ группы, а не монтаж: склейка здесь убила бы приём.
 *
 * Карта -- сцена, а не справка. Город, из которого никто не едет, на ней не
 * нужен, и ни одного такого на карте нет: каждая точка -- это команды.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const dataPath = process.argv[2] ?? 'press/posts/video/event-data.json';
const projectDir = process.argv[3] ?? 'press/video/kzalq2-reel';
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const SEASON = data.season ?? 2026;
const world = JSON.parse(fs.readFileSync('src/lib/worldOutline.json', 'utf8'));

const W = 1080;
const H = 1920;
const FPS = 30;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------------------------------------------------------------- города

/**
 * Координаты городов состава. Таблица руками: в FTC Events у команды есть
 * только название города строкой, а тринадцать строк дешевле геокодера.
 */
const CITIES = {
  almaty: { label: 'ALMATY', lat: 43.238, lon: 76.889 },
  astana: { label: 'ASTANA', lat: 51.169, lon: 71.449 },
  shymkent: { label: 'SHYMKENT', lat: 42.317, lon: 69.59 },
  aktobe: { label: 'AKTOBE', lat: 50.284, lon: 57.167 },
  karaganda: { label: 'KARAGANDA', lat: 49.806, lon: 73.085 },
  taraz: { label: 'TARAZ', lat: 42.9, lon: 71.367 },
  semey: { label: 'SEMEY', lat: 50.411, lon: 80.227 },
  taldykorgan: { label: 'TALDYKORGAN', lat: 45.017, lon: 78.374 },
  kentau: { label: 'KENTAU', lat: 43.517, lon: 68.5 },
  saryagash: { label: 'SARYAGASH', lat: 41.46, lon: 69.167 },
  kaskelen: { label: 'KASKELEN', lat: 43.2, lon: 76.62 },
  esik: { label: 'ESIK', lat: 43.355, lon: 77.452 },
  arys: { label: 'ARYS', lat: 42.431, lon: 68.8 },
};

/** Один город пишут по-разному в разных заявках. */
function cityKey(raw) {
  const s = (raw ?? '').trim().toLowerCase().replace(/,.*$/, '');
  if (s === 'алматы' || s === 'almaty') return 'almaty';
  if (s === 'aqtobe' || s === 'aktobe') return 'aktobe';
  return s;
}

const HOME = 'almaty';

/** Расстояние по большому кругу, км -- цифра на экране, поэтому считается, а не берётся на глаз. */
function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

const byCity = new Map();
for (const team of data.teams) {
  const key = cityKey(team.city);
  if (!CITIES[key]) throw new Error(`нет координат для города "${team.city}" (команда ${team.number})`);
  if (!byCity.has(key)) byCity.set(key, []);
  byCity.get(key).push(team);
}

const home = CITIES[HOME];
/** Приезжие -- по убыванию расстояния: фильм едет издалека к Алматы. */
const travellers = [...byCity.entries()]
  .filter(([key]) => key !== HOME)
  .map(([key, teams]) => ({ key, ...CITIES[key], teams: teams.length, km: distanceKm(CITIES[key], home) }))
  .sort((a, b) => b.km - a.km);

const homeTeams = byCity.get(HOME).length;
const unlisted = (data.unlisted ?? []).length;
const totalTeams = data.teams.length + unlisted;
const cityCount = byCity.size;

// ---------------------------------------------------------------- проекция

/** Кольцо Казахстана из мирового контура: единственное, что целиком внутри его рамки. */
const kzRing = world.rings.find((ring) => {
  if (ring.length < 60) return false;
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return Math.min(...lons) > 44 && Math.max(...lons) < 90 && Math.min(...lats) > 38 && Math.max(...lats) < 58;
});
if (!kzRing) throw new Error('не нашёл контур Казахстана в worldOutline.json');

/**
 * Равнопромежуточная с параллелью 48° с. ш.: без поправки на косинус страна
 * растягивается вдвое и перестаёт быть похожей на себя.
 */
const LAT0 = 48;
const KX = Math.cos((LAT0 * Math.PI) / 180);
const px = (lon) => lon * KX;
const py = (lat) => -lat;

const bounds = kzRing.reduce(
  (b, [lon, lat]) => ({
    x0: Math.min(b.x0, px(lon)),
    x1: Math.max(b.x1, px(lon)),
    y0: Math.min(b.y0, py(lat)),
    y1: Math.max(b.y1, py(lat)),
  }),
  { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity },
);

/** Страна в край кадра: в вертикальном кадре поля по бокам -- это просто чернота. */
const MAP_W = 1240; // с лёгким уходом за края: карта должна весить, а не лежать маркой
const SCALE = MAP_W / (bounds.x1 - bounds.x0);
const MAP_H = (bounds.y1 - bounds.y0) * SCALE;
const OX = (W - MAP_W) / 2;
/** Карта сидит в нижней половине: верхняя отдана подписям. */
const OY = 1250 - MAP_H / 2;

const sx = (lon) => OX + (px(lon) - bounds.x0) * SCALE;
const sy = (lat) => OY + (py(lat) - bounds.y0) * SCALE;

const outlinePath =
  kzRing.map(([lon, lat], i) => `${i === 0 ? 'M' : 'L'}${sx(lon).toFixed(1)},${sy(lat).toFixed(1)}`).join('') + 'Z';

const HX = sx(home.lon);
const HY = sy(home.lat);

/** Дуга от города к Алматы: прямая линия на карте читается как линейка, дуга -- как путь. */
function arc(city) {
  const x = sx(city.lon);
  const y = sy(city.lat);
  const mx = (x + HX) / 2;
  const my = (y + HY) / 2;
  const dx = HX - x;
  const dy = HY - y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(len * 0.22, 90);
  return `M${x.toFixed(1)},${y.toFixed(1)} Q${(mx - (dy / len) * bend).toFixed(1)},${(my + (dx / len) * bend).toFixed(1)} ${HX.toFixed(1)},${HY.toFixed(1)}`;
}

// ---------------------------------------------------------------- тайминг

const T = {
  firstCity: 0, // самый далёкий город стоит в кадре с первого кадра: это и есть зацепка
  pullStart: 2.6, // камера пошла назад
  perCity: 1.2, // шаг между городами: короткой строке нужно ~1,1 с на прочтение
};
const CONVERGE = travellers.length * T.perCity;
const cityAt = (i) => T.firstCity + i * T.perCity;
const T_HOME = cityAt(travellers.length - 1) + 1.3; // наезд на Алматы
const T_COUNT = T_HOME + 2.2; // счёт до 53
const T_WATCH = T_COUNT + 2.8; // три команды, за которыми следить
const CARD_DUR = 3.4; // карточке нужно время: на ней пять цифр и две строки текста
const T_END = T_WATCH + 3 * CARD_DUR; // дата и адрес
const TOTAL = T_END + 4.2;

/** Камера: сдвиг и масштаб группы карты. Кадр ни разу не режется. */
function camera(lon, lat, scale, cx = W / 2, cy = H / 2) {
  const x = sx(lon);
  const y = sy(lat);
  return { x: cx - x * scale, y: cy - y * scale, scale };
}
// Открываемся на самом далёком городе: его расстояние -- и есть первая цифра фильма.
const camFirst = camera(travellers[0].lon, travellers[0].lat, 2.3, W / 2, 1150);
const camWide = camera((bounds.x0 + bounds.x1) / 2 / KX, -(bounds.y0 + bounds.y1) / 2, 1);
const camHome = camera(home.lon, home.lat, 2.4, W / 2, 1050);

/**
 * Тройка, за которой следить: по OPR с прошлого турнира этого сезона.
 * Это не результат Паланытра -- он ещё не сыгран, -- поэтому на карточке
 * всегда стоит, откуда цифра и на скольких матчах.
 */
const watch = data.teams
  .filter((t) => t.prior && t.prior.opr != null)
  .sort((a, b) => b.prior.opr - a.prior.opr)
  .slice(0, 3);
const measured = data.teams.filter((t) => t.prior && t.prior.opr != null).length;

/** Логотип команды -- из той же папки, что и на сайте. Нет файла -- плитка с номером. */
const logoDir = 'public/team-logos';
const LOGO_EXT = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
function logoFor(number) {
  for (const ext of LOGO_EXT) {
    const src = `${logoDir}/${number}.${ext}`;
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.join(projectDir, 'assets/logos'), { recursive: true });
      fs.copyFileSync(src, path.join(projectDir, `assets/logos/${number}.${ext}`));
      return `assets/logos/${number}.${ext}`;
    }
  }
  return null;
}

// ---------------------------------------------------------------- сцена

const cityDots = travellers
  .map(
    (c) => `      <g id="city-${c.key}" class="city">
        <path id="arc-${c.key}" class="arc" d="${arc(c)}" />
        <circle id="dot-${c.key}" class="dot" cx="${sx(c.lon).toFixed(1)}" cy="${sy(c.lat).toFixed(1)}" r="9" />
      </g>`,
  )
  .join(String.fromCharCode(10));

const mapScene = `<template>
  <style>
    #root { position: absolute; inset: 0; background: var(--bg); overflow: hidden; }
    #map-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    #outline { fill: var(--panel2); stroke: var(--hairline); stroke-width: 2.5; }
    .arc { fill: none; stroke: var(--accent); stroke-width: 3; opacity: 0.85; }
    .dot { fill: var(--accent); }
    #home-dot { fill: var(--ink); }
    #home-ring { fill: none; stroke: var(--accent); stroke-width: 3; }
    .city { opacity: 0; }
  </style>
  <div id="root" data-composition-id="map" data-width="${W}" data-height="${H}" data-layout-allow-overflow data-layout-allow-overlap>
    <svg id="map-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <g id="cam">
        <path id="outline" d="${outlinePath}" />
${cityDots}
        <g id="home">
          <circle id="home-ring" cx="${HX.toFixed(1)}" cy="${HY.toFixed(1)}" r="18" />
          <circle id="home-dot" cx="${HX.toFixed(1)}" cy="${HY.toFixed(1)}" r="9" />
          </g>
      </g>
    </svg>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const cam = document.querySelector("#cam");

    /** Камера -- один непрерывный проезд: три положения, между ними только тянется. */
    gsap.set(cam, { x: ${camFirst.x.toFixed(1)}, y: ${camFirst.y.toFixed(1)}, scale: ${camFirst.scale}, svgOrigin: "0 0" });
    tl.to(cam, { x: ${camWide.x.toFixed(1)}, y: ${camWide.y.toFixed(1)}, scale: ${camWide.scale}, duration: ${(CONVERGE * 0.75).toFixed(2)}, ease: "power1.inOut" }, ${T.pullStart});
    tl.to(cam, { x: ${camHome.x.toFixed(1)}, y: ${camHome.y.toFixed(1)}, scale: ${camHome.scale}, duration: 2.0, ease: "power2.inOut" }, ${T_HOME.toFixed(2)});

    gsap.set("#outline", { opacity: 0.35 });
    tl.to("#outline", { opacity: 1, duration: 1.2, ease: "power2.out" }, 0);

    /** Город поднимается, его дуга прочерчивается до Алматы. */
    const raise = (key, at, instant) => {
      tl.set("#city-" + key, { opacity: 1 }, at);
      if (!instant) tl.fromTo("#dot-" + key, { scale: 0, transformOrigin: "center" }, { scale: 1, duration: 0.3, ease: "back.out(3)" }, at);
      const arcEl = document.querySelector("#arc-" + key);
      const len = arcEl.getTotalLength();
      gsap.set(arcEl, { strokeDasharray: len, strokeDashoffset: len });
      tl.to(arcEl, { strokeDashoffset: 0, duration: 0.75, ease: "power2.inOut" }, at + 0.18);
    };
${travellers.map((c, i) => `    raise("${c.key}", ${cityAt(i).toFixed(2)}${i === 0 ? ', true' : ''});`).join('\n')}

    gsap.set("#home", { opacity: 0 });
    tl.fromTo("#home", { opacity: 0 }, { opacity: 1, duration: 0.4 }, ${(T.pullStart + 0.4).toFixed(2)});
    // Кольцо вокруг Алматы растёт с каждой пришедшей дугой.
    tl.fromTo("#home-ring", { attr: { r: 18 } }, { attr: { r: 40 }, duration: ${CONVERGE.toFixed(2)}, ease: "none" }, ${T.pullStart.toFixed(2)});

    // Под карточками карта остаётся фоном, а не спорит с цифрами.
    tl.to("#cam", { opacity: 0.16, duration: 0.6, ease: "power2.inOut" }, ${(T_WATCH - 0.3).toFixed(2)});

    window.__timelines["map"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- надписи поверх карты

const cityBlocks = travellers
  .map(
    (c, i) => `    <div class="cityblk">
      <div id="cb-name-${c.key}" class="cb-name clip" data-start="${cityAt(i).toFixed(2)}" data-duration="${T.perCity.toFixed(2)}" data-track-index="0">${esc(c.label)}</div>
      <div id="cb-km-${c.key}" class="cb-km clip" data-start="${cityAt(i).toFixed(2)}" data-duration="${T.perCity.toFixed(2)}" data-track-index="1">${c.km} KM</div>
      <div id="cb-teams-${c.key}" class="cb-teams clip" data-start="${cityAt(i).toFixed(2)}" data-duration="${T.perCity.toFixed(2)}" data-track-index="2">${c.teams} ${c.teams === 1 ? 'team' : 'teams'}</div>
    </div>`,
  )
  .join(String.fromCharCode(10));

const cityTweens = travellers
  .map(
    (c, i) =>
      i === 0
        ? `    tl.set("#cb-name-${c.key}, #cb-km-${c.key}, #cb-teams-${c.key}", { opacity: 1 }, 0);`
        : `    tl.fromTo("#cb-name-${c.key}", { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.26, ease: "power3.out" }, ${cityAt(i).toFixed(2)});
    tl.fromTo("#cb-km-${c.key}", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.26, ease: "power3.out" }, ${(cityAt(i) + 0.07).toFixed(2)});
    tl.fromTo("#cb-teams-${c.key}", { opacity: 0 }, { opacity: 1, duration: 0.22 }, ${(cityAt(i) + 0.14).toFixed(2)});`,
  )
  .join(String.fromCharCode(10));

/**
 * Подписи живут здесь, а не на карте: на карте они едут вместе с камерой,
 * мельчают на отъезде и вылезают за безопасную зону соцсетей.
 */
const overlay = `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; }
    .blk { position: absolute; left: 120px; width: 660px; }
    #ov-kicker { top: 300px; font-family: "JetBrains Mono", monospace; font-weight: 500; font-size: 28px; letter-spacing: 0.18em; color: var(--accent-text); text-transform: uppercase; }
    .cityblk { position: absolute; left: 136px; width: 644px; top: 400px; height: 240px; }
    .cb-name { position: absolute; top: 0; left: 0; width: 644px; font-family: Inter, sans-serif; font-weight: 800; font-size: 66px; line-height: 1; letter-spacing: -0.02em; color: var(--ink); }
    .cb-km { position: absolute; top: 88px; left: 0; width: 644px; font-family: "JetBrains Mono", monospace; font-weight: 800; font-size: 92px; line-height: 1; color: var(--accent); }
    .cb-teams { position: absolute; top: 206px; left: 0; width: 644px; font-family: Inter, sans-serif; font-weight: 600; font-size: 30px; color: var(--dim); }
    #ov-dest { top: 680px; font-family: Inter, sans-serif; font-weight: 600; font-size: 32px; letter-spacing: 0.14em; color: var(--dim); text-transform: uppercase; }
    #ov-count { top: 380px; font-family: "JetBrains Mono", monospace; font-weight: 800; font-size: 170px; line-height: 0.9; color: var(--ink); }
    #ov-count-lab { top: 580px; font-family: Inter, sans-serif; font-weight: 700; font-size: 34px; color: var(--dim); }
    #ov-date { top: 360px; font-family: Inter, sans-serif; font-weight: 900; font-size: 104px; line-height: 0.95; letter-spacing: -0.03em; color: var(--ink); }
    #ov-name { top: 620px; font-family: Inter, sans-serif; font-weight: 700; font-size: 34px; letter-spacing: 0.1em; color: var(--accent-text); text-transform: uppercase; }
    #ov-site { top: 1140px; font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 34px; letter-spacing: 0.08em; color: var(--ink); text-transform: uppercase; }
  </style>
  <div id="root" data-composition-id="overlay" data-width="${W}" data-height="${H}" data-layout-allow-overlap>
    <div id="ov-kicker" class="blk clip" data-start="0" data-duration="${T_HOME.toFixed(2)}" data-track-index="3">Almaty Palantyr · Nov 28</div>
${cityBlocks}
    <div id="ov-dest" class="blk clip" data-start="${T.firstCity.toFixed(2)}" data-duration="${(T_HOME - T.firstCity).toFixed(2)}" data-track-index="9">All roads to Almaty</div>
    <div id="ov-count" class="blk clip" data-start="${T_COUNT.toFixed(2)}" data-duration="${(T_WATCH - T_COUNT - 0.1).toFixed(2)}" data-track-index="4">0</div>
    <div id="ov-count-lab" class="blk clip" data-start="${(T_COUNT + 0.5).toFixed(2)}" data-duration="${(T_WATCH - T_COUNT - 0.6).toFixed(2)}" data-track-index="5">teams from ${cityCount} cities</div>
    <div id="ov-date" class="blk clip" data-start="${T_END.toFixed(2)}" data-duration="${(TOTAL - T_END).toFixed(2)}" data-track-index="6">NOVEMBER<br />28</div>
    <div id="ov-name" class="blk clip" data-start="${(T_END + 0.4).toFixed(2)}" data-duration="${(TOTAL - T_END - 0.4).toFixed(2)}" data-track-index="7">Almaty Palantyr FIRST Regional</div>
    <div id="ov-site" class="blk clip" data-start="${(T_END + 1.2).toFixed(2)}" data-duration="${(TOTAL - T_END - 1.2).toFixed(2)}" data-track-index="8">ftcanalytics.kz</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#ov-kicker", { opacity: 1 }, { opacity: 1, duration: 0.6, ease: "power2.out" }, 0);
    tl.to("#ov-kicker", { opacity: 0, duration: 0.4 }, ${(T_HOME - 0.5).toFixed(2)});

${cityTweens}

    tl.set("#ov-dest", { opacity: 1 }, 0);
    tl.to("#ov-dest", { opacity: 0, duration: 0.4 }, ${(T_HOME - 0.5).toFixed(2)});

    const node = document.querySelector("#ov-count");
    const box = { v: 0 };
    tl.fromTo("#ov-count", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, ${T_COUNT.toFixed(2)});
    tl.fromTo(box, { v: 0 }, { v: ${totalTeams}, duration: 1.1, ease: "power2.out", onUpdate: () => { node.textContent = Math.round(box.v); } }, ${T_COUNT.toFixed(2)});
    tl.fromTo("#ov-count-lab", { opacity: 0 }, { opacity: 1, duration: 0.3 }, ${(T_COUNT + 0.5).toFixed(2)});
    tl.to("#ov-count, #ov-count-lab", { opacity: 0, duration: 0.3 }, ${(T_WATCH - 0.5).toFixed(2)});

    tl.fromTo("#ov-date", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, ${T_END.toFixed(2)});
    tl.fromTo("#ov-name", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, ${(T_END + 0.4).toFixed(2)});
    tl.fromTo("#ov-site", { opacity: 0 }, { opacity: 1, duration: 0.4 }, ${(T_END + 1.2).toFixed(2)});
    window.__timelines["overlay"] = tl;
    tl.seek(0);
  </script>
</template>
`;


// ------------------------------------------------- за кем следить

const watchCards = watch
  .map((t, i) => {
    const at = T_WATCH + i * CARD_DUR;
    const logo = logoFor(t.number);
    const badge = t.qualified
      ? `QUALIFIED · ${esc(t.qualified)}`
      : t.rookieYear === SEASON
        ? 'ROOKIE SEASON'
        : null;
    return `    <div class="card clip" id="card-${i}" data-start="${at.toFixed(2)}" data-duration="${CARD_DUR.toFixed(2)}" data-track-index="${i}">
      <div class="c-rank">${i + 1}</div>
      <div class="c-head">
        <div class="c-logo">${logo ? `<img src="${logo}" alt="" />` : `<span>${t.number}</span>`}</div>
        <div class="c-id">
          <div class="c-num">#${t.number}</div>
          <div class="c-name">${esc(t.name)}</div>
        </div>
      </div>
      <div class="c-school">${esc((t.school || t.city || '').slice(0, 34))}</div>
      ${badge ? `<div class="c-badge">${badge}</div>` : ''}
      <div class="c-opr">
        <div class="c-opr-lab">OPR</div>
        <div class="c-opr-val" id="opr-${i}">0.0</div>
      </div>
      <div class="c-split">
        <div class="c-cell"><span>AUTO</span><b>${t.prior.auto != null ? t.prior.auto.toFixed(1) : '—'}</b></div>
        <div class="c-cell"><span>TELEOP</span><b>${t.prior.tele != null ? t.prior.tele.toFixed(1) : '—'}</b></div>
      </div>
      <div class="c-src">from ${esc(t.prior.eventCode || t.prior.event || '')} · ${t.prior.matches} matches</div>
    </div>`;
  })
  .join(String.fromCharCode(10));

const watchTweens = watch
  .map((t, i) => {
    const at = T_WATCH + i * CARD_DUR;
    const hasBadge = Boolean(t.qualified) || t.rookieYear === SEASON;
    return `    tl.fromTo("#card-${i} .c-rank", { opacity: 0, scale: 1.4, transformOrigin: "left top" }, { opacity: 1, scale: 1, duration: 0.3, ease: "power3.out" }, ${at.toFixed(2)});
    tl.fromTo("#card-${i} .c-head", { opacity: 0, x: -28 }, { opacity: 1, x: 0, duration: 0.3, ease: "power3.out" }, ${(at + 0.1).toFixed(2)});
    tl.fromTo("#card-${i} .c-school", { opacity: 0 }, { opacity: 1, duration: 0.25 }, ${(at + 0.22).toFixed(2)});
${hasBadge ? `    tl.fromTo("#card-${i} .c-badge", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25 }, ${(at + 0.3).toFixed(2)});` : ''}
    tl.fromTo("#card-${i} .c-opr", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, ${(at + 0.38).toFixed(2)});
    const n${i} = document.querySelector("#opr-${i}");
    const b${i} = { v: 0 };
    tl.fromTo(b${i}, { v: 0 }, { v: ${t.prior.opr.toFixed(1)}, duration: 0.8, ease: "power2.out", onUpdate: () => { n${i}.textContent = b${i}.v.toFixed(1); } }, ${(at + 0.38).toFixed(2)});
    tl.fromTo("#card-${i} .c-cell:nth-child(1)", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.24 }, ${(at + 0.72).toFixed(2)});
    tl.fromTo("#card-${i} .c-cell:nth-child(2)", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.24 }, ${(at + 0.86).toFixed(2)});
    tl.fromTo("#card-${i} .c-src", { opacity: 0 }, { opacity: 1, duration: 0.3 }, ${(at + 1.0).toFixed(2)});`;
  })
  .join(String.fromCharCode(10));

/** Карточки живут отдельной подсценой: в надписях их тридцать элементов сделали бы кашу. */
const watchScene = `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; }
    #w-kicker { position: absolute; left: 120px; top: 300px; width: 660px; font-family: "JetBrains Mono", monospace; font-weight: 500; font-size: 28px; letter-spacing: 0.06em; color: var(--accent-text); text-transform: uppercase; }
    .card { position: absolute; left: 120px; top: 390px; width: 660px; }
    .c-rank { font-family: "JetBrains Mono", monospace; font-weight: 800; font-size: 44px; line-height: 1; color: var(--accent); }
    .c-head { display: flex; align-items: center; gap: 22px; margin-top: 20px; }
    .c-logo { width: 104px; height: 104px; flex: none; border-radius: 16px; background: var(--panel2); border: 2px solid var(--hairline); display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .c-logo img { width: 100%; height: 100%; object-fit: cover; }
    .c-logo span { font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 29px; color: var(--dim); }
    .c-num { font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 30px; color: var(--accent-text); }
    .c-name { font-family: Inter, sans-serif; font-weight: 800; font-size: 56px; line-height: 1.04; letter-spacing: -0.02em; color: var(--ink); }
    .c-school { margin-top: 16px; font-family: Inter, sans-serif; font-weight: 600; font-size: 29px; color: var(--dim); }
    .c-badge { margin-top: 16px; display: inline-block; padding: 9px 18px; border: 2px solid var(--gold); border-radius: 10px; font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 28px; letter-spacing: 0.03em; color: var(--gold); }
    .c-opr { margin-top: 30px; }
    .c-opr-lab { font-family: "JetBrains Mono", monospace; font-weight: 700; font-size: 28px; letter-spacing: 0.2em; color: var(--dim); }
    .c-opr-val { font-family: "JetBrains Mono", monospace; font-weight: 800; font-size: 140px; line-height: 1; color: var(--accent); }
    .c-split { display: flex; gap: 20px; margin-top: 20px; }
    .c-cell { flex: 1; padding: 16px 22px; background: var(--panel); border: 2px solid var(--hairline); border-radius: 14px; }
    .c-cell span { display: block; font-family: "JetBrains Mono", monospace; font-weight: 500; font-size: 28px; letter-spacing: 0.08em; color: var(--dim); }
    .c-cell b { display: block; margin-top: 4px; font-family: "JetBrains Mono", monospace; font-weight: 800; font-size: 52px; color: var(--ink); }
    .c-src { margin-top: 18px; font-family: Inter, sans-serif; font-weight: 500; font-size: 28px; color: var(--dim); }
  </style>
  <div id="root" data-composition-id="watch" data-width="${W}" data-height="${H}">
    <div id="w-kicker" class="clip" data-start="${(T_WATCH - 0.5).toFixed(2)}" data-duration="${(T_END - T_WATCH + 0.5).toFixed(2)}" data-track-index="9">Who to watch · ${measured} of ${data.teams.length} have played</div>
${watchCards}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#w-kicker", { opacity: 0 }, { opacity: 1, duration: 0.4 }, ${(T_WATCH - 0.5).toFixed(2)});
    tl.to("#w-kicker", { opacity: 0, duration: 0.3 }, ${(T_END - 0.3).toFixed(2)});
${watchTweens}
    window.__timelines["watch"] = tl;
    tl.seek(0);
  </script>
</template>
`;

// ---------------------------------------------------------------- звук

const SFX = {
  tick: { file: 'assets/sfx/sfx_002.mp3', peak: 0, vol: 2.0, len: 0.23 },
  hit: { file: 'assets/sfx/sfx_001.mp3', peak: 0, vol: 1.6, len: 0.1 },
  bass: { file: 'assets/sfx/sfx_005.mp3', peak: 0.101, vol: 0.45, len: 1.6 },
  swipe: { file: 'assets/sfx/sfx_007.mp3', peak: 0.162, vol: 0.7, len: 0.45 },
};
const FRAME = 1 / FPS;
const cues = [];
const cue = (kind, at, lane = 1) => {
  const s = SFX[kind];
  cues.push({ kind, start: Math.max(0, at + FRAME - s.peak), lane, ...s });
};

travellers.forEach((c, i) => {
  const at = cityAt(i);
  cue('hit', at); // город поднялся
  cue('swipe', at + 0.18, 2); // дуга пошла
});
cue('bass', T_HOME, 3);
cue('tick', T_COUNT);
for (let i = 0; i < watch.length; i += 1) {
  const at = T_WATCH + i * CARD_DUR;
  cue('bass', at, 3); // карточка встала
  cue('tick', at + 0.38); // побежала цифра OPR
  cue('swipe', at + 0.72, 2); // выщелкнулись AUTO и TELEOP
}
cue('bass', T_END, 3);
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

const musicTags = `      <audio
        id="music-1"
        src="assets/music/bgm_003.wav"
        class="clip"
        data-start="0"
        data-duration="${Math.min(TOTAL, 35).toFixed(2)}"
        data-volume="1.0"
        data-fade-in="1.2"
        data-fade-out="${TOTAL > 35 ? '0.5' : '1.6'}"
        data-track-index="5"
      ></audio>${
        TOTAL > 35
          ? `
      <audio
        id="music-2"
        src="assets/music/bgm_001.wav"
        class="clip"
        data-start="35"
        data-duration="${(TOTAL - 35).toFixed(2)}"
        data-volume="0.72"
        data-fade-in="0.3"
        data-fade-out="1.6"
        data-track-index="5"
      ></audio>`
          : ''
      }`;

// ---------------------------------------------------------------- корень

const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap"
      rel="stylesheet"
    />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      /* Токены сняты со src/app/globals.css, а не подобраны: ролик должен быть того же сайта. */
      :root {
        --bg: #0d0e11;
        --panel: #16171b;
        --panel2: #202227;
        --hairline: #3e4048;
        --ink: #f3f4f6;
        --muted: #c6c8cd;
        --dim: #a1a4ac;
        --accent: #d61f2c;      /* заливки и крупные цифры */
        --accent-text: #f05a62; /* мелкий текст: #d61f2c на панели даёт 3,6:1 */
        --gold: #e0b84a;        /* только награды и путёвки */
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--bg); }
      #root { width: 100%; height: 100%; background: var(--bg); }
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
      <div
        id="map"
        data-composition-id="map"
        data-composition-src="compositions/map.html"
        data-start="0"
        data-duration="${TOTAL.toFixed(2)}"
        data-track-index="0"
        data-track-kind="graphics"
        data-width="${W}"
        data-height="${H}"
      ></div>
      <div
        id="overlay"
        data-composition-id="overlay"
        data-composition-src="compositions/overlay.html"
        data-start="0"
        data-duration="${TOTAL.toFixed(2)}"
        data-track-index="1"
        data-track-kind="graphics"
        data-width="${W}"
        data-height="${H}"
      ></div>
      <div
        id="watch"
        data-composition-id="watch"
        data-composition-src="compositions/watch.html"
        data-start="0"
        data-duration="${TOTAL.toFixed(2)}"
        data-track-index="2"
        data-track-kind="graphics"
        data-width="${W}"
        data-height="${H}"
      ></div>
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
fs.writeFileSync(path.join(projectDir, 'index.html'), index);
fs.writeFileSync(path.join(projectDir, 'compositions/map.html'), mapScene);
fs.writeFileSync(path.join(projectDir, 'compositions/overlay.html'), overlay);
fs.writeFileSync(path.join(projectDir, 'compositions/watch.html'), watchScene);

console.log(`${projectDir}: ${TOTAL.toFixed(1)} с, ${W}x${H}, ${FPS} fps`);
console.log(`карта: ${MAP_W}x${Math.round(MAP_H)} при масштабе 1, контур ${kzRing.length} точек`);
console.log(`едут: ${travellers.length} городов, ${data.teams.length - homeTeams} команд`);
for (const c of travellers) console.log(`  ${String(c.km).padStart(5)} км  ${c.label.padEnd(12)} ${c.teams}`);
console.log(`в Алматы уже: ${homeTeams}; без карточки: ${unlisted}; всего ${totalTeams} из ${cityCount} городов`);
console.log(`за кем следить: ${watch.map((t) => `${t.name} ${t.prior.opr.toFixed(1)}`).join(', ')}`);
console.log(`логотипы: ${watch.filter((t) => logoFor(t.number)).length} из ${watch.length} (остальные -- плитка с номером)`);
console.log(`звук: ${cues.length} эффектов, музыка 1-2 трека`);
