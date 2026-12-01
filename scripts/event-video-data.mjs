#!/usr/bin/env node
/**
 * Данные для ролика про турнир: `node --env-file=.env scripts/event-video-data.mjs 2026 KZALQ2`
 *
 * Турнир ещё не сыгран, поэтому «статистика команды» здесь -- это её OPR с
 * прошлого турнира этого же сезона, посчитанный из официальных результатов.
 * Так же это делает сайт (src/lib/priorOpr.ts); здесь то же самое, но без
 * Next.js, потому что ролик рендерится отдельным процессом.
 */
import process from 'node:process';
import fs from 'node:fs';

const { computeOpr } = await import('../src/lib/opr.ts');

const season = Number(process.argv[2] ?? 2026);
const code = process.argv[3] ?? 'KZALQ2';
const out = process.argv[4] ?? 'press/posts/video/event-data.json';

const user = process.env.FTC_EVENTS_USERNAME;
const token = process.env.FTC_EVENTS_TOKEN;
if (!user || !token) throw new Error('нет FTC_EVENTS_USERNAME / FTC_EVENTS_TOKEN');
const auth = `Basic ${Buffer.from(`${user}:${token}`).toString('base64')}`;

async function get(path) {
  const r = await fetch(`https://ftc-api.firstinspires.org/v2.0/${season}${path}`, { headers: { Authorization: auth } });
  if (!r.ok) return null;
  return r.json();
}

/** Матчи турнира в том виде, который понимает computeOpr. */
async function qualMatches(eventCode) {
  const body = await get(`/matches/${eventCode}?tournamentLevel=qual`);
  return (body?.matches ?? [])
    .filter((m) => m.scoreRedFinal != null)
    .map((m) => ({
      red: m.teams.filter((t) => t.station?.startsWith('Red')).map((t) => t.teamNumber),
      blue: m.teams.filter((t) => t.station?.startsWith('Blue')).map((t) => t.teamNumber),
      redFinal: m.scoreRedFinal,
      blueFinal: m.scoreBlueFinal,
      redFoul: m.scoreRedFoul ?? 0,
      blueFoul: m.scoreBlueFoul ?? 0,
      redAuto: m.scoreRedAuto ?? 0,
      blueAuto: m.scoreBlueAuto ?? 0,
      redEndgame: m.scoreRedEndgame ?? 0,
      blueEndgame: m.scoreBlueEndgame ?? 0,
    }));
}

const event = await get(`/events?eventCode=${code}`).then((d) => d?.events?.[0]);
if (!event) throw new Error(`турнир ${season}/${code} не найден`);
const start = event.dateStart.slice(0, 10);

/**
 * Состав турнира.
 *
 * За пару дней до регионала FTC Events состав ещё не отдаёт, а ролик нужен до
 * турнира, а не после. Поэтому если официального состава нет -- берём список с
 * карточек организаторов и дотягиваем каждую команду по номеру. Команды без
 * номера в карточках в реестре не числятся: они идут в ролик одним именем.
 */
let roster = (await get(`/teams?eventCode=${code}`))?.teams ?? [];
let rosterSource = 'FTC Events';
const unlisted = [];
if (roster.length === 0) {
  const file = `press/posts/video/${code.toLowerCase()}-roster.json`;
  if (!fs.existsSync(file)) throw new Error(`состав пуст и нет запасного списка ${file}`);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  rosterSource = backup.source;
  const found = await Promise.all(
    backup.teams.map(async (entry) => {
      if (!entry.number) return { unlisted: entry.poster };
      const team = (await get(`/teams?teamNumber=${entry.number}`))?.teams?.[0];
      return team ? { ...team, qualified: entry.qualified ?? null } : { unlisted: `${entry.poster} #${entry.number}` };
    }),
  );
  roster = found.filter((t) => !t.unlisted);
  unlisted.push(...found.filter((t) => t.unlisted).map((t) => t.unlisted));
}
if (roster.length === 0) throw new Error('пустой состав');

// Прошлый турнир каждой команды -- последний, сыгранный до этого.
const histories = await Promise.all(
  roster.map(async (team) => {
    const all = (await get(`/events?teamNumber=${team.teamNumber}`))?.events ?? [];
    const earlier = all
      .filter((e) => e.code !== code && e.dateStart && e.dateStart.slice(0, 10) < start)
      .sort((a, b) => b.dateStart.localeCompare(a.dateStart));
    return { teamNumber: team.teamNumber, latest: earlier[0] ?? null };
  }),
);

const wanted = [...new Set(histories.map((h) => h.latest?.code).filter(Boolean))];
const byEvent = new Map();
for (const ec of wanted) byEvent.set(ec, computeOpr(await qualMatches(ec)));

const priorBy = new Map(histories.map((h) => [h.teamNumber, h]));
const teams = roster.map((team) => {
  const h = priorBy.get(team.teamNumber);
  const row = h?.latest ? byEvent.get(h.latest.code)?.get(team.teamNumber) : null;
  return {
    number: team.teamNumber,
    name: team.nameShort,
    school: team.nameFull ?? team.schoolName ?? null,
    qualified: team.qualified ?? null,
    city: team.city ?? null,
    rookieYear: team.rookieYear ?? null,
    prior: row
      ? {
          event: h.latest.name,
          eventCode: h.latest.code,
          opr: Math.round(row.npOpr * 10) / 10,
          auto: Math.round(row.autoOpr * 10) / 10,
          tele: Math.round(row.teleOpr * 10) / 10,
          matches: row.matches,
        }
      : null,
  };
});

teams.sort((a, b) => (b.prior?.opr ?? -1) - (a.prior?.opr ?? -1));
fs.writeFileSync(
  out,
  JSON.stringify({ season, event: { code, name: event.name, city: event.city, start }, rosterSource, teams, unlisted }, null, 2),
);

const withOpr = teams.filter((t) => t.prior).length;
console.log(`${event.name} (${start}) -- ${teams.length} команд, с OPR: ${withOpr}`);
for (const t of teams.slice(0, 10)) {
  console.log(` ${String(t.prior?.opr ?? '-').padStart(6)}  #${t.number} ${t.name} — ${t.prior?.eventCode ?? 'нет прошлых турниров'}`);
}
if (unlisted.length) console.log(`без карточки в FTC Events: ${unlisted.join(', ')}`);
console.log(`состав: ${rosterSource}`);
console.log(`-> ${out}`);
