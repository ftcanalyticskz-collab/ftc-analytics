#!/usr/bin/env node
/**
 * Обход всего сайта: каждая страница, каждая вкладка, оба языка.
 *
 *   node scripts/audit.mjs [base]
 *
 * Smoke проверяет, что ключевые страницы живы. Это проверяет, что живо
 * **всё**: любая вкладка, на которую можно нажать, и обе языковые версии
 * каждой из них. Нужен именно обход, а не выборка: ломается обычно то, на что
 * никто не смотрел.
 */
const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/+$/, '');
const LANGS = ['ru', 'en'];

/** Турнир и команда с настоящими данными: по ним проверяются вкладки. */
const SEASON = 2026;
const EVENT = 'KZBUQ';
const TEAM = '32728';

/** Страницы без сезона в адресе. */
const SEASONLESS = ['/about', '/api-docs', '/legal'];

const PAGES = [
  '',
  '/teams',
  `/teams/${TEAM}`,
  `/teams/${TEAM}?tab=stats`,
  `/teams/${TEAM}?tab=matches`,
  `/teams/${TEAM}?tab=awards`,
  '/events',
  '/events?tab=upcoming',
  '/events?tab=recent',
  '/events?tab=championship',
  '/events?tab=all',
  `/events/${EVENT}`,
  `/events/${EVENT}?tab=playoff`,
  `/events/${EVENT}?tab=bracket`,
  `/events/${EVENT}?tab=rankings`,
  `/events/${EVENT}?tab=insights`,
  `/events/${EVENT}?tab=awards`,
  `/events/${EVENT}?tab=advance`,
  `/events/${EVENT}?tab=teams`,
  '/predictions',
  '/compare',
  `/compare?teams=${TEAM},21229`,
  '/records',
  '/robogame-guide',
  '/match-calc',
  '/hub',
  '/my-team',
  '/scouting',
  '/about',
  '/api-docs',
  '/legal',
];

/** Маршруты без языка: они не переезжали. */
const RAW = [
  '/robots.txt',
  '/sitemap.xml',
  '/api/search?q=32728&season=2026',
  '/api/watchlist',
  '/api/diag',
  `/api/avatar/${TEAM}`,
  '/api/simulate?season=2026&red=32728&blue=21062',
  `/api/recap/2026/${TEAM}`,
  '/api/recap/event/2026/KZBUQ',
  '/cover',
  '/opengraph-image',
];

/**
 * Адрес страницы: язык, затем сезон.
 *
 * Сезон стоит в пути, а не параметром -- иначе CDN считает ключ кэша без него
 * и отдаёт один сезон вместо другого. Обход ходит по тем же адресам, что и
 * ссылки на сайте, чтобы ловить ровно то, что увидит человек.
 */
function pageUrl(lang, path) {
  const [bare] = path.split('?');
  return SEASONLESS.includes(bare) ? `/${lang}${path}` : `/${lang}/${SEASON}${path}`;
}

const failures = [];
let checked = 0;

async function check(path, { expectHtml = true } = {}) {
  const url = `${base}${path}`;
  const started = Date.now();

  try {
    const response = await fetch(url, { redirect: 'follow' });
    const ms = Date.now() - started;
    checked += 1;

    if (!response.ok) {
      failures.push(`${path} -> ${response.status}`);
      return;
    }

    if (expectHtml) {
      const body = await response.text();
      // Экран ошибки Next отдаётся с кодом 200, поэтому статуса мало.
      if (/Application error|Unhandled Runtime Error|__NEXT_ERROR/.test(body)) {
        failures.push(`${path} -> отдал экран ошибки`);
        return;
      }
      if (body.length < 800) {
        failures.push(`${path} -> подозрительно пустой ответ (${body.length} байт)`);
        return;
      }
    }

    if (ms > 30000) failures.push(`${path} -> ${ms}ms, слишком долго`);
  } catch (error) {
    failures.push(`${path} -> ${error.message}`);
  }
}

for (const lang of LANGS) {
  for (const page of PAGES) {
    await check(pageUrl(lang, page));
  }
}

for (const path of RAW) {
  await check(path, { expectHtml: false });
}

console.log(`\nпроверено адресов: ${checked}`);
if (failures.length === 0) {
  console.log('всё отвечает');
} else {
  console.log(`не работает: ${failures.length}`);
  for (const line of failures) console.log('  ' + line);
  process.exitCode = 1;
}
