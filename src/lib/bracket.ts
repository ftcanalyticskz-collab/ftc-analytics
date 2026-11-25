import type { AllianceSelectionRow, MatchRecord } from './types';

/**
 * Сетка плей-офф, собранная из того, что действительно известно.
 *
 * В расписании матч плей-офф -- это четыре номера команд и счёт. Какой это
 * альянс по посеву, кто кого выбрал и откуда альянс пришёл в этот матч, там
 * не написано. Номера посева есть только у FIRST (`/alliances`), и без ключа
 * к их API сетку рисовать не из чего -- тогда эта функция возвращает null, и
 * вкладка не появляется. Пустая сетка честнее придуманной.
 *
 * Раунд не берётся из шаблона турнира, а выводится из самих результатов: в
 * двойном выбывании альянс без поражений играет в верхней сетке, с одним
 * поражением -- в нижней, а матч, где сходятся альянс без поражения и альянс
 * с поражением, -- это финал. Поэтому сетка одинаково верна и для четырёх
 * альянсов, и для восьми, и не ломается, если организаторы сыграли свой
 * вариант.
 */
export type BracketRound = 'winners' | 'losers' | 'final';

export interface BracketSlot {
  /** Номер посева, если альянс удалось опознать. */
  alliance: number | null;
  teams: number[];
  score: number | null;
  won: boolean;
  /** Матч, из которого альянс сюда пришёл, и чем тот кончился. */
  from: { series: number; won: boolean } | null;
}

export interface BracketMatch {
  key: string;
  label: string;
  series: number;
  round: BracketRound;
  played: boolean;
  red: BracketSlot;
  blue: BracketSlot;
}

export interface Bracket {
  matches: BracketMatch[];
  /** Сколько альянсов участвовало -- для подписи над сеткой. */
  allianceCount: number;
}

/** Номер альянса для каждой команды: капитан, выборы и запасная. */
function allianceByTeam(alliances: AllianceSelectionRow[]): Map<number, number> {
  const map = new Map<number, number>();

  for (const row of alliances) {
    for (const team of [row.captain, ...row.picks, row.backup]) {
      if (typeof team === 'number') map.set(team, row.number);
    }
  }

  return map;
}

/**
 * Какой альянс вышел на эту сторону поля.
 *
 * Берётся самый частый номер среди команд стороны, а не номер первой: если
 * одну команду заменили запасной из другого альянса, большинство всё равно
 * укажет правильный альянс.
 */
function sideAlliance(teams: number[], byTeam: Map<number, number>): number | null {
  const votes = new Map<number, number>();

  for (const team of teams) {
    const number = byTeam.get(team);
    if (number === undefined) continue;
    votes.set(number, (votes.get(number) ?? 0) + 1);
  }

  let best: number | null = null;
  let bestCount = 0;
  for (const [number, count] of votes) {
    if (count > bestCount) {
      best = number;
      bestCount = count;
    }
  }

  return best;
}

export function buildBracket(
  matches: MatchRecord[],
  alliances: AllianceSelectionRow[],
): Bracket | null {
  if (alliances.length === 0) return null;

  const playoff = matches
    .filter((match) => match.level !== 'qualification' && match.level !== 'practice')
    .sort((a, b) => a.series - b.series || a.matchNumber - b.matchNumber);

  if (playoff.length === 0) return null;

  const byTeam = allianceByTeam(alliances);

  /** Сколько поражений у альянса к этому моменту, и в каком матче он играл. */
  const losses = new Map<number, number>();
  const last = new Map<number, { series: number; won: boolean }>();

  /**
   * Пара альянсов, дошедшая до финала.
   *
   * Финал играется до двух побед, и ко второму матчу у обоих альянсов уже по
   * поражению -- по одному счёту поражений он неотличим от нижней сетки.
   * Поэтому повтор финальной пары остаётся финалом.
   */
  let finalPair: string | null = null;
  const pairKey = (a: number | null, b: number | null) =>
    a === null || b === null ? null : [a, b].sort((x, y) => x - y).join('-');

  const result: BracketMatch[] = [];

  for (const match of playoff) {
    const redTeams = match.participants.filter((p) => p.alliance === 'red').map((p) => p.teamNumber);
    const blueTeams = match.participants.filter((p) => p.alliance === 'blue').map((p) => p.teamNumber);

    const redAlliance = sideAlliance(redTeams, byTeam);
    const blueAlliance = sideAlliance(blueTeams, byTeam);

    const redScore = match.red.total;
    const blueScore = match.blue.total;
    const decided = match.played && redScore !== null && blueScore !== null && redScore !== blueScore;
    const redWon = decided && (redScore ?? 0) > (blueScore ?? 0);
    const blueWon = decided && (blueScore ?? 0) > (redScore ?? 0);

    const redLosses = redAlliance === null ? 0 : losses.get(redAlliance) ?? 0;
    const blueLosses = blueAlliance === null ? 0 : losses.get(blueAlliance) ?? 0;

    const pair = pairKey(redAlliance, blueAlliance);
    const round: BracketRound =
      finalPair !== null && pair === finalPair
        ? 'final'
        : redLosses === 0 && blueLosses === 0
          ? 'winners'
          : redLosses > 0 && blueLosses > 0
            ? 'losers'
            : 'final';

    if (round === 'final' && finalPair === null) finalPair = pair;

    result.push({
      key: match.key,
      label: match.label,
      series: match.series,
      round,
      played: match.played,
      red: {
        alliance: redAlliance,
        teams: redTeams,
        score: redScore,
        won: redWon,
        from: redAlliance === null ? null : last.get(redAlliance) ?? null,
      },
      blue: {
        alliance: blueAlliance,
        teams: blueTeams,
        score: blueScore,
        won: blueWon,
        from: blueAlliance === null ? null : last.get(blueAlliance) ?? null,
      },
    });

    // Поражения считаются после матча: иначе матч сам себя отправил бы в
    // нижнюю сетку.
    if (decided) {
      if (redAlliance !== null) {
        last.set(redAlliance, { series: match.series, won: redWon });
        if (!redWon) losses.set(redAlliance, redLosses + 1);
      }
      if (blueAlliance !== null) {
        last.set(blueAlliance, { series: match.series, won: blueWon });
        if (!blueWon) losses.set(blueAlliance, blueLosses + 1);
      }
    }
  }

  return { matches: result, allianceCount: alliances.length };
}
