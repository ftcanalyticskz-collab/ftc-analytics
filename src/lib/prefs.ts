/** Cookie names shared by client components and server readers. */
export const SEASON_COOKIE = 'ftc_season';
export const THEME_COOKIE = 'ftc_theme';

export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: string | undefined): value is Theme {
  return value === 'dark' || value === 'light';
}
