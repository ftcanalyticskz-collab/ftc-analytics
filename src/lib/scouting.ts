import type { EventTeamRow } from './event';
import type { PriorOpr } from './providers/ftcScout';
import type { AllianceSelectionRow, MatchRecord } from './types';

/**
 * Скаутинг турнира: четыре таблицы, по одной на вопрос.
 *
 * Список участников с их местом отвечал только на «кто приехал». Скаутинг --
 * это четыре разных вопроса, и у каждого своя таблица:
 *
 *  - **До турнира**: с чем команды приехали и что из этого следует по
 *    расписанию -- единственное, что можно знать до первого матча.
 *  - **Квалификация**: что они показали здесь, и насколько итоговое место
 *    разошлось с тем, что давали сила и расписание.
 *  - **Плей-офф**: альянсы, их суммарная сила и то, как они сыграли
 *    относительно неё.
 *  - **Лучшие матчи**: где на этом турнире вообще набирали.
 *
 * Всё считается из того, что страница турнира уже загрузила. Исключение --
 * OPR «до турнира»: его взять больше негде, это один запрос, и он делается
 * только когда вкладка открыта.
 */

/** Как сильно модель расходится с жизнью, в долях среднего счёта альянса. */
const SPREAD_SHARE = 0.25;

/** Меньше этого разброс не бывает: детерминированных турниров не существует. */
const MIN_SPREAD = 10;

export interface ScoutTeamRow {
  teamNumber: number;
  name: string | null;
  /** Место по силе: по npOPR, который в этой таблице и показан. */
  oprRank: number | null;
  npOpr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  /** Место, которое даёт расписание при этой силе. */
  predictedRank: number | null;
  /** Фактическое место в квалификации. */
  actualRank: number | null;
  /**
   * Расхождение.
   *
   * До турнира -- место по силе минус место по расписанию: плюс значит, что
   * жребий помогает. После -- предсказанное место минус настоящее: плюс
   * значит, что команда сыграла выше своей силы и жребия.
   */
  delta: number | null;
  /** Турнир, с которого взят OPR «до» -- только в предсезонной таблице. */
  from: string | null;
  matches: number;
}

export interface ScoutAllianceRow {
  seed: number;
  teams: { teamNumber: number; name: string | null; qualOpr: number | null; playoffOpr: number | null }[];
  /** Сумма npOPR состава по квалификации. */
  qualCombined: number | null;
  /** Средний счёт альянса в плей-офф, без штрафных очков. */
  playoffCombined: number | null;
  /** Сыграно против ожидаемого: `playoffCombined / qualCombined`. */
  multiplier: number | null;
  wins: number;
  losses: number;
}

export interface ScoutTopMatchRow {
  place: number;
  matchKey: string;
  matchLabel: string;
  teams: { teamNumber: number; name: string | null }[];
  npPoints: number;
  totalPoints: number | null;
  autoPoints: number | null;
  telePoints: number | null;
}

