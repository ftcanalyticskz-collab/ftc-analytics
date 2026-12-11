/**
 * Проверка формул на придуманном турнире, где ответ известен заранее.
 *
 * Остальные скрипты в `scripts/` стучатся в живой API и проверяют, что он
 * отвечает. Здесь наоборот: сети нет вовсе, матчи собраны так, что у системы
 * есть единственное решение, и его можно выписать на бумаге. Если расчёт
 * разойдётся с ним, виноват расчёт, а не чужой сервер.
 *
 * Запуск: `npm run check:formulas`
 */
import { computeOpr, type OprMatch } from '../src/lib/opr.ts';
import { advancePoints, qualificationPoints } from '../src/lib/advancePoints.ts';
import { findPartners } from '../src/lib/scouting.ts';
import { parseTeamList } from '../src/lib/simMemory.ts';
import { toCsv } from '../src/lib/csv.ts';
import { groupRegions, countTeamsByCountry } from '../src/lib/regions.ts';
import { normalizeSplit } from '../src/lib/season.ts';

const TEAMS = [101, 102, 103, 104, 105, 106];
/** Сколько очков «на самом деле» приносит каждая команда. */
const VALUE = new Map(TEAMS.map((team, i) => [team, (i + 1) * 10]));
const WHOLE = [...VALUE.values()].reduce((a, b) => a + b, 0); // 210

const sum = (lineup: number[]): number => lineup.reduce((a, t) => a + VALUE.get(t)!, 0);

/**
 * Все десять способов разбить шесть команд на два альянса по трое.
 *
 * Десяти матчей хватает, чтобы вклады стали различимы: каждая пара команд
 * играет вместе четыре раза и против друг друга шесть, и система выходит
 * невырожденной. На меньшем наборе решение не единственно, и сверять было бы
 * не с чем.
 */
const matches: OprMatch[] = [];
for (let mask = 0; mask < 64; mask += 1) {
  const red = TEAMS.filter((_, i) => (mask >> i) & 1);
  if (red.length !== 3 || !red.includes(TEAMS[0])) continue;
  const blue = TEAMS.filter((team) => !red.includes(team));
  const redFinal = sum(red);
  const blueFinal = sum(blue);
  matches.push({
    red,
    blue,
    redFinal,
    blueFinal,
    // Штрафных нет: npOpr обязан совпасть с opr.
    redFoul: 0,
    blueFoul: 0,
    // Фазы -- ровные доли счёта, чтобы их тоже можно было проверить точно.
    redAuto: redFinal / 4,
    blueAuto: blueFinal / 4,
    redEndgame: redFinal / 5,
    blueEndgame: blueFinal / 5,
  });
}

const rows = computeOpr(matches);
let failures = 0;

