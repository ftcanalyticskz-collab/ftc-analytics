/**
 * Поиск, который прощает.
 *
 * Люди ищут не так, как записано в реестре. Турнир называется «Astana FIRST
 * Regional», а набирают «астана регионал», «astana regional», «Astana Reginal».
 * Подстрока ни одного из этих случаев не ловит: в названии между словами стоит
 * «FIRST», и строка целиком в него не входит.
 *
 * Поэтому запрос разбивается на слова, и каждое ищется отдельно: совпадение
 * есть, когда нашлось каждое слово -- в любом порядке, в любом из полей. Плюс
 * допуск на опечатку, тем больший, чем длиннее слово: в трёх буквах ошибка
 * неотличима от другого слова, в десяти -- почти наверняка опечатка.
 *
 * Здесь нет ни индексов, ни словарей: сравнивается несколько тысяч строк на
 * нажатие клавиши, и этого достаточно. Всё, что сложнее, начнётся тогда, когда
 * этого перестанет хватать.
 */

/**
 * Приведение к сравнимому виду.
 *
 * Диакритика снимается, поэтому «Naizağay» находится как «naizagay». Всё,
 * что не буква и не цифра, становится пробелом: дефисы, точки и скобки в
 * названиях турниров не должны мешать искать.
 */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9Ѐ-ӿ]+/g, ' ')
    .trim();
}

export function words(text: string): string[] {
  const clean = normalize(text);
  return clean.length === 0 ? [] : clean.split(' ');
}

/**
 * Сколько правок допускается в слове такой длины.
 *
 * До четырёх букв -- ни одной: «ava» и «aka» одинаково далеки от чего угодно,
 * и допуск превратил бы поиск в шум.
 */
function allowance(length: number): number {
  if (length <= 3) return 0;
  if (length <= 6) return 1;
  return 2;
}

/**
 * Расстояние редактирования с потолком.
 *
 * Считать точное значение незачем: как только стало ясно, что правок больше
 * допустимого, ответ уже не изменится. Потолок обрывает подсчёт строкой и
 * бережёт тысячи сравнений на каждое нажатие.
 */
export function editDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let best = i;

    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < best) best = value;
    }

    // Вся строка уже дороже потолка -- дальше будет только хуже.
    if (best > max) return max + 1;
    previous = current;
  }

  return previous[b.length];
}

/**
 * Насколько хорошо одно слово запроса легло на набор слов строки.
 *
 * Меньше -- лучше; `null` -- не нашлось вовсе.
 */
function wordScore(needle: string, hay: string[]): number | null {
  let best: number | null = null;

  for (const word of hay) {
    let score: number | null = null;

    if (word === needle) score = 0;
    else if (word.startsWith(needle)) score = 1;
    else if (word.includes(needle)) score = 2;
    else {
      const max = allowance(needle.length);
      if (max > 0) {
        const distance = editDistance(needle, word, max);
        // Опечатка стоит дороже честного вхождения, и тем дороже, чем грубее.
        if (distance <= max) score = 3 + distance;
      }
    }

    if (score !== null && (best === null || score < best)) best = score;
  }

  return best;
}

/**
 * Совпадение запроса со строкой.
 *
 * Возвращает оценку (меньше -- лучше) или `null`, когда хотя бы одно слово
 * запроса не нашлось. Требовать все слова важно: иначе «astana regional»
 * выдал бы все региональные турниры мира.
 */
export function matchScore(query: string, haystack: string): number | null {
  const needles = words(query);
  if (needles.length === 0) return null;

  const hay = words(haystack);
  if (hay.length === 0) return null;

  let total = 0;
  for (const needle of needles) {
    const score = wordScore(needle, hay);
    if (score === null) return null;
    total += score;
  }

  /**
   * Лишние слова в строке чуть удорожают совпадение.
   *
   * «celestail» одинаково далеко и от «Celestial», и от «Celestial Pigeons», и
   * от «Society of Celestial Cryptids» -- по словам они совпадают одинаково. Но
   * искали, почти наверняка, то, что состоит из этого слова и только из него.
   * Надбавка мала нарочно: она разводит равные, а не перебивает разные.
   */
  total += Math.max(0, hay.length - needles.length) * 0.05;

  // Строка, начинающаяся с запроса, впереди такой же по сумме, но случайной.
  const joined = hay.join(' ');
  const asked = needles.join(' ');
  if (joined === asked) return -2;
  if (joined.startsWith(asked)) return total - 1;

  return total;
}

/** Нашлось ли вообще -- когда порядок не нужен. */
export function matches(query: string, haystack: string): boolean {
  return matchScore(query, haystack) !== null;
}
