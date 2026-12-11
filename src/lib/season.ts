/**
 * Season-agnostic score normalization.
 *
 * FTC renames every scoring element each year -- DECODE (season 2025) scores
 * `autoArtifactPoints` / `dcBasePoints`, the 2026 game scores `autoHivePoints`
 * / `dcParkPoints`. Rather than hard-coding a table per game, we normalize on
 * the three keys FTC Scout keeps stable across seasons (`autoPoints`,
 * `dcPoints`, `totalPoints`) and discover the endgame contribution from the
 * driver-controlled keys by name. A new game year therefore needs no code
 * change: at worst the endgame split falls back to zero while auto, teleop and
 * total stay exact.
 */

export type StatBlob = Record<string, unknown>;

/** Driver-controlled elements that are scored at the end of a match. */
const ENDGAME_PATTERN = /(park|ascent|ascend|endgame|hang|climb|level|base)/i;

/** Per-robot or recombined duplicates of an aggregate key. */
const DUPLICATE_SUFFIX = /(individual|combined|\d)$/i;

export function num(blob: StatBlob | null | undefined, key: string): number | null {
  if (!blob) return null;
  const value = blob[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Sum the driver-controlled endgame keys in a stat blob, skipping per-robot
 * duplicates so an aggregate is never counted twice.
 */
export function endgameFrom(blob: StatBlob | null | undefined): number | null {
  if (!blob) return null;
  let total = 0;
  let matched = false;

  for (const [key, value] of Object.entries(blob)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    if (!key.startsWith('dc')) continue;
    if (!ENDGAME_PATTERN.test(key)) continue;
    if (DUPLICATE_SUFFIX.test(key)) continue;
    total += value;
    matched = true;
  }

  return matched ? total : null;
}

export interface NormalizedSplit {
  total: number | null;
  totalNoPenalty: number | null;
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  penalty: number | null;
}

/**
 * Collapse a provider score blob into auto / teleop / endgame / penalty.
 * `teleop` excludes the endgame share so the three parts sum to the total.
 */
export function normalizeSplit(blob: StatBlob | null | undefined): NormalizedSplit {
  if (!blob) {
    return { total: null, totalNoPenalty: null, auto: null, teleop: null, endgame: null, penalty: null };
  }

  const auto = num(blob, 'autoPoints');
  const dc = num(blob, 'dcPoints');
  const endgame = endgameFrom(blob);
  const teleop = dc === null ? null : dc - (endgame ?? 0);

  const total = num(blob, 'totalPoints');
  const totalNoPenalty = num(blob, 'totalPointsNp');

  /**
   * Штрафные -- те, что альянс ПОЛУЧИЛ, а не те, что он раздал.
   *
   * Раньше здесь стоял `penaltyPointsCommitted`, и число уезжало на чужую
   * сторону. Мировой рекорд 289 (Thailand Championship) показывался с
   * пометкой «+20 за фолы соперника», хотя 289 -- это 51 + 228 + 10 без
   * единого штрафного очка: фолили как раз красные, и 20 очков ушли синим,
   * у которых 189 заработано и 209 на табло.
   *
   * Разница табло и заработанного и есть полученное за чужие фолы -- так
   * строка штрафов больше не может разойтись с итогом в той же таблице.
   */
  const penalty = total === null || totalNoPenalty === null ? null : total - totalNoPenalty;

  return {
    total,
    totalNoPenalty,
    auto,
    teleop,
    endgame,
    penalty,
  };
}

/**
 * Ranking points earned by one alliance in one match, read from whichever
 * boolean `*Rp` flags the current game defines, plus the win bonus. FTC has
 * awarded 3 RP for a win / 1 for a tie since 2024, with bonus RP per objective.
 */
export function rankingPointsFor(
  blob: StatBlob | null | undefined,
  outcome: 'win' | 'loss' | 'tie' | 'unplayed',
): number | null {
  if (!blob || outcome === 'unplayed') return null;

  let bonus = 0;
  let sawFlag = false;
  for (const [key, value] of Object.entries(blob)) {
    if (!/Rp$/.test(key)) continue;
    sawFlag = true;
    if (value === true) bonus += 1;
    else if (typeof value === 'number' && Number.isFinite(value)) bonus += value;
  }

  const base = outcome === 'win' ? 3 : outcome === 'tie' ? 1 : 0;
  return sawFlag || base ? base + bonus : null;
}

/** Population standard deviation of a scoring key, from FTC Scout's `dev` blob. */
export function deviationOf(dev: StatBlob | null | undefined): number | null {
  return num(dev, 'totalPoints') ?? num(dev, 'totalPointsNp');
}

/**
 * Consistency on 0-1 from mean and standard deviation: 1 means a team puts up
 * the same score every match, 0 means its output is as volatile as its average.
 */
export function reliabilityFrom(avg: number | null, deviation: number | null): number | null {
  if (avg === null || avg <= 0 || deviation === null) return null;
  const coefficientOfVariation = deviation / avg;
  return Math.max(0, Math.min(1, 1 - coefficientOfVariation));
}
