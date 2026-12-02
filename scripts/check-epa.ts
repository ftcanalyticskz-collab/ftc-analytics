/**
 * Стоит ли EPA показывать вообще.
 *
 * Новое число имеет право на место в интерфейсе только если отвечает на
 * вопрос лучше старого. Вопрос берём самый простой и проверяемый: кто
 * выиграет матч.
 *
 * Матчи идут по времени. Перед каждым делается предсказание по тому, что
 * известно на этот момент, и только потом матч уходит в расчёт.
 *
 * OPR считается в двух видах, и в этом вся соль:
 *
 *   «с подсказкой» -- итоговый сезонный OPR, тот самый, что стоит в
 *   рейтинге. Предсказывая ноябрьский матч, он уже видел его результат;
 *
 *   «в равных условиях» -- OPR только по турнирам команды, начавшимся
 *   раньше текущего. Это то, что о команде было известно на самом деле.
 *
 * Решение принимается по второму сравнению. Первое оставлено, чтобы было
 * видно, сколько даёт одно только знание будущего.
 *
 * Запуск: `npm run check:epa`
 */
import { PrismaClient } from '@prisma/client';
import { createEpa } from '../src/lib/epa.ts';

const SEASON = 2026;
const db = new PrismaClient();

interface Side {
  teams: number[];
  np: number;
  auto: number;
  endgame: number;
}

async function main(): Promise<void> {
  const rows = await db.seasonMatchStat.findMany({
    where: { season: SEASON, level: 'qualification' },
    select: {
      eventCode: true,
      matchNumber: true,
      alliance: true,
      teams: true,
      npPoints: true,
      autoPoints: true,
      endgamePoints: true,
      date: true,
    },
  });

  /** Две строки одного матча склеиваются по турниру и номеру. */
  const byMatch = new Map<string, { date: string; sides: Record<string, Side> }>();
  for (const row of rows) {
    if (row.npPoints === null) continue;
    const lineup = (row.teams as { number: number }[] | null)?.map((t) => t.number) ?? [];
    if (lineup.length === 0) continue;

    const key = `${row.eventCode}:${row.matchNumber}`;
    let entry = byMatch.get(key);
    if (!entry) byMatch.set(key, (entry = { date: row.date ?? '', sides: {} }));
    entry.sides[row.alliance] = {
      teams: lineup,
      np: row.npPoints,
      auto: row.autoPoints ?? 0,
      endgame: row.endgamePoints ?? 0,
    };
  }

  const games = [...byMatch.entries()]
    .filter(([, m]) => m.sides.red && m.sides.blue && m.sides.red.np !== m.sides.blue.np)
    .sort((a, b) => a[1].date.localeCompare(b[1].date) || a[0].localeCompare(b[0]))
    .map(([, m]) => m);

  console.log(`Матчей квалификации с двумя сторонами и без ничьей: ${games.length}`);

  const stats = await db.seasonTeamStat.findMany({
    where: { season: SEASON, npOpr: { not: null } },
    select: { teamNumber: true, npOpr: true, eventStart: true },
  });

  const hindsight = new Map<number, number>();
  const history = new Map<number, { start: string; npOpr: number }[]>();
  for (const row of stats) {
    const value = row.npOpr ?? 0;
    const prev = hindsight.get(row.teamNumber);
    if (prev === undefined || value > prev) hindsight.set(row.teamNumber, value);
    const list = history.get(row.teamNumber) ?? [];
    list.push({ start: row.eventStart ?? '', npOpr: value });
    history.set(row.teamNumber, list);
  }
  for (const list of history.values()) list.sort((a, b) => a.start.localeCompare(b.start));

  /** Лучший OPR команды среди турниров, начавшихся строго раньше этой даты. */
  const priorOpr = (team: number, date: string): number | undefined => {
    const list = history.get(team);
    if (!list) return undefined;
    let best: number | undefined;
    for (const entry of list) {
      if (entry.start === '' || entry.start >= date) break;
      if (best === undefined || entry.npOpr > best) best = entry.npOpr;
    }
    return best;
  };

  const run = createEpa();

  const sum = (lineup: number[], get: (team: number) => number | undefined): number | null => {
    let total = 0;
    for (const team of lineup) {
      const value = get(team);
      if (value === undefined) return null;
      total += value;
    }
    return total;
  };

  let judged = 0;
  let epaHind = 0;
  let oprHind = 0;

  let fair = 0;
  let epaFair = 0;
  let oprFair = 0;
  let epaErr = 0;
  let oprErr = 0;

  for (const game of games) {
    const { red, blue } = game.sides;
    const redWon = red.np > blue.np;

    const epaRed = sum(red.teams, (t) => run.get(t));
    const epaBlue = sum(blue.teams, (t) => run.get(t));
    const hRed = sum(red.teams, (t) => hindsight.get(t));
    const hBlue = sum(blue.teams, (t) => hindsight.get(t));
    const pRed = sum(red.teams, (t) => priorOpr(t, game.date));
    const pBlue = sum(blue.teams, (t) => priorOpr(t, game.date));

    if (epaRed !== null && epaBlue !== null && hRed !== null && hBlue !== null) {
      if (epaRed > epaBlue === redWon) epaHind += 1;
      if (hRed > hBlue === redWon) oprHind += 1;
      judged += 1;
    }

    if (epaRed !== null && epaBlue !== null && pRed !== null && pBlue !== null) {
      if (epaRed > epaBlue === redWon) epaFair += 1;
      if (pRed > pBlue === redWon) oprFair += 1;
      epaErr += Math.abs(epaRed - red.np) + Math.abs(epaBlue - blue.np);
      oprErr += Math.abs(pRed - red.np) + Math.abs(pBlue - blue.np);
      fair += 1;
    }

    run.observe({ lineup: red.teams, np: red.np, auto: red.auto, endgame: red.endgame });
    run.observe({ lineup: blue.teams, np: blue.np, auto: blue.auto, endgame: blue.endgame });
  }

  const share = (n: number, of: number): string => (of === 0 ? '--' : `${((n / of) * 100).toFixed(1)}%`);

  console.log(`\nС подсказкой -- OPR знает будущее. Матчей ${judged}:`);
  console.log(`  EPA  ${epaHind} (${share(epaHind, judged)})`);
  console.log(`  OPR  ${oprHind} (${share(oprHind, judged)})`);

  console.log(`\nВ равных условиях -- обе знают только прошлое. Матчей ${fair}:`);
  console.log(`  EPA  ${epaFair} (${share(epaFair, fair)})`);
  console.log(`  OPR  ${oprFair} (${share(oprFair, fair)})`);
  if (fair > 0) {
    console.log(`  Средняя ошибка счёта -- EPA ${(epaErr / fair / 2).toFixed(1)}, OPR ${(oprErr / fair / 2).toFixed(1)}`);
  }

  console.log(
    epaFair > oprFair
      ? '\nВ равных условиях EPA точнее. Показывать имеет смысл.'
      : '\nВ равных условиях EPA не точнее. В интерфейс не ставить.',
  );

  await db.$disconnect();
}

void main();
