export type ScoreValue = number | boolean | null;

/**
 * One scoring line of a match, split by phase.
 *
 * The provider publishes a flat bag of fields per alliance -- `autoHivePoints`,
 * `dcHivePoints`, `tips` -- which reads as two unrelated lists. The same thing
 * scored in autonomous and in driver control belongs on one line with two
 * columns, which is how a scoring table is read at a competition.
 *
 * Nothing here is specific to one game: the phase comes from the field's own
 * prefix, so a new season's fields group themselves.
 */
export interface PhaseScoreRow {
  key: string;
  label: string;
  /** False when the field has no phase of its own (a whole-match figure). */
  phased: boolean;
  redAuto: ScoreValue;
  redTele: ScoreValue;
  blueAuto: ScoreValue;
  blueTele: ScoreValue;
}

/**
 * Fields that do not belong in a scoring breakdown.
 *
 * `season` and `matchId` are identifiers that happen to be numbers; the totals
 * and penalties already have rows of their own above the breakdown; and a field
 * ending in a robot number is one half of the combined figure on the next line,
 * so showing both says the same thing three times.
 */
const SKIP =
  /^(season|matchId|team|totalPoints|totalPointsNp|preFoulTotal|autoPoints|dcPoints|teleopPoints|majorsCommitted|minorsCommitted|majorsByOpp|minorsByOpp|penaltyPointsCommitted|penaltyPointsByOpp|foulPointsCommitted|foulPointsByOpp)$/;
const PER_ROBOT = /(Individual|[A-Za-z]\d)$/;
/**
 * `robot1Leave`, `autoRobot2Park` -- половинки общей графы, которая стоит
 * строкой ниже. Цифра здесь в середине имени, и прошлое правило её не ловило:
 * в таблице выходило по три строки об одном и том же.
 */
const ROBOT_HALF = /^(auto|dc|teleop)?[Rr]obot\d/;

/** `autoHivePoints` -> `Auto hive`, `dcGardenPoints` -> `Driver garden`. */
export function humanise(key: string): string {
  const label = key
    .replace(/Points$/, '')
    .replace(/^auto/, 'auto ')
    .replace(/^dc/, 'driver ')
    .replace(/([A-Z])/g, ' $1')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  return label.charAt(0).toUpperCase() + label.slice(1);
}

function phaseOf(key: string): { phase: 'auto' | 'tele' | 'none'; base: string } {
  if (/^auto[A-Z]/.test(key)) return { phase: 'auto', base: lower(key.slice(4)) };
  if (/^dc[A-Z]/.test(key)) return { phase: 'tele', base: lower(key.slice(2)) };
  if (/^teleop[A-Z]/.test(key)) return { phase: 'tele', base: lower(key.slice(6)) };
  return { phase: 'none', base: key };
}

function lower(key: string): string {
  return key.charAt(0).toLowerCase() + key.slice(1);
}

/**
 * Флаги бонусных очков рейтинга: `swarmRp`, `pollinator1Rp`.
 *
 * Это не очки и не строки счёта -- это задачи, которые альянс выполнил
 * или нет. В таблице счёта они стояли тремя строками с галочками среди чисел;
 * отдельной строкой значков они читаются с одного взгляда.
 */
const RP_FLAG = /R[Pp]$/;

function usable(key: string): boolean {
  return !SKIP.test(key) && !PER_ROBOT.test(key) && !ROBOT_HALF.test(key) && !RP_FLAG.test(key);
}

/** Одно очко рейтинга: за что оно и кто его взял. */
export interface RpFlag {
  key: string;
  label: string;
  /** Сколько RP даёт эта задача: победа -- три, бонусная -- одно. */
  points: number;
  red: boolean;
  blue: boolean;
}

/**
 * Все очки рейтинга матча, а не только бонусные.
 *
 * Победа -- это три RP из шести возможных, и без неё полоска говорила
 * «0/3 RP» тому, кто выиграл: альянс в примере взял 45 против 36 и три очка
 * рейтинга, а сайт показывал ноль. Победа приходит не из разбора счёта --
 * провайдер её там не публикует, -- поэтому итоги передаются отдельно.
 */
