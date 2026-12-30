import { NextResponse, type NextRequest } from 'next/server';
import { normalizePath } from '@/lib/route';

const SESSION_COOKIE = 'ftc_session';

/**
 * Потолок обращений к API с одного адреса.
 *
 * Данные здесь чужие -- FIRST, -- и выкачивать их пачками через наш сайт
 * нельзя. Счётчик живёт в памяти экземпляра: на нескольких экземплярах
 * хостинга общий предел окажется выше заявленного, но против выкачивания в
 * один поток, ради чего он и стоит, этого достаточно. Общий счётчик потребовал
 * бы внешнего хранилища на каждый запрос, и это дороже задачи.
 */
const API_LIMIT = 400;
const API_WINDOW_MS = 60_000;

const hits = new Map<string, { count: number; resetAt: number }>();

function overApiLimit(request: NextRequest): boolean {
  const who =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  const now = Date.now();
  const seen = hits.get(who);

  if (!seen || seen.resetAt < now) {
    // Заодно чистка: без неё карта растёт на каждый новый адрес навсегда.
    if (hits.size > 5000) hits.clear();
    hits.set(who, { count: 1, resetAt: now + API_WINDOW_MS });
    return false;
  }

  seen.count += 1;
  return seen.count > API_LIMIT;
}

/**
 * Админка.
 *
 * Её ответ зависит от куки входа, и положить его в общий кэш CDN значило бы
 * отдать страницу со всеми полями следующему зашедшему.
 */
const ADMIN = /^\/[a-z]{2}\/admin(\/|$)/;

/**
 * API-ответы, которые CDN кэшировать не должен.
 *
 * `/api/search` сам решает за себя (`no-store`) -- отдельный заголовок роута, выставленный
 * ниже по стеку, слабее `CDN-Cache-Control` из миддлвари, так что без
 * исключения здесь кэш на CDN всё равно бы включился и воспроизвёл тот же
 * баг. Остальные -- админка, куки посетителя (`watchlist`, `prefs`) и
 * POST-эндпоинты, которых это не касается по методу, но на всякий случай --
 * тоже мимо общего кэша.
 */
const API_NOT_CACHEABLE = /^\/api\/(search|admin|pulse|scan|prefs|watchlist|upload-schedule|logo-submission)(\/|$)/;

/** Загрузка файлов без входа: страниц, которые ею пользовались, больше нет, а писать в базу мог любой. */
const CLOSED = /^\/api\/(logo-submission|upload-schedule)(\/|$)/;

/** Страницы нового дизайна. */
const NEW_PAGE = /^\/[a-z]{2}\/(\d{4}\/(rating|countries|favourites|clock|news(\/[a-z0-9-]+)?|events(\/[A-Za-z0-9-]+)?|teams\/\d+)|about|legal|terms|cookies)$/;

/** Куда переехал адрес удалённой страницы; незнакомый адрес возвращается как есть и получает 404. */
function moved(path: string): string {
  return path
    .replace(/^(\/[a-z]{2}\/\d{4})\/team\/(\d+)$/, '$1/teams/$2')
    .replace(/^(\/[a-z]{2}\/\d{4}\/events\/[A-Za-z0-9-]+)\/matches\/.*$/, '$1')
    .replace(/^(\/[a-z]{2}\/\d{4})\/(hub|my-team)$/, '$1/favourites')
    .replace(/^(\/[a-z]{2}\/\d{4}\/countries)\/tickets$/, '$1')
    .replace(/^(\/[a-z]{2}\/\d{4})\/(teams|records|compare|predictions|match-calc|scouting|today|stories(\/.*)?)$/, '$1/rating')
    .replace(/^(\/[a-z]{2})\/(api-docs|methodology)$/, '$1/about');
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

  // API не знает языков и не редиректится -- только считается.
  if (path.startsWith('/api/')) {
    if (CLOSED.test(path)) return NextResponse.json({ error: 'closed' }, { status: 410 });
    /**
     * Аватарки не считаются.
     *
     * Это картинки, а не данные: одна страница рейтинга тянет их полсотни
     * разом, и общий потолок съедался бы за восемь обычных заходов. Выкачивать
     * через них нечего -- отдаётся снимок или заглушка.
     */
    if (!path.startsWith('/api/avatar/') && overApiLimit(request)) {
      return NextResponse.json(
        { error: 'too many requests' },
        { status: 429, headers: { 'Retry-After': String(API_WINDOW_MS / 1000) } },
      );
    }

    const apiResponse = NextResponse.next();

    /**
     * Та же минута на CDN, что и у страниц -- API здесь читают скрипты
     * (пулл ленты, аватарки, профиль команды из `/v1/`) не реже, чем люди
     * сами ходят по сайту, и ответ одинаков для всех, кто спросил то же самое.
     */
    if (request.method === 'GET' && !API_NOT_CACHEABLE.test(path)) {
      apiResponse.headers.set('CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    }

    /**
     * Session id нужен только списку избранного и заводится на его запросе, который мимо общего кэша.
     * На страницах его быть не должно: ответ с `Set-Cookie` CDN не хранит, и профиль команды собирался заново каждому.
     */
    if (path === '/api/watchlist' && !request.cookies.get(SESSION_COOKIE)) {
      apiResponse.cookies.set(SESSION_COOKIE, crypto.randomUUID(), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 180,
        secure: process.env.NODE_ENV === 'production',
      });
    }

    return apiResponse;
  }

  /**
   * Весь путь приводится к окончательному виду за один проход.
   *
   * Раньше это были три проверки, каждая со своим `redirect`, и вход на сайт
   * стоил три round trip подряд: `/` -> `/en` -> `/en/2026` ->
   * `/en/2026/teams`. По адресу, который люди набирают руками и который стоит
   * в выдаче, это были лишние полсекунды до первого байта. Теперь редирект один.
   */
  const target = normalizePath(path.split('/').filter(Boolean), request.nextUrl.searchParams.get('season'));

  if (target !== path) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    // Сезон переехал в путь, в запросе он больше не нужен.
    url.searchParams.delete('season');
    return NextResponse.redirect(url);
  }

  // Старых страниц больше нет: их адреса ведут на ближайшую новую. `?concept` -- адрес времён концепта, он разослан.
  const to = moved(path);
  if (to !== path || (request.nextUrl.searchParams.has('concept') && !ADMIN.test(path))) {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.searchParams.delete('concept');
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next({ request: { headers: request.headers } });

  /**
   * Разрешаем CDN держать страницу минуту.
   *
   * Это безопасно: адрес больше не зависит ни от куки, ни от того, кто его
   * открыл, -- сезон и язык стоят в пути. `CDN-Cache-Control` отдельно от
   * `Cache-Control` именно затем, чтобы кэшировал только CDN, а браузер
   * по-прежнему спрашивал свежее.
   *
   * Ключ кэша обязан учитывать весь адрес с параметрами, иначе
   * `?tab=rankings` и `?tab=bracket` обменяются ответами.
   */
  // Страницы нового дизайна сами говорят, сколько их держать (`PAGE_HEADERS`), и посетителя не читают.
  if (!NEW_PAGE.test(path) && !ADMIN.test(path)) {
    response.headers.set('CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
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
  matcher: ['/((?!_next/static|_next/image|cover|intro|opengraph-image|favicon|.*\\..*).*)'],
};
