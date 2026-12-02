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
 *   3. the picture the snapshot names, fetched here and cached rather than
 *      linked from the page, so the host is asked once per team per cache
 *      window instead of once per visitor -- the snapshot is empty today, so
 *      this step does nothing until records come back with a source of their
 *      own;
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

/**
 * Номер команды в пути -- всегда по запросу.
 *
 * `revalidate` выше заставляет Next считать маршрут статическим, а у
 * статического маршрута с параметром список значений берётся из
 * `generateStaticParams`. Его здесь нет и быть не может: команд пятнадцать
 * тысяч, и собирать их все на сборке незачем. Без этой строки Next отвечал
 * 404 на каждый номер -- то есть на все, кроме горстки, -- и вместо аватарок
 * на сайте были пустые плитки.
 */
export const dynamicParams = true;

const DAY = 60 * 60 * 24;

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
 * Где лежат аватарки, в порядке предпочтения.
 *
 * `public/team-logos` первым: это ручная подмена, и она обязана бить всё
 * остальное. Дальше -- выгрузки в `avatar/`, собранные за сезон. Порядок в
 * них не случайный: в `2026_all_active` и `ftsee_2026_1-6900` попадаются
 * картинки по 225 и 400 пикселей, в остальных папках всё ровно 40x40 --
 * столько отдаёт FIRST. В посте плитка рисуется в 76, и сорокапиксельная
 * там мылит, поэтому крупные источники спрашиваются первыми.
 *
 * Папки `avatar/` лежат вне `public` и в гит не положены: на сервере их
 * может не быть, и тогда команда штатно доходит до знака FIRST.
 */
const LOGO_DIRS: string[][] = [
  ['public', 'team-logos'],
  ['avatar', '2026_all_active'],
  ['avatar', 'ftsee_2026_1-6900'],
  ['avatar', 'ftsee_2026_10000-30000'],
  ['avatar', 'avatar kz'],
  ['avatar', '2026_other'],
  ['avatar', 'avatar'],
  ['avatar', 'first'],
];

/**
 * A logo file for this team, if one has been added.
 *
 * Read from disk rather than linked to directly, because the page cannot know
 * which teams have a file without asking -- and a missing one has to fall
 * through to the monogram instead of rendering as a broken image.
 */
async function localLogo(teamNumber: number): Promise<{ body: Buffer; type: string } | null> {
  for (const dir of LOGO_DIRS) {
    for (const [extension, type] of LOGO_TYPES) {
      try {
        const body = await readFile(join(process.cwd(), ...dir, `${teamNumber}.${extension}`));
        // Пустой файл -- это не картинка: отдать его значит нарисовать битую
        // плитку там, где знак FIRST был бы честнее.
        if (body.byteLength > 0) return { body, type };
      } catch {
        // Не этот файл; пробуем следующее расширение, потом следующую папку.
      }
    }
  }
  return null;
}

/**
 * Фотография команды из снимка, если она там есть.
 *
 * Раньше, когда снимок молчал, здесь дёргался ftsee.app -- то есть сайт сам
 * ходил на чужой адрес за каждой плиткой без картинки. Запрос убран: нет
 * записи -- нет и картинки, плитка падает на знак FIRST.
 *
 * Всё, что не является картинкой, считается отсутствующим: команда без
 * фотографии должна дойти до знака FIRST, а не нарисоваться битой плиткой.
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
  const url = teamPhotoUrl(teamNumber);
  if (!url) return null;

  try {
    const response = await fetch(url, {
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
