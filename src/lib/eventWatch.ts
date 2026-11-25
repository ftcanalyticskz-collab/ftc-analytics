/**
 * Избранные турниры, как и команды, живут в куке браузера.
 *
 * Своей таблицы у них нет и не нужно: это десяток кодов вида `KZBUQ`, то есть
 * сотня байт. База в этой сборке необязательна, а избранное должно работать и
 * без неё -- ровно по тем же причинам, по которым так сделан список команд.
 *
 * Коды турниров -- не числа, поэтому разбор свой, а не из [watchlist].
 */

export const EVENTS_COOKIE = 'ftc_events';

/** Год: турнир, отмеченный осенью, должен дожить до чемпионата весной. */
export const EVENTS_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Сколько турниров помещается в избранное. */
export const EVENTS_LIMIT = 20;

/** Код турнира, каким его выдаёт провайдер: буквы, цифры, иногда дефис. */
const CODE = /^[A-Z0-9-]{3,20}$/;

/**
 * Коды из куки, без всего, что на код не похоже.
 *
 * Значение сначала раскодируется: кука пишется URL-кодированной, и список из
 * нескольких кодов приходит как `KZBUQ%2CCNSHQ2`.
 */
export function parseEvents(value: string | undefined): string[] {
  if (!value) return [];

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Значение с битым кодированием используется как есть.
  }

  const codes = decoded
    .split(',')
    .map((part) => part.trim().toUpperCase())
    .filter((code) => CODE.test(code));

  return [...new Set(codes)].slice(0, EVENTS_LIMIT);
}

export function serializeEvents(codes: string[]): string {
  return parseEvents(codes.join(',')).join(',');
}

/** Список после добавления одного турнира. */
export function withEvent(codes: string[], code: string): string[] {
  return parseEvents([...codes, code].join(','));
}

export function withoutEvent(codes: string[], code: string): string[] {
  const dropped = code.trim().toUpperCase();
  return codes.filter((entry) => entry.toUpperCase() !== dropped);
}

/** Годится ли строка как код турнира -- проверка для входа в API. */
export function isEventCode(value: unknown): value is string {
  return typeof value === 'string' && CODE.test(value.trim().toUpperCase());
}
