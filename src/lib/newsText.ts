/** Headline wording. No imports: `scripts/check-news.ts` runs this file as it is. */
type Named = { n: number; m: string };

/** "A", "A and B", "A, B and C". */
export const joinNames = (tm: Named[]): string => { const x = tm.map((t) => t.m.trim()); return x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`; };

/** What was special about the win comes first: the top award as well, a close final, a one-sided one. */
export function resultTitle(win: Named[], event: string, score: [number, number] | null, inspire: number | null): string {
  const who = joinNames(win), one = win.length === 1, star = win.find((t) => t.n === inspire);
  if (star) return `${star.m.trim()} ${/s$/i.test(star.m.trim()) ? 'win' : 'wins'} ${event} and the Inspire Award`;
  if (score && (score[0] - score[1] <= 10 || (score[1] > 0 && score[0] >= score[1] * 3))) return `${who} ${one ? 'wins' : 'win'} ${event} with ${/^(8|11$|18$)/.test(String(score[0])) ? 'an' : 'a'} ${score[0]} to ${score[1]} final`;
  return `${who} ${one ? 'wins' : 'win'} ${event}`;
}
