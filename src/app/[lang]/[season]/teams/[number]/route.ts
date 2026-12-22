import { PAGE_HEADERS, renderTeam } from '@/lib/conceptPage';
import { renderTeamV2 } from '@/lib/conceptV2';
import { CURRENT_SEASON, isKnownSeason } from '@/lib/seasons';

/** Профиль команды в дизайне главной: отдаётся своим HTML, без оболочки старого сайта. */
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; season: string; number: string }> }) {
  const { season, number } = await params;
  const year = Number.parseInt(season, 10), team = Number.parseInt(number, 10);
  if (!isKnownSeason(year) || !Number.isInteger(team) || team <= 0 || team > 99999) return new Response('Not found', { status: 404 });
  const v2 = new URL(_req.url).searchParams.has('concept');
  const html = v2 ? await renderTeamV2(year, team) : await renderTeam(year, team);
  // Сезона у команды нет в базе (например, 2025 загружен не весь) -- её текущий сезон.
  if (!html && year !== CURRENT_SEASON) return Response.redirect(new URL(`/en/${CURRENT_SEASON}/teams/${team}${v2 ? '?concept' : ''}`, _req.url), 307);
  if (!html) return new Response('No such team this season', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response(html, {
    headers: PAGE_HEADERS,
  });
}
