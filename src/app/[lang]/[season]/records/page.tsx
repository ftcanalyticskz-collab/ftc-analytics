import { redirect } from 'next/navigation';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/**
 * Team Rating and Season Records used to be two pages, each with its own copy
 * of the country/region filter. They are now one page, "Rating", switched
 * between with tabs instead of a menu pick.
 *
 * This route stays only so an old `/records?region=...&sort=...` link still
 * opens somewhere real, on the matching tab. `regionTeams`/`regionMatches` --
 * this page's old region-scoped tabs -- fold into the Team/Matches tabs now
 * that both read the same region filter at the top of the page.
 */
interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function RecordsPage({ params, searchParams }: PageProps) {
  const { lang, season } = await params;
  const query = await searchParams;
  const nextQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) nextQuery.set(key, value);
  nextQuery.set('tab', query.tab === 'regionTeams' ? 'team' : 'matches');
  redirect(`/${lang}/${season}/rating?${nextQuery.toString()}`);
}
