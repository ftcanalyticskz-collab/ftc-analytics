import { missing } from '@/lib/conceptPage';

/** Any address of a season that has no page of its own. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  return missing(Number.parseInt((await params).season, 10), 'Page not found');
}
