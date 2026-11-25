/**
 * The season catalog.
 *
 * FTC labels a season by the year it starts in, and everyone in the community
 * calls it by the game name rather than the year -- "BioBuzz", not "2026". A
 * bare year in a selector is the single most confusing thing a season switcher
 * can show, so every label here carries the game name.
 */

export interface SeasonInfo {
  /** The year the season starts in; what the APIs expect. */
  season: number;
  game: string;
  /** Display range, e.g. "2026-27". */
  years: string;
  icon: string;
  /** The season's own artwork, served from `public/seasons`. */
  logo: string;
}

export const SEASONS: SeasonInfo[] = [
  { season: 2026, game: 'BioBuzz', years: '2026-27', icon: '\u{1F41D}', logo: '/seasons/2026.png' },
  { season: 2025, game: 'Decode', years: '2025-26', icon: '\u{1F510}', logo: '/seasons/2025.png' },
  { season: 2024, game: 'Into The Deep', years: '2024-25', icon: '\u{1F30A}', logo: '/seasons/2024.png' },
  { season: 2023, game: 'Centerstage', years: '2023-24', icon: '\u{1F3AD}', logo: '/seasons/2023.png' },
  { season: 2022, game: 'Power Play', years: '2022-23', icon: '\u{26A1}', logo: '/seasons/2022.png' },
  { season: 2021, game: 'Freight Frenzy', years: '2021-22', icon: '\u{1F4E6}', logo: '/seasons/2021.png' },
  { season: 2020, game: 'Ultimate Goal', years: '2020-21', icon: '\u{1F3AF}', logo: '/seasons/2020.png' },
  { season: 2019, game: 'Skystone', years: '2019-20', icon: '\u{1F9F1}', logo: '/seasons/2019.png' },
];

export const CURRENT_SEASON = SEASONS[0].season;

export function seasonInfo(season: number): SeasonInfo {
  return SEASONS.find((entry) => entry.season === season) ?? SEASONS[0];
}

export function seasonLabel(season: number): string {
  const info = seasonInfo(season);
  return `${info.game} (${info.years})`;
}

export function isKnownSeason(season: number): boolean {
  return SEASONS.some((entry) => entry.season === season);
}
