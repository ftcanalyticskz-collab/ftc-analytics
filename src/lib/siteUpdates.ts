/** What is new on the site itself, shown in News. Written by hand, one entry per release; `d` is the day it went live. */
export const SITE_UPDATES: { id: string; season: number; d: string; name: string; title: string; dek: string; body: string[]; href: string; go: string }[] = [
  {
    // Not live yet: set the day of the release here.
    id: 'match-analysis', season: 2026, d: '2026-12-30', name: 'Match Analysis', href: '/clock', go: 'Open Match Analysis',
    title: 'Match Analysis: watch two matches side by side', dek: 'Both videos start on the same second of the match',
    body: ['Pick two matches and play them together. Both start at 2:30 on the match clock and stay in step, so you see who scores first and where the gap opens.', 'Play, pause and the 10-second jumps move both videos at once. Every pair has its own link to share.', 'Find a match by team, by event or by both.', 'It works for matches with an official YouTube stream whose start time is known. The Watch button in a match window opens the video at that match.'],
  },
  {
    id: 'new-records', season: 2026, d: '2026-12-29', name: 'New records', href: '/rating', go: 'Open the rating',
    title: 'New records: every time a country or state beats its best', dek: 'A new list in the Records tab',
    body: ['The Records tab now lists every best score without penalties that a country or state has beaten this season, the latest first, with the score it replaced.', 'Phones and iPads also got a fixed menu at the bottom of the screen.'],
  },
  {
    id: 'all-seasons', season: 2026, d: '2026-12-28', name: 'Since 2019', href: '/rating', go: 'Open the rating',
    title: 'Every season since 2019-20 is on the site', dek: 'Choose the season in the header',
    body: ['Rankings, matches, records and events are open for every season since 2019-20. The season menu in the header switches the whole site.'],
  },
];
