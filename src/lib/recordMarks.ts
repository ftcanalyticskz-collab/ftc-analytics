
/**
 * Which matches of an event hold a season record.
 *
 * An event's match list is a flat table, and the one match in it that set a
 * world record looks like every other row. The record pages know the match; the
 * event page is where someone is actually looking when it matters, so the mark
 * belongs there too.
 *
 * Only facts the provider publishes are marked: the season's highest match
 * score with and without penalties, and the best autonomous, driver-controlled
 * and endgame scores. Nothing is inferred.
 */

/**
 * `event` -- лучший счёт этого турнира, а не сезона.
 *
 * Мировой рекорд ставят раз в год и не здесь, а свой потолок есть у каждого
 * турнира, и именно его ищут в списке матчей: «а где те самые 208?»
 */
export type RecordMarkKind = 'np' | 'scoreboard' | 'auto' | 'tele' | 'endgame' | 'event';

export interface RecordMark {
  kind: RecordMarkKind;
  /** The alliance that set it, when the provider names one. */
  alliance: 'red' | 'blue' | null;
}

/**
 * Keyed as `level:series:matchNumber`, the same identity the event's own match
 * list is built with. The match number alone will not do: every elimination
 * match reports number 1, so keying by it put a bracket record on the first
 * qualification match.
 */
export type EventRecordMarks = Map<string, RecordMark[]>;

const EMPTY: EventRecordMarks = new Map();

function levelOf(tournamentLevel: string | null): string {
  const value = (tournamentLevel ?? '').toLowerCase();
  if (value.startsWith('qual')) return 'qualification';
  if (value.startsWith('prac')) return 'practice';
  if (value.includes('final')) return 'final';
  return 'playoff';
}

/** The key a match record would have, mirroring how the match list builds it. */
export function markKey(level: string, series: number, matchNumber: number): string {
  return `${level}:${series}:${matchNumber}`;
}

function keyOfRecord(tournamentLevel: string | null, series: number, matchNum: number): string {
  const level = levelOf(tournamentLevel);
  // A bracket match is numbered by its series, exactly as the match list does.
  const number = level === 'qualification' || level === 'practice' || series === 0 ? matchNum : series;
  return markKey(level, series, number);
}

/**
 * Рекорды сезона сейчас не помечаются.
 *
 * Раньше список рекордов сезона приходил готовым со стороннего сайта. Теперь
 * источник только официальный, а FIRST рекордов сезона не публикует: их
 * пришлось бы считать, пройдя все турниры сезона и сложив их результаты.
 * Это отдельная работа -- ночной пересчёт в свою базу, -- и пока она не
 * сделана, сайт не помечает ничего, вместо того чтобы брать пометку со
 * стороны.
 *
 * Лучший счёт самого турнира помечается по-прежнему: он считается из его же
 * официальных результатов -- см. `withEventBest`.
 */

/**
 * Добавить пометку лучшего счёта турнира.
 *
 * Новой картой, а не правкой старой: та пришла из кэша сезона и одна на
 * все турниры -- дописать в неё значило бы испортить её для следующего
 * зашедшего, и с каждым заходом пометок становилось бы больше.
 */
export function withEventBest(
  marks: EventRecordMarks,
  match: { level: string; series: number; matchNumber: number } | null | undefined,
): EventRecordMarks {
  if (!match) return marks;

  const key = markKey(match.level, match.series, match.matchNumber);
  const next: EventRecordMarks = new Map(marks);
  next.set(key, [...(next.get(key) ?? []), { kind: 'event', alliance: null }]);
  return next;
}

/** The record marks for one event, empty when it holds none. */
export async function getEventRecordMarks(_season: number, _code: string): Promise<EventRecordMarks> {
  return EMPTY;
}
