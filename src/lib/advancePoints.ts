import type { AwardRow, AllianceSelectionRow, MatchRecord } from './types';

/**
 * Очки продвижения -- по разделу 4 мануала BIOBUZZ, таблица 4-1.
 *
 * Это не наша шкала и не оценка «насколько турнир удался»: по этим очкам
 * команды и проходят дальше. Мануал говорит прямо: лучшие по сумме, кто ещё
 * не прошёл, занимают места, выделенные турниру.
 *
 * Прежняя очередь -- Inspire 1, капитан альянса-победителя, Inspire 2 и так
 * далее -- осталась от старых редакций и в этом сезоне не действует. Она
 * расходится с очками на живых турнирах: на KZBUQ по ней четвёртым выходил
 * SWB, а по очкам выходит OZGE.
 *
 * Сколько мест даёт турнир, мануал не задаёт: это решает Program Delivery
 * Partner региона и публикует на FTC-Events. Поэтому число мест -- вход, а
 * не константа.
 */

/** Постоянная из 4.1.1: ею выравнивают разброс очков между турнирами. */
const ALPHA = 1.07;

/** Границы очков за квалификацию, заданные таблицей 4-1. */
const QUAL_MIN = 2;
const QUAL_MAX = 16;

/** Капитан первого альянса -- двадцать: двадцать один минус номер. */
const ALLIANCE_BASE = 21;

/** Плей-офф: первое, второе, третье, четвёртое место. */
const PLAYOFF_BY_PLACE = [40, 20, 10, 5];

/** Inspire, первое -- третье место. */
const INSPIRE_POINTS = [60, 30, 15];

/** Остальные судейские награды: первое, второе, третье место. */
const AWARD_POINTS = [12, 6, 3];

/**
 * Награды, за которые вообще даются очки -- таблица 6-1, на неё ссылается
 * A211: «Only the awards specified in Table 6-1 ... are points-eligible».
 *
 * Список, а не список исключений: исключения приходилось бы дописывать под
 * каждое новое название, и они уже подводили. «Winning Alliance - Captain»
 * не начинается со слова winner, поэтому мимо прежнего фильтра проходила
 * награда за плей-офф и приносила команде лишние двенадцать очков поверх
 * сорока, которые у неё и так были. «FIRST Leadership Award» начинается не
 * с leadership, а с FIRST, и тоже проходила, хотя вручается не команде.
 *
 * Имя приходит от провайдера как есть: со спонсором («Innovate Award
 * sponsored by RTX»), с местом («Think Award 2nd Place») и иногда с
 * разметкой, поэтому ищем слово внутри строки, а не всю строку целиком.
 */
const SCORED_AWARDS = /\b(inspire|think|connect|reach|sustain|design|innovate|control|judges)\b/i;

/** Inspire стоит отдельно от остальных: за него очков вчетверо больше. */
const INSPIRE_AWARD = /\binspire\b/i;

/** Приближение функции ошибок Абрамовица--Стегана, 7.1.26. */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const value =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * value;
}

/**
 * Обратная функция ошибок.
 *
 * Начальное приближение Виницки, затем два шага Ньютона по `erf`: формула
 * 4.1.1 стоит под потолком, и ошибка в сотую долю меняет целое очко у
 * команды, оказавшейся у самой границы.
 */
function invErf(x: number): number {
  if (x <= -1) return Number.NEGATIVE_INFINITY;
  if (x >= 1) return Number.POSITIVE_INFINITY;
  if (x === 0) return 0;

  const a = 0.147;
  const log = Math.log(1 - x * x);
  const first = 2 / (Math.PI * a) + log / 2;
  let y = Math.sign(x) * Math.sqrt(Math.sqrt(first * first - log / a) - first);

  for (let step = 0; step < 2; step += 1) {
    const error = erf(y) - x;
    y -= error / ((2 / Math.sqrt(Math.PI)) * Math.exp(-y * y));
  }

  return y;
}

/**
 * Очки за квалификацию по формуле 4.1.1.
 *
 *     ceil( InvERF((N - 2R + 2) / (aN)) * (7 / InvERF(1/a)) + 9 )
 *
 * где `R` -- место в квалификации, `N` -- сколько команд в ней играло.
 * Распределение получается колоколом: у большинства середина, крайние
 * значения достаются немногим. На примере мануала (таблица 4-3, турнир на
 * 28 команд) формула даёт ровно его числа: 16, 15, 14, 14 сверху и 6, 5, 5,
 * 4 снизу.
 */
