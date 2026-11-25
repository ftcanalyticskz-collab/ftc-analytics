/**
 * Which week of the season an event falls in.
 *
 * Competition weeks are how people actually place an event in the year -- "the
 * week 6 qualifier" means something that a date does not -- but they are not in
 * the data. They are counted from the day the season's competition calendar
 * starts, and that day is published by FIRST rather than derivable from the
 * events themselves: the earliest 2026 event worldwide is 29 August, a full two
 * weeks before the season's own week zero, so counting from the first event put
 * every badge two weeks out.
 *
 * The season opens on the second Sunday of September, every year, so the anchor
 * is computed rather than stored.
 */

const DAY = 86_400_000;

/**
 * The day a season's week zero begins: the second Sunday of September.
 *
 * Every FTC season opens in the middle of September, on that Sunday, so this is
 * a rule rather than a list -- which matters, because a list would cover the
 * seasons someone thought to fill in and silently drop the badge everywhere
 * else.
 *
 * Checked two ways. It returns 13 September for 2026-27, which reproduces all
 * five independently published week numbers for that season exactly (13 Sep as
 * W0, 24 Sep as W2, 24 Oct as W6, 31 Oct as W7, 7 Nov as W8). And run against
 * every event of six seasons it puts the median event in week 12 to 17 with
 * under one percent falling before the anchor -- except 2025-26, where eight
 * percent do, those being pre-season events that belong in week zero anyway.
 */
export function seasonWeekAnchor(season: number): Date {
  // Month 8 is September. getUTCDay() is 0 on Sunday, so this walks forward to
  // the first Sunday and then a week past it.
  const first = new Date(Date.UTC(season, 8, 1));
  const firstSunday = 1 + ((7 - first.getUTCDay()) % 7);
  return new Date(Date.UTC(season, 8, firstSunday + 7));
}

/**
 * The week number for a date, or null when there is no date to place.
 *
 * Weeks are counted to the nearest whole week rather than rounded down: an
 * event is "in" the week it sits closest to, which is how the published
 * numbering behaves -- 24 September is eleven days after week zero and is
 * called week 2, not week 1.
 *
 * Anything before the anchor is week zero. A handful of events each season run
 * before the calendar formally opens, and "W-2" reads as a bug; week zero is
 * already the name for the part of the season that precedes week one.
 */
export function weekOf(season: number, start: string | null | undefined): number | null {
  if (!start) return null;

  const at = Date.parse(`${start}T00:00:00Z`);
  if (Number.isNaN(at)) return null;

  return Math.max(0, Math.round((at - seasonWeekAnchor(season).getTime()) / (7 * DAY)));
}

/**
 * The week a post published on this date belongs to.
 *
 * `weekOf` places an event, and rounds to the nearest week because an event
 * sits on one day. A weekly post is not a day but the Monday-to-Sunday block
 * it goes out in, and the two disagree at the start of a week: Monday is ten
 * and a bit weeks past the anchor, so `weekOf` calls it week 10 while the
 * week that opens that Monday is week 11. Counting the week by the Sunday it
 * ends on removes the rounding entirely -- that Sunday is a whole number of
 * weeks from the anchor by construction.
 */
export function weekNow(season: number, now: Date = new Date()): number | null {
  // getUTCDay() is 0 on Sunday; the week here runs Monday to Sunday.
  const ahead = (7 - now.getUTCDay()) % 7;
  const sunday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ahead),
  );
  return weekOf(season, sunday.toISOString().slice(0, 10));
}
