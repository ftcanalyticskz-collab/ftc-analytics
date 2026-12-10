/**
 * Рендер карточки настоящим браузером, а не Satori.
 *
 * Team Card Wrapped должен быть пиксель-в-пиксель как эталонный артефакт
 * (CSS grid, clip-path, переменные шрифты) -- Satori ничего из этого не умеет,
 * только плоский flexbox. Единственный способ отдать точно то же самое --
 * отрисовать тот же HTML/CSS в настоящем Chromium и сделать скриншот.
 *
 * Локально (`next dev`) используется обычный `puppeteer` со своим Chromium.
 * На Netlify и Vercel -- `puppeteer-core` с бинарником из
 * `@sparticuz/chromium-min`, который качается один раз при холодном старте
 * функции, а не лежит в бандле: полный Chromium не пролез бы в лимит
 * размера функции.
 */

let cachedBrowser: import('puppeteer-core').Browser | null = null;

async function getBrowser() {
  if (cachedBrowser && cachedBrowser.connected) return cachedBrowser;

  const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL);

  if (isServerless) {
    const { default: chromium } = await import('@sparticuz/chromium-min');
    const puppeteer = await import('puppeteer-core');
    const executablePath = await chromium.executablePath(
      'https://github.com/Sparticuz/chromium/releases/download/v131.0.1/chromium-v131.0.1-pack.tar',
    );
    cachedBrowser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath,
      headless: true,
    });
  } else {
    // Полный puppeteer -- только для локальной разработки, в прод-бандл не попадает
    // (на него нет статического импорта, и serverExternalPackages держит его вне webpack).
    const puppeteerFull = await import('puppeteer');
    cachedBrowser = (await puppeteerFull.launch({ headless: true })) as unknown as import('puppeteer-core').Browser;
  }

  return cachedBrowser;
}

/**
 * HTML-строка -> PNG. `maxHeight` -- только верхняя граница видимой области
 * (разные команды дают разную по длине карточку, например без плей-офф);
 * body заполняет собой весь вьюпорт фоном, так что `fullPage` без досужки
 * высоты даст один и тот же `maxHeight` для всех -- вместо этого после
 * рендера меряем настоящую высоту контента (`scrollHeight`) и ужимаем
 * вьюпорт под неё перед скриншотом.
 */
export async function renderHtmlToPng(html: string, width: number, maxHeight: number): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width, height: maxHeight, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const actualHeight = await page.evaluate(() => document.body.scrollHeight);
    await page.setViewport({ width, height: Math.min(actualHeight, maxHeight), deviceScaleFactor: 2 });
    const buffer = await page.screenshot({ type: 'png' });
    return Buffer.from(buffer);
  } finally {
    await page.close();
  }
}
