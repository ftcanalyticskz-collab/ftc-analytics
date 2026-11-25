import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LANG, LANGS, LANG_COOKIE, isLang } from '@/lib/i18n';
import { CURRENT_SEASON, isKnownSeason } from '@/lib/seasons';

const SESSION_COOKIE = 'ftc_session';

/**
 * Страницы, чей ответ зависит от посетителя, а не только от адреса.
 *
 * «Мой хаб» и профиль команды читают куку списка отслеживаемых. Положить
 * такой ответ в общий кэш -- значит показать чужой список следующему
 * зашедшему, поэтому `Netlify-CDN-Cache-Control` им не выдаётся: заголовок
 * для CDN сильнее обычного `Cache-Control`, и полагаться на то, что Next
 * пометил страницу приватной, здесь нельзя.
 */
const PERSONAL = /^\/[a-z]{2}\/\d{4}\/(hub|teams\/\d+)(\/|$)/;

/** Страницы, которым сезон в адресе не нужен. */
const SEASONLESS = new Set(['about', 'legal', 'api-docs', 'admin']);

/**
 * Админка.
 *
 * Её ответ зависит от куки входа, и положить его в общий кэш CDN значило бы
 * отдать страницу со всеми полями следующему зашедшему.
 */
const ADMIN = /^\/[a-z]{2}\/admin(\/|$)/;

/** Язык, на который уводить адрес без языка: выбор посетителя, иначе браузер. */
function preferredLang(request: NextRequest): string {
  const chosen = request.cookies.get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;

  const header = request.headers.get('accept-language') ?? '';
  const first = header
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase())
    .find((tag) => tag?.startsWith('ru') || tag?.startsWith('en'));

  return first?.startsWith('ru') ? 'ru' : DEFAULT_LANG;
}

/**
 * Приведение адреса к виду `/{язык}/{сезон}/...` и session id.
 *
 * Куки сезона здесь больше нет, и это весь смысл переделки. Пока сезон жил в
 * куке, один и тот же адрес отдавал разное разным людям, такой ответ нельзя
 * положить в общий кэш, и каждая страница собиралась заново на каждый заход.
 * Теперь сезон стоит в пути, и старые адреса просто переадресуются на новый
 * вид -- всё, что уже разослано, продолжает работать.
 */
export function middleware(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  const parts = path.split('/').filter(Boolean);

  // Адрес без языка -- старая ссылка. Путь и параметры сохраняются.
  if (!LANGS.includes(parts[0] as (typeof LANGS)[number])) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLang(request)}${path === '/' ? '' : path}`;
    return NextResponse.redirect(url);
  }

  const [lang, second, ...rest] = parts;

  if (!SEASONLESS.has(second ?? '') && !isKnownSeason(Number.parseInt(second ?? '', 10))) {
    /**
     * Сезона в адресе нет. Берём его из `?season=` старой ссылки, иначе
     * текущий, и уводим на новый вид адреса.
     *
     * Отдельный случай -- старый адрес турнира `/{язык}/events/{сезон}/{код}`:
     * сезон в нём уже есть, просто не на своём месте.
     */
     const url = request.nextUrl.clone();
    const asked = request.nextUrl.searchParams.get('season');
    const fromQuery = Number.parseInt(asked ?? '', 10);

    if (second === 'events' && isKnownSeason(Number.parseInt(rest[0] ?? '', 10))) {
      const [eventSeason, ...tail] = rest;
      url.pathname = `/${[lang, eventSeason, 'events', ...tail].join('/')}`;
    } else {
      const season = isKnownSeason(fromQuery) ? fromQuery : CURRENT_SEASON;
      url.pathname = `/${[lang, season, second, ...rest].filter(Boolean).join('/')}`;
    }

    url.searchParams.delete('season');
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next({ request: { headers: request.headers } });

  /**
   * Разрешаем CDN держать страницу минуту.
   *
   * Теперь это безопасно: адрес больше не зависит ни от куки, ни от того, кто
   * его открыл, -- сезон и язык стоят в пути. `Netlify-CDN-Cache-Control`
   * отдельно от `Cache-Control` именно затем, чтобы кэшировал только CDN, а
   * браузер по-прежнему спрашивал свежее.
   *
   * `Netlify-Vary: query` обязателен. По умолчанию рантайм Next ставит
   * `query=__nextDataReq|_rsc`, то есть считает ключ кэша без остальных
   * параметров -- и `?tab=rankings` получил бы ответ, сохранённый для
   * `?tab=bracket`. Ровно так на этом сайте ломался поиск, пока это не нашли.
   */
  if (!PERSONAL.test(path) && !ADMIN.test(path)) {
    response.headers.set('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    response.headers.set('Netlify-Vary', 'query');
  }

  /**
   * Session id заводится только там, где он нужен.
   *
   * Раньше он ставился на каждый ответ -- и каждый ответ получал `Set-Cookie`,
   * а ответ с `Set-Cookie` CDN не кэширует вовсе. Из-за одной строки ни одна
   * страница сайта не могла попасть в кэш, даже «О проекте», которая
   * одинакова для всех и не меняется месяцами.
   *
   * Нужен он списку отслеживаемых команд -- то есть ровно тем страницам, что
   * и так приватные. Там он и заводится, при первом заходе.
   */
  if (PERSONAL.test(path) && !request.cookies.get(SESSION_COOKIE)) {
    response.cookies.set(SESSION_COOKIE, crypto.randomUUID(), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 180,
      secure: process.env.NODE_ENV === 'production',
    });
  }

  return response;
}

export const config = {
  /**
   * Каждая страница, а не их список.
   *
   * Список и был ошибкой: каждую новую страницу приходилось вспоминать здесь,
   * а добавленные позже -- прогнозы, «О проекте», гид -- не вспомнили.
   *
   * Исключены ассеты Next, маршруты API, картинки `cover` и `opengraph-image`
   * (их нет под языковым сегментом, и увод туда ломает превью ссылок) и всё,
   * что похоже на файл.
   *
   * Исключён и `/intro`: вступительный ролик живёт вне языковых разделов --
   * ему не нужна шапка сайта, -- а язык берёт из адресной строки. С
   * префиксом он уводился на несуществующую страницу.
   *
   * Точка экранирована дважды намеренно: это строка JavaScript, и `\.` теряет
   * обратную косую до того, как её увидит регулярное выражение.
   */
  matcher: ['/((?!_next/static|_next/image|api/|cover|intro|opengraph-image|favicon|.*\\..*).*)'],
};
