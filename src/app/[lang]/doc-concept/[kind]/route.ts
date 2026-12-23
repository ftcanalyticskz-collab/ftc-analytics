import { PAGE_HEADERS, renderDoc } from '@/lib/conceptPage';
import { conceptify } from '@/lib/conceptCopy';

/** Концепт текстовых страниц: `/about?concept` и другие, через middleware. */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const html = renderDoc((await params).kind);
  return html ? new Response(conceptify(html, 'doc'), { headers: PAGE_HEADERS }) : new Response('Not found', { status: 404 });
}
