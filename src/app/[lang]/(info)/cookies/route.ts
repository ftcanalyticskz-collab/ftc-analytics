import { PAGE_HEADERS, renderDoc } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';

/** Текстовая страница в дизайне главной. */
export const dynamic = 'force-static';

export function GET() {
  return new Response(conceptify(renderDoc('cookies')!, 'doc'), { headers: PAGE_HEADERS });
}
