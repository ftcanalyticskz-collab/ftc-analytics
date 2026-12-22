import { redirect } from 'next/navigation';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/**
 * Team Rating and Season Records used to be two pages, each with its own copy
 * of the country/region filter. They are now one page, "Rating", switched
 * between with tabs instead of a menu pick.
 *
 * This route stays only so an old `/teams?region=...&sort=...` link still
 * opens somewhere real, on the matching tab.
 */
interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function TeamsPage({ params, searchParams }: PageProps) {
  const { lang, season } = await params;
  const query = await searchParams;
  const nextQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) nextQuery.set(key, value);
  nextQuery.set('tab', 'team');
  redirect(`/${lang}/${season}/rating?${nextQuery.toString()}`);
}