export interface EventScoutingData {
  pre: ScoutTeamRow[];
  qual: ScoutTeamRow[];
  alliances: ScoutAllianceRow[];
  topMatches: ScoutTopMatchRow[];
  /** Сколько команд приехали без прошлых турниров в сезоне. */
  withoutPrior: number;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/** Нормальное распределение: вероятность, что перевес такого размера удержится. */
function winChance(margin: number, spread: number): number {
  const x = margin / (spread * Math.SQRT2);
  // Приближение erf Абрамовица--Стегана: точности здесь нужно на два знака.
  const sign = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

/**
 * Какое место даёт расписание при такой силе команд.
 *
 * Каждый квалификационный матч прогоняется через ту же модель, что и прогнозы
 * на странице: ожидаемый счёт альянса -- сумма npOPR его состава. Из разницы
 * берётся вероятность победы, из неё -- ожидаемые RP, и по их сумме команды
 * расставляются по местам.
 *
 * Бонусные RP сюда не входят: предсказать их нельзя, а на порядок мест они
 * влияют слабее, чем победы. Поэтому это предсказанное **место**, а не
 * предсказанные RP, и показывается только оно.
 *
 * Команде без OPR подставляется медиана поля: иначе её альянс считался бы
 * вдвое слабее, и пострадало бы предсказание её партнёров, а не её.
 */
function predictRanks(opr: Map<number, number>, quals: MatchRecord[]): Map<number, number> {
  const known = [...opr.values()];
  const fallback = median(known) ?? 0;
  const strength = (team: number) => opr.get(team) ?? fallback;

  const combined: number[] = [];
  const fields: { red: number[]; blue: number[]; redSum: number; blueSum: number }[] = [];

  for (const match of quals) {
    const red = match.participants.filter((entry) => entry.alliance === 'red' && !entry.surrogate).map((entry) => entry.teamNumber);
    const blue = match.participants.filter((entry) => entry.alliance === 'blue' && !entry.surrogate).map((entry) => entry.teamNumber);
    if (red.length === 0 || blue.length === 0) continue;

    const redSum = red.reduce((sum, team) => sum + strength(team), 0);
    const blueSum = blue.reduce((sum, team) => sum + strength(team), 0);
    combined.push(redSum, blueSum);
    fields.push({ red, blue, redSum, blueSum });
  }

  const spread = Math.max(MIN_SPREAD, (mean(combined) ?? 0) * SPREAD_SHARE);
  const expected = new Map<number, number>();

  for (const field of fields) {
    const redWin = winChance(field.redSum - field.blueSum, spread);
    for (const team of field.red) expected.set(team, (expected.get(team) ?? 0) + redWin);
    for (const team of field.blue) expected.set(team, (expected.get(team) ?? 0) + (1 - redWin));
  }

  const ranks = new Map<number, number>();
  [...expected.entries()]
    // Ничья по ожиданию разводится номером: иначе порядок зависел бы от
    // того, в каком порядке провайдер отдал матчи.
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .forEach(([team], index) => ranks.set(team, index + 1));

  return ranks;
}

/** Места по убыванию значения; пропуски остаются без места. */
function rankBy(values: Map<number, number>): Map<number, number> {
  const ranks = new Map<number, number>();
  [...values.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .forEach(([team], index) => ranks.set(team, index + 1));
  return ranks;
}

/**
 * Кто играл за альянс в этом матче плей-офф.
 *
 * Состав альянса известен из выбора, а не из матча: в матче стоят два робота
 * из трёх-четырёх, и по одному матчу альянс не опознать.
 */
function allianceSide(match: MatchRecord, roster: Set<number>): 'red' | 'blue' | null {
  const red = match.participants.some((entry) => entry.alliance === 'red' && roster.has(entry.teamNumber));
  const blue = match.participants.some((entry) => entry.alliance === 'blue' && roster.has(entry.teamNumber));
  if (red && !blue) return 'red';
  if (blue && !red) return 'blue';
  return null;
}

export function buildScouting({
  teams,
  matches,
  alliances,
  prior,
}: {
  teams: EventTeamRow[];
  matches: MatchRecord[];
  alliances: AllianceSelectionRow[];
  prior: Map<number, PriorOpr>;
}): EventScoutingData {
  const names = new Map(teams.map((row) => [row.teamNumber, row.name]));
  const quals = matches.filter((match) => match.level === 'qualification');
  const playoffs = matches.filter((match) => match.level !== 'qualification' && match.played);

  // ---------------------------------------------------------------- до турнира
  const priorOpr = new Map<number, number>();
  for (const row of teams) {
    const entry = prior.get(row.teamNumber);
    if (entry) priorOpr.set(row.teamNumber, entry.npOpr);
  }

  const priorRanks = rankBy(priorOpr);
  const priorPredicted = predictRanks(priorOpr, quals);

  const pre: ScoutTeamRow[] = teams
    .map((row) => {
      const entry = prior.get(row.teamNumber) ?? null;
      const oprRank = priorRanks.get(row.teamNumber) ?? null;
      const predictedRank = entry ? priorPredicted.get(row.teamNumber) ?? null : null;

      return {
        teamNumber: row.teamNumber,
        name: row.name,
        oprRank,
        npOpr: entry?.npOpr ?? null,
        autoOpr: entry?.autoOpr ?? null,
        teleOpr: entry?.teleOpr ?? null,
        predictedRank,
        actualRank: null,
        delta: oprRank !== null && predictedRank !== null ? oprRank - predictedRank : null,
        from: entry?.eventCode ?? null,
        matches: entry?.matches ?? 0,
      };
    })
    // Без цифры -- в конец: прочерки не ранжируются.
    .sort((a, b) => (a.oprRank ?? 9999) - (b.oprRank ?? 9999) || a.teamNumber - b.teamNumber);

  // -------------------------------------------------------------- квалификация
  const eventOpr = new Map<number, number>();
  for (const row of teams) if (row.opr !== null) eventOpr.set(row.teamNumber, row.opr);

  const eventRanks = rankBy(eventOpr);
  const eventPredicted = predictRanks(eventOpr, quals);

  const qual: ScoutTeamRow[] = teams
    .map((row) => {
      const oprRank = row.opr !== null ? eventRanks.get(row.teamNumber) ?? null : null;
      const predictedRank = row.opr !== null ? eventPredicted.get(row.teamNumber) ?? null : null;
      const auto = row.autoOpr;

      return {
        teamNumber: row.teamNumber,
        name: row.name,
        oprRank,
        npOpr: row.opr,
        autoOpr: auto,
        // Телеоп -- остаток до npOPR, чтобы колонки складывались в него.
        teleOpr: row.opr !== null && auto !== null ? row.opr - auto : row.teleOpr,
        predictedRank,
        actualRank: row.rank,
        delta: predictedRank !== null && row.rank !== null ? predictedRank - row.rank : null,
        from: null,
        matches: row.matchesPlayed,
      };
    })
    .sort((a, b) => (a.oprRank ?? 9999) - (b.oprRank ?? 9999) || a.teamNumber - b.teamNumber);

  // ------------------------------------------------------------------ плей-офф
  const allianceRows: ScoutAllianceRow[] = alliances
    .map((alliance) => {
      const roster = [alliance.captain, ...alliance.picks, alliance.backup].filter(
        (value): value is number => typeof value === 'number',
      );
      const rosterSet = new Set(roster);

      const sides = playoffs
        .map((match) => ({ match, side: allianceSide(match, rosterSet) }))
        .filter((entry): entry is { match: MatchRecord; side: 'red' | 'blue' } => entry.side !== null);

      const scores = sides
        .map((entry) => entry.match[entry.side].totalNoPenalty)
        .filter((value): value is number => typeof value === 'number');

      let wins = 0;
      let losses = 0;
      for (const entry of sides) {
        const ours = entry.match[entry.side].total;
        const theirs = entry.match[entry.side === 'red' ? 'blue' : 'red'].total;
        if (typeof ours !== 'number' || typeof theirs !== 'number') continue;
        if (ours > theirs) wins += 1;
        else if (ours < theirs) losses += 1;
      }

      const known = roster
        .map((team) => eventOpr.get(team))
        .filter((value): value is number => typeof value === 'number');
      // Хотя бы один OPR -- сумма есть; ни одного -- прочерк, а не нуль.
      const qualCombined = known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0);

      const playoffCombined = mean(scores);
      const multiplier =
        playoffCombined !== null && qualCombined !== null && qualCombined > 0
          ? playoffCombined / qualCombined
          : null;

      return {
        seed: alliance.number,
        teams: roster.map((team) => {
          const own = eventOpr.get(team) ?? null;
          return {
            teamNumber: team,
            name: names.get(team) ?? null,
            qualOpr: own,
            // Своего OPR у плей-офф нет: один и тот же состав играет все
            // матчи, и разделить его вклад арифметически невозможно. Это
            // квалификационный OPR, умноженный на то, как сыграл альянс.
            playoffOpr: own !== null && multiplier !== null ? own * multiplier : null,
          };
        }),
        qualCombined,
        playoffCombined,
        multiplier,
        wins,
        losses,
      };
    })
    .sort((a, b) => a.seed - b.seed);

  // -------------------------------------------------------------- лучшие матчи
  const topMatches: ScoutTopMatchRow[] = matches
    .filter((match) => match.played)
    // Матч с подменной командой не говорит о силе её альянса: она играет
    // чужой матч, и её очки не идут ни в чей зачёт.
    .filter((match) => !match.participants.some((entry) => entry.surrogate))
    .flatMap((match) =>
      (['red', 'blue'] as const).map((side) => ({
        match,
        side,
        np: match[side].totalNoPenalty,
      })),
    )
    .filter((entry): entry is { match: MatchRecord; side: 'red' | 'blue'; np: number } => typeof entry.np === 'number')
    .sort((a, b) => b.np - a.np)
    .slice(0, 50)
    .map((entry, index) => {
      const auto = entry.match[entry.side].auto;
      return {
        place: index + 1,
        matchKey: entry.match.key,
        /**
         * Короткая подпись: «Q31», а не «Qualification 31».
         *
         * Это последняя колонка в таблице из семи, и полное название
         * растягивало её шире, чем состав альянса. Плей-офф провайдер и так
         * подписывает коротко -- «P4», -- так что ряд выходит однородным.
         */
        matchLabel:
          entry.match.level === 'qualification'
            ? `Q${entry.match.matchNumber}`
            : entry.match.label,
        teams: entry.match.participants
          .filter((participant) => participant.alliance === entry.side)
          .map((participant) => ({
            teamNumber: participant.teamNumber,
            name: names.get(participant.teamNumber) ?? participant.teamName,
          })),
        npPoints: entry.np,
        totalPoints: entry.match[entry.side].total,
        autoPoints: auto,
        telePoints: typeof auto === 'number' ? entry.np - auto : null,
      };
    });

  return {
    pre,
    qual,
    alliances: allianceRows,
    topMatches,
    withoutPrior: teams.filter((row) => !prior.has(row.teamNumber)).length,
  };
}
