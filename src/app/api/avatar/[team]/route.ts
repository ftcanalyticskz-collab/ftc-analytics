import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';
import * as events from '@/lib/providers/ftcEvents';
import { teamPhotoUrl } from '@/lib/social';

/**
 * A team's avatar.
 *
 * Always answers with an image so the caller can be a plain `<img>` that never
 * shows a broken-image box. In order:
 *
 *   1. a logo placed in `public/team-logos`, which overrides everything;
 *   2. the official avatar, if FIRST ever exposes one -- its API answers 501 to
 *      every avatar path today, verified with working credentials, so FTC has
 *      no equivalent of the FRC avatar endpoint;
 *   3. the picture the community snapshot names -- for some teams that is the
 *      official FIRST avatar on the event portal, whose URL carries a per-team
 *      id published nowhere else; fetched here and cached rather than linked
 *      from the page, so the host is asked once per team per cache window
 *      instead of once per visitor;
 *   4. the FIRST mark, for the teams that have no picture anywhere.
 *
 * The placeholder used to be the team's own number on a tinted tile. It read
 * as branding the team had chosen, which it had not. FIRST's three shapes say
 * the opposite -- this is a team in FIRST's programme and nothing more is
 * known about how it looks -- and at the 20 to 40 pixels these tiles are
 * drawn at, three solid shapes survive where a logotype would be mud.
 */
/**
 * Cacheable, and that is the whole point: with `force-dynamic` Next replaced
 * the Cache-Control below with `max-age=0, must-revalidate`, so every tile on
 * every page was a function invocation. A week is right for a logo.
 */
export const revalidate = 604800;

const DAY = 60 * 60 * 24;

/** The fallback when the snapshot names no picture for this team. */
const PHOTO_URL = (teamNumber: number) => `https://ftsee.app/instagram-photos/${teamNumber}.jpg`;

/** What a dropped-in logo may be, and how to serve it. */
const LOGO_TYPES: [string, string][] = [
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['svg', 'image/svg+xml'],
  ['gif', 'image/gif'],
];

/**
 * A logo file for this team, if one has been added.
 *
 * Read from disk rather than linked to directly, because the page cannot know
 * which teams have a file without asking -- and a missing one has to fall
 * through to the monogram instead of rendering as a broken image.
 */
async function localLogo(teamNumber: number): Promise<{ body: Buffer; type: string } | null> {
  for (const [extension, type] of LOGO_TYPES) {
    try {
      const body = await readFile(join(process.cwd(), 'public', 'team-logos', `${teamNumber}.${extension}`));
      return { body, type };
    } catch {
      // Not this extension; try the next.
    }
  }
  return null;
}

/**
 * The team's photo from FTSee, or nothing.
 *
 * Anything that is not plainly an image is treated as absent: a team with no
 * photo must fall through to the monogram rather than render as a broken tile.
 */
/**
 * Хеш заглушки, которую провайдер отдаёт за неимением логотипа.
 *
 * Снят с живых ответов: у трёх команд без логотипа ответ оказался
 * байт-в-байт одним и тем же файлом. Если провайдер когда-нибудь сменит
 * заглушку, проверка просто перестанет срабатывать -- картинка вернётся,
 * сайт не сломается.
 */
const PLACEHOLDER_MD5 = 'dcdbce5d170fd64c68318821c64ad704';

function isPlaceholder(body: ArrayBuffer): boolean {
  return createHash('md5').update(Buffer.from(body)).digest('hex') === PLACEHOLDER_MD5;
}

async function communityPhoto(teamNumber: number): Promise<{ body: ArrayBuffer; type: string } | null> {
  try {
    const response = await fetch(teamPhotoUrl(teamNumber) ?? PHOTO_URL(teamNumber), {
      headers: { Accept: 'image/*' },
      next: { revalidate: DAY * 7 },
      signal: AbortSignal.timeout(4000),
    } as RequestInit);

    if (!response.ok) return null;

    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) return null;

    const body = await response.arrayBuffer();
    if (body.byteLength === 0 || isPlaceholder(body)) return null;
    return { body, type };
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ team: string }> },
): Promise<NextResponse | Response> {
  const { team } = await params;
  const teamNumber = Number.parseInt(team, 10);
  if (!Number.isInteger(teamNumber) || teamNumber < 1 || teamNumber > 99999) {
    return NextResponse.json({ error: 'Invalid team number.' }, { status: 400 });
  }

  const logo = await localLogo(teamNumber);
  if (logo) {
    return new Response(new Uint8Array(logo.body), {
      headers: {
        'Content-Type': logo.type,
        'Cache-Control': `public, max-age=${DAY}, s-maxage=${DAY}, stale-while-revalidate=${DAY * 7}`,
      },
    });
  }

  const photo = await communityPhoto(teamNumber);
  if (photo) {
    return new Response(photo.body, {
      headers: {
        'Content-Type': photo.type,
        'Cache-Control': `public, max-age=${DAY}, s-maxage=${DAY * 7}, stale-while-revalidate=${DAY * 30}`,
      },
    });
  }

  const encoded = await events.getTeamAvatar().catch(() => null);
  if (encoded) {
    return new Response(Buffer.from(encoded, 'base64'), {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': `public, max-age=${DAY}, s-maxage=${DAY}, stale-while-revalidate=${DAY * 7}`,
      },
    });
  }

  return new Response(monogram(teamNumber), {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': `public, max-age=${DAY}, s-maxage=${DAY}`,
    },
  });
}

/**
 * The fallback tile: FIRST's three shapes.
 *
 * The triangle, circle and square are the marks of FIRST's own identity, set
 * on a plain dark tile with no wordmark -- this says "a FIRST team whose
 * picture we do not have", which is exactly what is true, and never pretends
 * to be the team's own logo.
 *
 * Drawn rather than fetched: it is six hundred bytes of geometry that always
 * answers, where a remote asset would be one more thing to fail and would put
 * a fetch in front of every tile a list draws.
 */
function monogram(teamNumber: number): string {
  /**
   * Когда картинки нет -- знак FIRST.
   *
   * Раньше здесь были три фигуры «Gracious Professionalism» вразброс, и на
   * плитке в двадцать пикселей они читались как случайный набор пятен. Знак
   * самой программы честнее: команда без аватарки -- всё равно команда FIRST,
   * и в списке из сорока строк одинаковый узнаваемый значок спокойнее, чем
   * сорок разных заглушек.
   *
   * Нарисован фигурами, а не вставлен файлом: это ответ сервера на каждый
   * запрос без картинки, и лишняя загрузка чужого файла тут ни к чему.
   */
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="FIRST team ${teamNumber}">
  <rect width="40" height="40" rx="9" fill="#141518"/>
  <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="8.25" fill="none" stroke="#ffffff" stroke-opacity="0.12"/>
  <g transform="translate(20 20)">
    <path d="M-11.5 3.4 L-4.6 -7.2 L-0.6 -1.2 L-4.6 4.8 L-0.6 10.6 L-7.5 10.6 Z" fill="#ED1C24"/>
    <path d="M11.5 3.4 L4.6 -7.2 L0.6 -1.2 L4.6 4.8 L0.6 10.6 L7.5 10.6 Z" fill="#0066B3"/>
    <path d="M-3.2 -9.8 L0 -14.2 L3.2 -9.8 L0 -5.4 Z" fill="#B9BDC3"/>
  </g>
</svg>`;
}
