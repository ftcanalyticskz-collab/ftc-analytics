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
  /^(season|matchId|totalPoints|totalPointsNp|autoPoints|dcPoints|majorsCommitted|minorsCommitted|majorsByOpp|minorsByOpp|penaltyPointsCommitted|penaltyPointsByOpp)$/;
const PER_ROBOT = /(Individual|[A-Za-z]\d)$/;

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
const RP_FLAG = /Rp$/;

function usable(key: string): boolean {
  return !SKIP.test(key) && !PER_ROBOT.test(key) && !RP_FLAG.test(key);
}

/** Задачи на бонусные RP и то, выполнил ли их каждый альянс. */
export function rpFlags(
  red: Record<string, ScoreValue> | null,
  blue: Record<string, ScoreValue> | null,
): { key: string; label: string; red: boolean; blue: boolean }[] {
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

  return keys.map((key) => ({
    key,
    label: humanise(key.replace(RP_FLAG, '')),
    red: red?.[key] === true,
    blue: blue?.[key] === true,
  }));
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

  return [...rows.values()].filter(
    (row) => row.redAuto !== null || row.redTele !== null || row.blueAuto !== null || row.blueTele !== null,
  );
}
