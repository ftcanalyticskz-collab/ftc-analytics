import { CURRENT_SEASON, isKnownSeason } from './seasons';
import { DEFAULT_LANG, LANGS } from './i18n';

/** Страницы, которым сезон в адресе не нужен. */
const SEASONLESS = new Set(['about', 'methodology', 'legal', 'terms', 'cookies', 'api-docs', 'admin']);

/**
 * Окончательный вид адреса: `/{язык}/{сезон}/{раздел}`.
 *
 * Возвращает путь, на который посетителя надо увести, или тот же самый путь,
 * если уводить некуда. Все три правила -- язык, сезон и корень сезона --
 * применяются здесь вместе, поэтому цепочки редиректов не возникает в
 * принципе: ответ сразу окончательный.
 */
/**
 * Языки, которые сайт раньше отдавал, а теперь нет -- `ru` снят, но старые
 * ссылки на `/ru/...` разошлись (поиск, закладки) и приходят до сих пор.
 * Без этого списка `ru` в начале пути принимался бы за обычный раздел
 * страницы, а не за снятый язык, и склеивался бы в адрес вида
 * `/en/2026/ru/2026` вместо того, чтобы просто уйти на английскую версию.
 */
const DROPPED_LANGS = new Set(['ru']);

export function normalizePath(parts: string[], asked: string | null): string {
  const withoutDroppedLang = DROPPED_LANGS.has(parts[0] ?? '') ? parts.slice(1) : parts;
  const withLang = LANGS.includes(withoutDroppedLang[0] as (typeof LANGS)[number])
    ? withoutDroppedLang
    : [DEFAULT_LANG, ...withoutDroppedLang];
  const [lang, second, ...rest] = withLang;

  // Страницы без сезона -- «О проекте», админка -- трогать нечем.
  if (SEASONLESS.has(second ?? '')) return `/${withLang.join('/')}`;

  // Старый адрес турнира `/{язык}/events/{сезон}/{код}`: сезон в нём есть,
  // просто не на своём месте.
  if (second === 'events' && isKnownSeason(Number.parseInt(rest[0] ?? '', 10))) {
    const [eventSeason, ...tail] = rest;
    return `/${[lang, eventSeason, 'events', ...tail].join('/')}`;
  }

  if (isKnownSeason(Number.parseInt(second ?? '', 10))) {
    /**
     * Корень сезона уводит на рейтинг команд.
     *
     * Витрина с рекордами и лентой событий осталась на месте -- просто
     * перестала быть входом: за рейтингом сюда приходят чаще, чем за всем
     * остальным вместе. Вернуть прежний вход -- заменить 'rating' на ''; сама
     * страница лежит там же, где лежала.
     */
    return rest.length === 0 ? `/${lang}/${second}/rating` : `/${withLang.join('/')}`;
  }

  // Сезона в адресе нет: берём из `?season=` старой ссылки, иначе текущий.
  const fromQuery = Number.parseInt(asked ?? '', 10);
  const season = isKnownSeason(fromQuery) ? fromQuery : CURRENT_SEASON;
  const tail = [second, ...rest].filter(Boolean);

  // `teams` itself only redirects on to `rating`, so sending the root there
  // cost every first visit a second hop.
  return `/${[lang, season, ...(tail.length > 0 ? tail : ['rating'])].join('/')}`;
}
