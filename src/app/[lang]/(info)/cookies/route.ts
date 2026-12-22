import { PAGE_HEADERS, renderDoc } from '@/lib/conceptPage';

/** Текстовая страница в дизайне главной. */
export const dynamic = 'force-static';

export function GET() {
  return new Response(renderDoc('cookies'), { headers: PAGE_HEADERS });
}