function near(what: string, got: number | undefined, want: number): void {
  const ok = got !== undefined && Math.abs(got - want) < 1e-3;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${got?.toFixed(3) ?? 'нет'} (ждали ${want.toFixed(3)})`);
}

console.log(`Матчей: ${matches.length}, команд: ${rows.size}`);

for (const team of TEAMS) {
  const row = rows.get(team);
  const value = VALUE.get(team)!;

  // OPR -- это и есть вклад, который мы заложили.
  near(`${team} OPR`, row?.opr, value);
  // Штрафных нет, значит npOpr тот же.
  near(`${team} npOPR`, row?.npOpr, value);
  /**
   * DPR. Счёт соперника всегда `210 - счёт своего альянса`, поэтому для любой
   * тройки сумма DPR равна `210 - сумма вкладов`. Отсюда единственное
   * решение: `dpr = 70 - вклад`.
   */
  near(`${team} DPR`, row?.dpr, WHOLE / 3 - value);
  // CCWM = OPR - DPR, по определению.
  near(`${team} CCWM`, row?.ccwm, value - (WHOLE / 3 - value));
  near(`${team} auOPR`, row?.autoOpr, value / 4);
  near(`${team} endOPR`, row?.endgameOpr, value / 5);
  // Ручное управление -- остаток: 1 - 1/4 - 1/5.
  near(`${team} teOPR`, row?.teleOpr, value * (1 - 1 / 4 - 1 / 5));
  near(`${team} матчей`, row?.matches, 10);
}

// Пустой вход не должен падать.
if (computeOpr([]).size !== 0) {
  failures += 1;
  console.log('FAIL пустой список матчей дал непустой результат');
}


/**
 * Очки продвижения -- раздел 4 мануала BIOBUZZ (TU11).
 *
 * Сначала таблица 4-3: турнир на 28 команд, числа выписаны в самом мануале.
 */
const SAMPLE_28: Record<number, number> = {
  1: 16, 2: 15, 3: 14, 4: 14, 12: 10, 13: 10, 14: 10, 25: 6, 26: 5, 27: 5, 28: 4,
};
for (const [rank, want] of Object.entries(SAMPLE_28)) {
  near(`квалификация, 28 команд, место ${rank}`, qualificationPoints(Number(rank), 28), want);
}

/**
 * Турнир на четыре альянса с именами наград ровно в том виде, в каком их
 * отдаёт FIRST: со спонсором, с местом и с разметкой.
 *
 * Здесь ловятся три расхождения, из-за которых таблица выдавала не тех:
 * Inspire за второе и третье место шёл по шкале обычной награды, награда за
 * победу в плей-офф принималась за судейскую, а FIRST Leadership Award --
 * за командную.
 */
const advance = advancePoints({
  awards: [
    { name: 'Inspire Award', teamNumber: 1, series: 1, person: null, source: 'first' },
    { name: 'Inspire Award 2nd Place', teamNumber: 2, series: 2, person: null, source: 'first' },
    { name: 'Inspire Award 3rd Place', teamNumber: 3, series: 3, person: null, source: 'first' },
    { name: 'Innovate Award sponsored by RTX', teamNumber: 4, series: 1, person: null, source: 'first' },
    { name: 'Winning Alliance - Captain', teamNumber: 1, series: 1, person: null, source: 'first' },
    { name: 'Finalist Alliance - Captain', teamNumber: 2, series: 1, person: null, source: 'first' },
    { name: '<i>FIRST</i> Leadership Award Semi-Finalists', teamNumber: 5, series: 1, person: null, source: 'first' },
    { name: 'Safety Animation Award', teamNumber: 6, series: 1, person: null, source: 'first' },
  ],
  alliances: [
    { number: 1, captain: 1, picks: [5], backup: null },
    { number: 2, captain: 2, picks: [6], backup: null },
    { number: 3, captain: 3, picks: [7], backup: null },
    { number: 4, captain: 4, picks: [8], backup: null },
  ],
  matches: [],
  ranking: [1, 2, 3, 4, 5, 6, 7, 8].map((teamNumber, index) => ({ teamNumber, rank: index + 1 })),
});

const got = new Map(advance.map((row) => [row.teamNumber, row]));
// Inspire: 60 / 30 / 15, а не 12 / 6 / 3. За победу в плей-офф судейских очков нет.
near('Inspire 1 место', got.get(1)?.award, 60);
near('Inspire 2 место', got.get(2)?.award, 30);
near('Inspire 3 место', got.get(3)?.award, 15);
near('Innovate со спонсором в имени', got.get(4)?.award, 12);
near('FIRST Leadership -- не командная', got.get(5)?.award, 0);
near('Safety Animation -- не судится на турнире', got.get(6)?.award, 0);
// Приглашённый получает столько же, сколько позвавший его капитан (4.1.2).
for (const [captain, pick, seed] of [[1, 5, 1], [2, 6, 2], [3, 7, 3], [4, 8, 4]]) {
  near(`капитан альянса ${seed}`, got.get(captain)?.alliance, 21 - seed);
  near(`приглашённый альянса ${seed}`, got.get(pick)?.alliance, 21 - seed);
}

/**
 * Partner Finder: придуманное поле из пяти команд, где известно заранее, кто
 * кому нужен.
 *
 * Команда 1 (целевая) сильна в теле и слаба в авто -- 2 должна закрыть именно
 * авто. Команда 5 сильнее всех везде, но уже разобрана по альянсам, и должна
 * пропасть из списка несмотря на это.
 */
function team(
  teamNumber: number,
  opr: number,
  autoOpr: number,
  teleOpr: number,
  endgameOpr: number,
  matchesPlayed: number,
) {
  return {
    teamNumber,
    name: `Team ${teamNumber}`,
    city: null,
    country: null,
    rank: null,
    rankingPoints: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    matchesPlayed,
    avgScore: null,
    maxScore: null,
    opr,
    autoOpr,
    teleOpr,
    endgameOpr,
  };
}

const partnerField = [
  team(1, 65, 5, 50, 10, 6), // целевая: слабый авто, сильное теле
  team(2, 55, 40, 10, 5, 6), // закрывает авто -- должна быть первой
  team(3, 50, 20, 20, 10, 3), // ровная, тоже выше среднего по авто, но слабее
  team(4, 12, 5, 5, 2, 1), // слабая везде
  team(5, 300, 100, 100, 100, 6), // сильнее всех, но уже в альянсе
];

const partners = findPartners({
  teamNumber: 1,
  teams: partnerField,
  alliances: [{ number: 1, captain: 5, picks: [], backup: null }],
});

function equal(what: string, got: unknown, want: unknown): void {
  const ok = got === want;
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)} (ждали ${JSON.stringify(want)})`);
}

