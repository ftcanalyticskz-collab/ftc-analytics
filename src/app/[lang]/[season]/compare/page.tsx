import { redirect } from 'next/navigation';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/**
 * Compare and Predictions used to be two pages under one menu tab, flipped
 * between with a pill switcher. Telling them apart from the switcher alone
 * was the complaint: both say "pick some teams, see numbers about them", and
 * nothing on either screen says which numbers. They are now one page.
 *
 * This route stays only so an old `/compare?teams=1,2` link still opens
 * somewhere real, in the same place the picker now lives.
 */
interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ teams?: string }>;
}

export default async function ComparePage({ params, searchParams }: PageProps) {
  const { lang, season } = await params;
  const { teams } = await searchParams;
  const query = teams ? `?teams=${encodeURIComponent(teams)}` : '';
  redirect(`/${lang}/${season}/predictions${query}#compare`);
}
