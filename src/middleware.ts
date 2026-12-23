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
 * Страницы, чей ответ зависит от посетителя, а не только от адреса.
 *
 * «Мой хаб» и профиль команды читают куку списка отслеживаемых. Положить
 * такой ответ в общий кэш -- значит показать чужой список следующему
 * зашедшему, поэтому `CDN-Cache-Control` им не выдаётся: заголовок
 * для CDN сильнее обычного `Cache-Control`, и полагаться на то, что Next
 * пометил страницу приватной, здесь нельзя.
 *
 * Лента и разборы здесь же, хотя куки посетителя не читают: они читают куку
 * входа в админку и отдают 404 всем остальным. В общем кэше это значит, что
 * страница, собранная для вошедшего, уйдёт первому зашедшему гостю -- или
 * наоборот, админ минуту будет видеть чужой 404.
 */
const PERSONAL = /^\/[a-z]{2}\/\d{4}\/(hub|teams\/\d+|today|stories)(\/|$)/;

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
 * `/api/search` сам решает за себя (`no-store`, см. его комментарий про
 * сломанный ключ кэша на Netlify) -- отдельный заголовок роута, выставленный
 * ниже по стеку, слабее `CDN-Cache-Control` из миддлвари, так что без
 * исключения здесь кэш на CDN всё равно бы включился и воспроизвёл тот же
 * баг. Остальные -- админка, куки посетителя (`watchlist`, `prefs`) и
 * POST-эндпоинты, которых это не касается по методу, но на всякий случай --
 * тоже мимо общего кэша.
 */
const API_NOT_CACHEABLE = /^\/api\/(search|admin|pulse|scan|prefs|watchlist|upload-schedule|logo-submission)(\/|$)/;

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

  // Концепт страниц турниров: старые страницы на этих адресах -- React, рядом с ней route.ts не положить.
  if (request.nextUrl.searchParams.has('concept')) {
    const url = request.nextUrl.clone();
    if (/^\/[a-z]{2}\/\d{4}\/events(\/[A-Za-z0-9-]+)?$/.test(path)) url.pathname = path.replace('/events', '/events-concept');
    // Текстовые страницы собраны статикой и параметра не видят -- у концепта свой адрес.
    if (/^\/[a-z]{2}\/(about|legal|terms|cookies)$/.test(path)) url.pathname = path.replace(/\/([a-z]+)$/, '/doc-concept/$1');
    if (url.pathname !== path) return NextResponse.rewrite(url);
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
   * Заголовок именно такой, потому что сайт живёт на Vercel. До переезда тут
   * стояли `Netlify-CDN-Cache-Control` и `Netlify-Vary: query`, и на Vercel
   * они не значат ничего: он их просто не читает, и страницы не кэшировались
   * вовсе. Аналог `Netlify-Vary` не нужен -- Vercel и так считает ключ кэша
   * по полному адресу с параметрами, так что `?tab=rankings` и
   * `?tab=bracket` не могут обменяться ответами.
   */
  if (!PERSONAL.test(path) && !ADMIN.test(path)) {
    response.headers.set('CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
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
  matcher: ['/((?!_next/static|_next/image|cover|intro|opengraph-image|favicon|.*\\..*).*)'],
};