export function rpFlags(
  red: Record<string, ScoreValue> | null,
  blue: Record<string, ScoreValue> | null,
  redTotal?: number | null,
  blueTotal?: number | null,
): RpFlag[] {
  /**
   * Цифра в имени здесь не номер робота.
   *
   * В строках счёта `...R1`/`...R2` -- это половинки общего числа, и их
   * прячут. А `pollinator1Rp` и `pollinator2Rp` -- две разные задачи игры, и прятать
   * вторую значило бы потерять бонусное очко из виду.
   */
  const keys = [...new Set([...Object.keys(red ?? {}), ...Object.keys(blue ?? {})])].filter((key) =>
    RP_FLAG.test(key),
  );

  const bonus: RpFlag[] = keys.map((key) => ({
    key,
    label: humanise(key.replace(RP_FLAG, '')),
    points: 1,
    red: red?.[key] === true,
    blue: blue?.[key] === true,
  }));

  /**
   * Несыгранный матч победы ещё не раздал.
   *
   * Итоги у него нули или их нет вовсе, и «ничья» на нерасписанном матче
   * читалась бы как результат.
   */
  if (typeof redTotal !== 'number' || typeof blueTotal !== 'number') return bonus;

  const tie = redTotal === blueTotal;
  const outcome: RpFlag = tie
    ? { key: 'tieRp', label: 'Tie', points: 1, red: true, blue: true }
    : {
        key: 'winRp',
        label: 'Win',
        points: 3,
        red: redTotal > blueTotal,
        blue: blueTotal > redTotal,
      };

  // Победа впереди: это самое крупное очко матча и первое, что ищут глазами.
  return [outcome, ...bonus];
}

/** The flat row list: every published field, one per line. */
export function detailRows(
  red: Record<string, ScoreValue> | null,
  blue: Record<string, ScoreValue> | null,
): { key: string; label: string; red: ScoreValue; blue: ScoreValue }[] {
  const keys = [...new Set([...Object.keys(red ?? {}), ...Object.keys(blue ?? {})])];

  return keys
    .filter(usable)
    .map((key) => ({ key, label: humanise(key), red: red?.[key] ?? null, blue: blue?.[key] ?? null }))
    .filter((row) => row.red !== null || row.blue !== null);
}

/** The same fields, with the autonomous and driver-controlled halves paired. */
export function phaseRows(
  red: Record<string, ScoreValue> | null,
  blue: Record<string, ScoreValue> | null,
): PhaseScoreRow[] {
  const keys = [...new Set([...Object.keys(red ?? {}), ...Object.keys(blue ?? {})])].filter(usable);

  const rows = new Map<string, PhaseScoreRow>();

  for (const key of keys) {
    const { phase, base } = phaseOf(key);
    const row = rows.get(base) ?? {
      key: base,
      label: humanise(base),
      phased: phase !== 'none',
      redAuto: null,
      redTele: null,
      blueAuto: null,
      blueTele: null,
    };

    // A base that appears with a prefix anywhere is a phased line, even if only
    // one of the two phases scores it.
    if (phase !== 'none') row.phased = true;

    const redValue = red?.[key] ?? null;
    const blueValue = blue?.[key] ?? null;

    if (phase === 'tele') {
      row.redTele = redValue;
      row.blueTele = blueValue;
    } else {
      row.redAuto = redValue;
      row.blueAuto = blueValue;
    }

    rows.set(base, row);
  }

  /**
   * Строка, где у обоих альянсов по нулю, ничего не рассказывает о матче:
   * задача была, её не выполнил никто. Таких строк в игре больше половины, и
   * из-за них настоящее начисление приходится выискивать глазами.
   */
  const scored = (value: ScoreValue) => value === true || (typeof value === 'number' && value !== 0);

  /**
   * Порядок строк -- по весу, а не такой, каким поля лежат в ответе FTC.
   *
   * Сверху то, где набрано больше всего очков: именно этим матч и выигран.
   * Ниже -- задачи без очков (галочки), в самом низу фолы: они не начисление,
   * а вычет, и в сводке над таблицей для них есть своя строка.
   */
  const weight = (row: PhaseScoreRow): number =>
    [row.redAuto, row.redTele, row.blueAuto, row.blueTele].reduce<number>(
      (sum, value) => sum + (typeof value === 'number' ? value : 0),
      0,
    );
  const penalty = (row: PhaseScoreRow): boolean => /foul|penalt/i.test(row.key);

  return [...rows.values()]
    .filter((row) => scored(row.redAuto) || scored(row.redTele) || scored(row.blueAuto) || scored(row.blueTele))
    .sort(
      (a, b) =>
        Number(penalty(a)) - Number(penalty(b)) || weight(b) - weight(a) || a.label.localeCompare(b.label),
    );
}
