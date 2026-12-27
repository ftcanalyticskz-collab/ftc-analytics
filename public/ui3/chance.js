/* One formula for the server's forecast (src/lib/forecast.ts) and the match simulator in the browser. */

/*
 * The spread numbers were fitted on September to November 2026 and tested on
 * 8,918 December matches they had not seen, teams starting from their last
 * season: 76.3% of winners named, and a stated 75% came true 76% of the time.
 */
export const spread = (sum, fewest) => (10 + 0.1 * sum) * (1 + 0.5 / (1 + fewest));

/** Normal distribution, Abramowitz and Stegun 26.2.17. */
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/** Whole percent, 1 to 99; null when one of the teams has not played yet. */
export function redChance(red, blue) {
  const all = [...red, ...blue];
  if (!red.length || !blue.length || all.some((x) => !x)) return null;
  const sum = (side) => side.reduce((a, x) => a + x[0], 0);
  const r = sum(red), b = sum(blue);
  const share = normal((r - b) / spread(Math.max(r + b, 0), Math.min(...all.map((x) => x[1]))));
  return Math.min(99, Math.max(1, Math.round(share * 100)));
}
