/**
 * Tab definitions, kept in a plain module.
 *
 * Imported by both server pages and the client tab strip, so it must not live
 * in a `'use client'` file: exports crossing that boundary become client
 * references, and a function would arrive on the server as a proxy.
 */

export type TabIconName =
  | 'calendar'
  | 'clock'
  | 'trophy'
  | 'calendarDays'
  | 'flag'
  | 'bars'
  | 'bracket'
  | 'crystal'
  | 'sliders'
  | 'scales'
  | 'bulb'
  | 'search'
  | 'rise'
  | 'bolt';

export interface TabSpec {
  id: string;
  label: string;
  /** Hidden entirely when false -- used to drop empty sections on upcoming events. */
  available?: boolean;
  /**
   * Скрыта на телефоне, но остаётся на широком экране.
   *
   * Для вкладок, на которые ведёт что-то ещё: «Все турниры» подписана
   * ссылкой в заголовке списка под рядом, и в самом ряду на телефоне она
   * только мешала -- из-за неё остальные четыре не помещались в строку.
   */
  wideOnly?: boolean;
  count?: number | null;
  /**
   * A small icon before the label, named rather than given as a character.
   *
   * These were emoji, which arrive in full colour from the operating system
   * and look like stickers next to a one-colour row -- and render differently
   * on every platform. Drawn icons take the tab's own colour instead, so the
   * row is red where it is active and grey where it is not.
   */
  icon?: TabIconName;
  /**
   * Whether this tab's subject is happening right now, drawn in place of the
   * icon: a green dot that pulses when it is, and a red one with the label
   * struck through when it is not. Only a tab that means "now" sets it -- a
   * fixed red dot beside "Live events" says the same thing on a dead Tuesday
   * as during a world championship, which is to say nothing.
   */
  signal?: 'on' | 'off';
}

/**
 * Pick the active tab from a query value, falling back to the first available.
 *
 * A tab the person asked for is always honoured, even when it is empty: they
 * asked, and "nothing live today" is an answer.
 *
 * `preferContent` changes only what happens when nothing was asked for: the
 * landing tab becomes the first one that actually has something in it. That
 * suits a row of time windows, where opening on an empty Live tab on a Tuesday
 * tells the visitor the season is dead when the next event is on Saturday. It
 * does not suit a row where the first tab is a summary -- a team's Overview
 * stays the way in whether or not it carries a number -- so it is asked for,
 * not assumed.
 */
export function resolveTab(
  requested: string | undefined,
  tabs: TabSpec[],
  options: { preferContent?: boolean } = {},
): string {
  const visible = tabs.filter((tab) => tab.available !== false);

  const found = visible.find((tab) => tab.id === requested);
  if (found) return found.id;

  const occupied = options.preferContent ? visible.find((tab) => (tab.count ?? 0) > 0) : undefined;
  return occupied?.id ?? visible[0]?.id ?? '';
}