export function qualificationPoints(rank: number, field: number): number {
  if (field <= 1) return QUAL_MAX;

  const ratio = (field - 2 * rank + 2) / (ALPHA * field);
  const scale = 7 / invErf(1 / ALPHA);
  const points = Math.ceil(invErf(ratio) * scale + 9);

  return Math.min(QUAL_MAX, Math.max(QUAL_MIN, points));
}

export interface AdvancePointsRow {
  teamNumber: number;
  /** Место в квалификации -- из него и считаются очки за неё. */
  qualRank: number | null;
  qual: number;
  /** Null, когда команду не выбрали в альянс: это не ноль, а «не было». */
  alliance: number | null;
  playoff: number;
  award: number;
  total: number;
}

/**
 * Место альянса в плей-офф.
 *
 * Считается по тому, когда альянс выбыл: кто играл в последнем матче, тот
 * дошёл дальше всех. Это работает и для двойного выбывания, и для простой
 * сетки, и не зависит от того, назвал ли провайдер раунды.
 */
function playoffPlaces(
  alliances: AllianceSelectionRow[],
  matches: MatchRecord[],
): Map<number, number> {
  const played = matches
    .filter((match) => match.level !== 'qualification' && match.played)
    .sort((a, b) => a.matchNumber - b.matchNumber);

  if (played.length === 0) return new Map();

  const rosters = alliances.map((alliance) => ({
    seed: alliance.number,
    roster: new Set(
      [alliance.captain, ...alliance.picks, alliance.backup].filter(
        (value): value is number => typeof value === 'number',
      ),
    ),
  }));

  /** Последний матч альянса и то, выиграл ли он его. */
  const last = new Map<number, { index: number; won: boolean }>();

  played.forEach((match, index) => {
    for (const entry of rosters) {
      const red = match.participants.some((p) => p.alliance === 'red' && entry.roster.has(p.teamNumber));
      const blue = match.participants.some((p) => p.alliance === 'blue' && entry.roster.has(p.teamNumber));
      if (red === blue) continue;

      const side = red ? 'red' : 'blue';
      const ours = match[side].total;
      const theirs = match[side === 'red' ? 'blue' : 'red'].total;
      last.set(entry.seed, {
        index,
        won: typeof ours === 'number' && typeof theirs === 'number' && ours > theirs,
      });
    }
  });

  const places = new Map<number, number>();
  [...last.entries()]
    // Выбыл позже -- дошёл дальше. В последнем матче победитель впереди
    // проигравшего: это финал, и места в нём первое и второе.
    .sort((a, b) => b[1].index - a[1].index || Number(b[1].won) - Number(a[1].won))
    .forEach(([seed], index) => places.set(seed, index + 1));

  return places;
}

/**
 * Очки за альянс: двадцать один минус номер в очереди выбора.
 *
 * Мануал (таблица 4-1) задаёт два числа, и они совпадают: капитан получает
 * «21 минус номер альянса», приглашённый -- «21 минус номер приглашения».
 * Раздел 4.1.2 говорит об этом прямо: принявший приглашение третьего
 * альянса получает столько же, сколько сам третий альянс.
 *
 * Номера приглашений и номера альянсов идут один в один, потому что круг
 * выбора в FTC один: по 13.7.1 каждый капитан зовёт к себе ровно одну
 * команду. Прежний код раскладывал приглашения «змейкой» на два круга --
 * правила такого круга не знают, и на живых турнирах эта ветка никогда не
 * срабатывала.
 *
 * Запасной робот в очереди выбора не стоит, и очков за альянс у него нет.
 */
function alliancePoints(alliances: AllianceSelectionRow[]): Map<number, number> {
  const points = new Map<number, number>();

  for (const alliance of alliances) {
    const value = Math.max(0, ALLIANCE_BASE - alliance.number);

    for (const team of [alliance.captain, ...alliance.picks]) {
      if (typeof team === 'number') points.set(team, value);
    }
  }

  return points;
}

