/**
 * Шрифты и картинки для карточек-итогов.
 *
 * Satori не умеет переменные шрифты -- на них он падает с невнятной ошибкой
 * про чтение свойства '256', поэтому берутся статические начертания. PT Sans
 * выбран ради кириллицы: без неё русские названия команд превращаются в
 * прямоугольники, а это половина наших турниров.
 *
 * Anton остаётся для крупных чисел: он узкий и плотный, и четырёхзначный
 * номер команды в нём читается с расстояния.
 */
const FONTS = {
  text: 'https://raw.githubusercontent.com/google/fonts/main/ofl/ptsans/PT_Sans-Web-Regular.ttf',
  bold: 'https://raw.githubusercontent.com/google/fonts/main/ofl/ptsans/PT_Sans-Web-Bold.ttf',
  display: 'https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf',
  /**
   * Тяжёлый гротеск для крупного набора в постах.
   *
   * PT Sans Bold для заголовка в сто пикселей недостаточно плотен -- буквы
   * стоят редко, и строка разваливается. Archivo Black -- широкий и чёрный,
   * то самое начертание, на котором держатся карточки, с которых это
   * списано.
   *
   * Кириллицы в нём нет, и это не беда: Satori подбирает шрифт по глифу, и
   * русские названия команд подхватит PT Sans Bold из того же набора.
   */
  heavy: 'https://raw.githubusercontent.com/google/fonts/main/ofl/archivoblack/ArchivoBlack-Regular.ttf',
} as const;

export interface RecapFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: 'normal';
}

async function load(url: string): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(url, { cache: 'force-cache' });
    return response.ok ? await response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/**
 * Набор шрифтов для `ImageResponse`.
 *
 * Если какой-то не скачался, он просто не попадает в набор: карточка выйдет
 * системным шрифтом, но выйдет. Падать из-за шрифта тут нечему.
 */
export async function recapFonts(): Promise<RecapFont[]> {
  const [text, bold, display, heavy] = await Promise.all([
    load(FONTS.text),
    load(FONTS.bold),
    load(FONTS.display),
    load(FONTS.heavy),
  ]);

  const fonts: RecapFont[] = [];
  if (text) fonts.push({ name: 'PT Sans', data: text, weight: 400, style: 'normal' });
  if (bold) fonts.push({ name: 'PT Sans', data: bold, weight: 700, style: 'normal' });
  if (display) fonts.push({ name: 'Anton', data: display, weight: 400, style: 'normal' });
  if (heavy) fonts.push({ name: 'Archivo', data: heavy, weight: 400, style: 'normal' });
  return fonts;
}

/**
 * Аватарка команды как data-URI.
 *
 * Satori рисует только растр: SVG в `<img>` он не разворачивает. Наш маршрут
 * аватарки отдаёт SVG, когда картинки нет, поэтому тип проверяется, и на
 * заглушку карточка не рассчитывает -- вместо неё рисуется плитка с кодом
 * команды. Без этой проверки одна команда без логотипа ломала бы всю картинку.
 *
 * `origin` передаётся вызывающим, а не берётся из `siteOrigin()`. Это важно:
 * `siteOrigin()` называет продакшен, и при локальном рендере картинка ходила
 * бы за аватарками на живой сайт -- то есть показывала бы не то, что лежит в
 * этой ветке, а то, что уже выкачено. Маршрут знает свой собственный адрес из
 * запроса, и брать нужно его.
 */
export async function teamAvatar(teamNumber: number, origin: string): Promise<string | null> {
  try {
    const response = await fetch(`${origin}/api/avatar/${teamNumber}`, { cache: 'force-cache' });
    if (!response.ok) return null;

    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/') || type.includes('svg')) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Аватарки сразу для нескольких команд.
 *
 * Все разом, а не по очереди: их десять-двадцать на картинку, и
 * последовательные запросы складывались бы в несколько секунд на пустом
 * месте. Отказ по одной команде -- это `null` у неё одной, а не у всех.
 */
export async function teamAvatars(
  teamNumbers: number[],
  origin: string,
): Promise<Map<number, string>> {
  const unique = [...new Set(teamNumbers)];
  const loaded = await Promise.all(unique.map((number) => teamAvatar(number, origin)));

  const map = new Map<number, string>();
  unique.forEach((number, index) => {
    const data = loaded[index];
    if (data) map.set(number, data);
  });
  return map;
}
