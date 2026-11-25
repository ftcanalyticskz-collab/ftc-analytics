import { redirect } from 'next/navigation';

/** Alias for the private dashboard; the real page lives at /hub. */
export default async function MyTeamAlias({
  params,
}: {
  params: Promise<{ lang: string; season: string }>;
}) {
  const { lang, season } = await params;
  redirect(`/${lang}/${season}/hub`);
}