export function advancePoints({
  awards,
  alliances,
  matches,
  ranking,
  finalWinners,
}: {
  awards: AwardRow[];
  alliances: AllianceSelectionRow[];
  matches: MatchRecord[];
  /** Команды турнира с местом в квалификации и средним счётом за матч. */
  ranking: { teamNumber: number; rank: number | null; avgScore?: number | null }[];
  /** For a division: who won the final of the whole championship. */
  finalWinners?: Set<number>;
}): AdvancePointsRow[] {
  const ranked = ranking.filter((row) => row.rank !== null);
  const field = ranked.length;

  const places = playoffPlaces(alliances, matches);
  const fromAlliance = alliancePoints(alliances);

  const seedOf = new Map<number, number>();
  for (const alliance of alliances) {
    for (const team of [alliance.captain, ...alliance.picks, alliance.backup]) {
      if (typeof team === 'number' && !seedOf.has(team)) seedOf.set(team, alliance.number);
    }
  }

  const awardPoints = new Map<number, number>();
  for (const award of awards) {
    // Награда без команды -- она просто не вручалась; с человеком -- не командная.
    if (typeof award.teamNumber !== 'number' || award.person) continue;
    if (!SCORED_AWARDS.test(award.name)) continue;

    const table = INSPIRE_AWARD.test(award.name) ? INSPIRE_POINTS : AWARD_POINTS;
    const points = table[award.series - 1];
    if (typeof points !== 'number') continue;

    awardPoints.set(award.teamNumber, (awardPoints.get(award.teamNumber) ?? 0) + points);
  }

  const average = new Map(ranking.map((row) => [row.teamNumber, row.avgScore ?? null]));

  return (
    ranked
      .map((row) => {
        const qual = qualificationPoints(row.rank ?? field, field);

        const seed = seedOf.get(row.teamNumber) ?? null;
        const own = seed !== null ? places.get(seed) ?? null : null;
        // Only the final gives first and second place; everybody else in a division stands one place lower.
        const place = own === null || !finalWinners ? own : finalWinners.has(row.teamNumber) ? 1 : own + 1;

        const alliance = fromAlliance.get(row.teamNumber) ?? null;
        const playoff = place !== null ? PLAYOFF_BY_PLACE[place - 1] ?? 0 : 0;
        const award = awardPoints.get(row.teamNumber) ?? 0;

        return {
          teamNumber: row.teamNumber,
          qualRank: row.rank,
          qual,
          alliance,
          playoff,
          award,
          total: qual + (alliance ?? 0) + playoff + award,
        };
      })
      /**
       * Порядок и разрешение ничьих -- таблица 4-2 мануала: сумма, затем
       * очки за награды, за плей-офф, за альянс, за квалификацию и средний
       * счёт за матч. Последним -- номер команды: мануал на этом месте
       * бросает жребий, а жребий, меняющийся при каждой перерисовке
       * страницы, хуже устойчивого порядка.
       */
      .sort(
        (a, b) =>
          b.total - a.total ||
          b.award - a.award ||
          b.playoff - a.playoff ||
          (b.alliance ?? 0) - (a.alliance ?? 0) ||
          b.qual - a.qual ||
          (average.get(b.teamNumber) ?? 0) - (average.get(a.teamNumber) ?? 0) ||
          a.teamNumber - b.teamNumber,
      )
  );
}

type PointsPage = {
  awards: AwardRow[];
  alliances: AllianceSelectionRow[];
  matches: MatchRecord[];
  teams: { teamNumber: number; rank: number | null; avgScore: number | null }[];
};

/**
 * One event, or every division of one championship as a single list.
 * shortcut: checked against FIRST's reports for two divisions, check again when a championship has more.
 */
export function eventPoints(pages: PointsPage[], parent?: PointsPage | null): AdvancePointsRow[] {
  const won = pages.length > 1 && parent ? parent.awards.filter((award) => /^Winning Alliance/.test(award.name)).map((award) => award.teamNumber) : [];
  const finalWinners = won.length ? new Set(won) : undefined;
  const average = new Map(pages.flatMap((page) => page.teams.map((team) => [team.teamNumber, team.avgScore ?? 0] as const)));
  return pages
    .flatMap((page) => advancePoints({ awards: page.awards, alliances: page.alliances, matches: page.matches, ranking: page.teams, finalWinners }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.award - a.award ||
        b.playoff - a.playoff ||
        (b.alliance ?? 0) - (a.alliance ?? 0) ||
        b.qual - a.qual ||
        (average.get(b.teamNumber) ?? 0) - (average.get(a.teamNumber) ?? 0) ||
        a.teamNumber - b.teamNumber,
    );
}
