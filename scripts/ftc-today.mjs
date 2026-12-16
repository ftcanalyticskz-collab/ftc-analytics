#!/usr/bin/env node
/**
 * FTC Today — еженедельный дайджест постов картинками.
 *
 * Ничего не рендерит заново: берёт уже готовые PNG-роуты сайта
 * (/api/recap/event, /api/post/tickets, /api/post/leaderboard) и просто
 * скачивает те, что относятся к последним 7 дням, в одну папку. Запускать
 * раз в день (или по расписанию) — в папке со свежей датой лежит ровно то,
 * что ещё не было скачано вчера, плюс неизменные тикеты/рейтинг недели.
 *
 * Использование:
 *   node scripts/ftc-today.mjs [season] [baseUrl]
 *
 *   season   — сезон, по умолчанию текущий (автоопределение по дате).
 *   baseUrl  — откуда брать посты, по умолчанию http://localhost:3000
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseUrl = process.argv[3] ?? 'http://localhost:3000';
const seasonArg = Number.parseInt(process.argv[2] ?? '', 10);

const RECENT_DAYS = 7;

/** Куда складывается, какие турниры/команды уже выгружены раньше. */
const STATE_PATH = path.join('out-posts', '.processed.json');

/** Какие команды турнира достойны собственной карточки: капитан победителей и Inspire. */
function standoutTeams(item) {
  const recap = item.recap;
  if (!recap) return [];
  const picks = [];
  if (recap.winners[0]) picks.push({ team: recap.winners[0], reason: `won ${item.event.name}` });
  if (recap.inspire) picks.push({ team: recap.inspire, reason: `took the Inspire Award at ${item.event.name}` });
  return picks;
}

async function loadState() {
  try {
    return JSON.parse(await readFile(STATE_PATH, 'utf8'));
  } catch {
    return { eventCodes: [], teamNumbers: [] };
  }
}

async function saveState(state) {
  await mkdir(path.dirname(STATE_PATH), { recursive: true });
  await writeFile(STATE_PATH, JSON.stringify(state, null, 2));
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function savePng(url, filePath) {
  const res = await fetch(url);
  if (!res.ok) {
    console.warn(`  пропуск (${res.status}): ${url}`);
    return false;
  }
  await writeFile(filePath, Buffer.from(await res.arrayBuffer()));
  console.log(`  ${filePath}`);
  return true;
}

/** Сезон FTC называется годом, в котором начинается -- переход в августе. */
function currentFtcSeason() {
  const now = new Date();
  return now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

async function main() {
  const season = Number.isInteger(seasonArg) ? seasonArg : currentFtcSeason();

  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.join('out-posts', `ftc-today-${today}`);
  await mkdir(outDir, { recursive: true });

  console.log(`Сезон ${season}, окно ${RECENT_DAYS} дней, папка ${outDir}`);

  const state = await loadState();
  const manifest = { generatedAt: new Date().toISOString(), season, posts: [] };

  // Итоги турниров недели -- та же лента, что собирает страница FTC Today.
  const feed = await getJson(`${baseUrl}/api/feed/${season}`).catch(() => null);

  const cutoff = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
  const recentEvents = (feed?.items ?? []).filter(
    (item) => item.kind === 'eventRecap' && item.event && new Date(item.at).getTime() >= cutoff,
  );

  console.log(`Турниров за неделю: ${recentEvents.length}`);
  for (const item of recentEvents) {
    const code = item.event.code;
    if (state.eventCodes.includes(code)) {
      console.log(`  уже было: ${code}`);
      continue;
    }
    const file = `event-${code}.png`;
    const ok = await savePng(`${baseUrl}/api/recap/event/${season}/${code}`, path.join(outDir, file));
    if (!ok) continue;
    state.eventCodes.push(code);
    manifest.posts.push({
      file,
      kind: 'event',
      eventCode: code,
      eventName: item.event.name,
      caption: `${item.event.name} wraps up.`,
    });

    // Команды, достойные собственной карточки по итогам этого турнира.
    for (const { team, reason } of standoutTeams(item)) {
      if (!team.number || state.teamNumbers.includes(team.number)) continue;
      const teamFile = `team-${team.number}.png`;
      const teamOk = await savePng(
        `${baseUrl}/api/recap/${season}/${team.number}`,
        path.join(outDir, teamFile),
      );
      if (!teamOk) continue;
      state.teamNumbers.push(team.number);
      manifest.posts.push({
        file: teamFile,
        kind: 'team',
        teamNumber: team.number,
        teamName: team.name,
        caption: `${team.name ?? `Team ${team.number}`} (#${team.number}) ${reason}.`,
      });
    }
  }

  // Кто прошёл дальше за неделю — тикеты всегда актуальны на сейчас, отдельный
  // пост на мир, по умолчанию берём обе стадии.
  for (const stage of ['nationals', 'worlds']) {
    const file = `tickets-${stage}.png`;
    const ok = await savePng(`${baseUrl}/api/post/tickets/${season}?stage=${stage}`, path.join(outDir, file));
    if (ok) manifest.posts.push({ file, kind: 'tickets', stage, caption: `Worlds tickets update: ${stage}.` });
  }

  // Мировой рейтинг недели — новые лидеры региона/страны/мира уже в посте.
  {
    const file = 'leaderboard.png';
    const ok = await savePng(`${baseUrl}/api/post/leaderboard/${season}`, path.join(outDir, file));
    if (ok) manifest.posts.push({ file, kind: 'leaderboard', caption: "This week's world leaderboard." });
  }

  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await saveState(state);

  console.log(`Готово. ${manifest.posts.length} картинок, manifest.json рядом.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
