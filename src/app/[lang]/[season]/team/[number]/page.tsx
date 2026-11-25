import { redirect } from 'next/navigation';

/**
 * Singular alias for a public team profile.
 *
 * Both spellings appear in links shared around the community, so `/team/21229`
 * resolves rather than 404s. It is a redirect, not a duplicate page, so there
 * is exactly one canonical URL per team.
 */
export default async function TeamAlias({
  params,
}: {
  params: Promise<{ lang: string; season: string; number: string }>;
}) {
  const { lang, season, number } = await params;
  redirect(`/${lang}/${season}/teams/${number}`);
}