equal('partner finder: разобранная команда 5 исключена', partners.some((row) => row.teamNumber === 5), false);
equal('partner finder: нашлись все свободные кандидаты', partners.length, 3);
equal('partner finder: первый по совместимости -- 2', partners[0]?.teamNumber, 2);
equal('partner finder: 2 закрывает именно авто', partners[0]?.reason, 'auto');
equal('partner finder: 2 на высокой уверенности', partners[0]?.confidence, 'high');
equal('partner finder: 3 на средней уверенности', partners.find((row) => row.teamNumber === 3)?.confidence, 'medium');
equal('partner finder: 4 на низкой уверенности и без покрытия дыры', partners.find((row) => row.teamNumber === 4)?.reason, 'balanced');
equal('partner finder: порядок -- 2 затем 3 затем 4', partners.map((row) => row.teamNumber).join(','), '2,3,4');

/**
 * Shared-link team list: what a `?red=` or `?blue=` value decodes to.
 *
 * The only input here is a URL someone pasted in, so the edge cases are
 * tampering and typos, not the app's own output.
 */
equal('shared link: обычный список', parseTeamList('30030,19163').join(','), '30030,19163');
equal('shared link: пусто -- пустой список', parseTeamList('').length, 0);
equal('shared link: null -- пустой список', parseTeamList(null).length, 0);
equal('shared link: мусор отфильтрован', parseTeamList('30030,abc,,19163').join(','), '30030,19163');
equal('shared link: ноль и отрицательные отфильтрованы', parseTeamList('0,-5,19163').join(','), '19163');

/**
 * CSV export: a cell with a comma, a quote or a newline is the only case
 * that needs escaping -- everything else must pass through untouched.
 */
equal('csv: plain cells join with commas', toCsv([['a', 1, 'b']]), 'a,1,b');
equal('csv: a comma gets quoted', toCsv([['a,b', 'c']]), '"a,b",c');
equal('csv: a quote gets doubled and the cell quoted', toCsv([['say "hi"']]), '"say ""hi"""');
equal('csv: null/undefined become an empty cell', toCsv([[null, undefined, 'x']]), ',,x');
equal('csv: rows join with newlines', toCsv([['a'], ['b']]), 'a\nb');

// Canada used to resolve to whichever province sorted first (CAAB), not the
// whole country -- the group's own code has to be the country sentinel.
{
  const groups = groupRegions(['CABC', 'CAAB', 'CAON', 'USTXCE', 'GB']);
  const canada = groups.find((group) => group.country === 'Canada');
  equal('groupRegions: Canada gets its own sentinel code, not a province', canada?.code, 'Canada');
  equal('groupRegions: Canada keeps all three provinces', canada?.subdivisions.length, 3);
}

/**
 * The counts registry is keyed by the provider's own per-event code, never
 * by a group's sentinel -- summing by country had to survive that, for the
 * two countries (US, Canada) whose group code is not a real region code.
 */
{
  const groups = groupRegions(['USTXCE', 'USMI', 'CABC', 'CAAB', 'KZ']);
  const counts = { USTXCE: 40, USMI: 10, CABC: 5, CAAB: 3, KZ: 7 };
  const byCountry = countTeamsByCountry(groups, counts);
  equal('countTeamsByCountry: US sums across its states, not a lookup on its sentinel', byCountry['United States'], 50);
  equal('countTeamsByCountry: Canada sums across its provinces', byCountry['Canada'], 8);
  equal('countTeamsByCountry: a single-code country reads its own code', byCountry['Kazakhstan'], 7);
}

/**
 * Штрафные очки достаются не тому, кто нафолил.
 *
 * Числа настоящие: Thailand Championship, P3, мировой рекорд сезона. Красные
 * набрали 289 сами и получили ноль за чужие фолы; фолили как раз они, и их
 * 20 очков ушли синим -- 189 заработано, 209 на табло. Если проверка упадёт,
 * значит разбор снова читает «сколько альянс раздал» вместо «сколько получил».
 */
{
  const red = normalizeSplit({ autoPoints: 51, dcPoints: 238, totalPoints: 289, totalPointsNp: 289, penaltyPointsCommitted: 20 });
  const blue = normalizeSplit({ autoPoints: 31, dcPoints: 158, totalPoints: 209, totalPointsNp: 189, penaltyPointsCommitted: 0 });
  equal('normalizeSplit: рекордный альянс не получал штрафных', red.penalty, 0);
  equal('normalizeSplit: штрафные ушли сопернику', blue.penalty, 20);
  equal('normalizeSplit: табло рекорда не трогали', red.total, 289);
}

console.log(failures === 0 ? '\nВсе формулы сошлись.' : `\nРасхождений: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
