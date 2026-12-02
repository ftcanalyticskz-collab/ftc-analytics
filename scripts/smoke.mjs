#!/usr/bin/env node
/**
 * Smoke tests: does every page still come up, and does it hold what it should.
 *
 *   npm run smoke                 -- against http://localhost:3000
 *   npm run smoke -- --prod       -- against the live site
 *   npm run smoke -- <base-url>
 *
 * Deliberately dependency-free and deliberately shallow. It does not test the
 * numbers -- those come from a provider and change hourly -- it tests that a
 * route answers, that it rendered its own content, and that it is not quietly
 * showing an error state. That is the class of breakage that actually happens
 * here: a bad import, a renamed dictionary key, a provider shape change.
 *
 * Why the HTML is stripped before matching: every page ships the whole
 * translation dictionary inside its payload, so a plain substring search finds
 * phrases that are nowhere on the screen. Searching the raw HTML for "season
 * figures could not be loaded" reports a degraded home page on a perfectly
 * healthy one. Scripts are removed first, so a match means the text is really
 * in the markup the reader sees.
 */

const argv = process.argv.slice(2);
const base =
  argv.find((a) => a.startsWith('http')) ??
  (argv.includes('--prod') ? 'https://celestial.org.kz' : 'http://localhost:3000');

const TIMEOUT_MS = 90_000;

/**
 * `want` must appear in the visible markup, `avoid` must not.
 *
 * Both are matched after scripts are stripped, so they cannot be satisfied by
 * the embedded dictionary or by any other serialised data.
 */
const CHECKS = [
  // Корень уводит на рейтинг команд, а не на прежний лендинг: «Active teams»
  // там больше нет, и ждать её -- значит каждый прогон врать красным.
  { path: '/', want: ['FTC ANALYTICS', 'Team Rating'], avoid: ['could not be loaded'] },
  { path: '/events', want: ['Events', 'on the calendar'] },
  { path: '/events?tab=upcoming', want: ['Upcoming'] },
  { path: '/teams', want: ['Team Rating', 'World rankings'] },
  { path: '/teams/32728', want: ['Celestial'] },
  // Место в мире и разбор OPR живут на вкладке статистики, а не на обзоре.
  { path: '/teams/32728?tab=stats', want: ['World standing', 'OPR breakdown'] },
  { path: '/teams/32728?tab=matches', want: ['Celestial'] },
  { path: '/events/2026/KZBUQ?tab=advance', want: ['Who advances', 'Inspire'] },
  { path: '/events?q=astana', want: ['Events', 'Astana'] },
  { path: '/compare', want: ['Team comparison', 'Add a team'] },
  { path: '/compare?teams=32728,21229', want: ['Team comparison', 'npOPR', 'Win rate', '32728', '21229'] },
  { path: '/predictions', want: ['Predictions', 'Alliance simulator'] },
  { path: '/records', want: ['Season Records'] },
  { path: '/hub', want: ['Team Hub'] },
  { path: '/scouting', want: ['Scouting'] },
  // /robogame-guide убран в parked/ -- проверять нечего, пока не вернут.
  { path: '/legal', want: ['Legal'] },
  { path: '/about', want: ['About'] },
  { path: '/api-docs', want: ['API'] },
  { path: '/events/2026/KZASN1', want: ['AI & Digital Bridge Cup'] },

  // The shapes that are easy to break and silent when broken.
  // An unknown number must render the shell rather than throw; FTC Scout has
  // a row for almost any number, so this is not an error page.
  { path: '/teams/99999', want: ['99999'] },
  // Адрес без языка уводится на /en/..., а тот -- на /en/{сезон}/...:
  // сезон теперь часть пути, и 404 отдаёт уже конечный адрес.
  { path: '/this-route-does-not-exist', status: [307, 308] },
  { path: '/en/this-route-does-not-exist', status: [307, 308] },
  { path: '/en/2026/this-route-does-not-exist', status: 404 },
  { path: '/my-team', status: [200, 307, 308] },

  // APIs answer JSON, so they are checked on the body as-is.
  { path: '/api/search?q=32728&season=2026', json: (body) => body.teams?.some((t) => t.number === 32728) },
  { path: '/api/simulate?season=2026&red=32728&blue=21062', json: (body) => typeof body.red?.win === 'number' },
  { path: '/api/watchlist', json: (body) => Array.isArray(body.teams) },
  { path: '/api/diag', json: (body) => body.overview?.ok === true },
  { path: '/api/avatar/32728?season=2026', contentType: /^image\// },
];

/**
 * What a reader can actually see, normalised.
 *
 * Scripts, styles and comments go first -- that is what keeps the embedded
 * translation dictionary from satisfying a search. Then entities are decoded,
 * because "AI & Digital Bridge Cup" is `AI &amp; Digital` in the markup, and
 * the whole thing is lowercased, because several headings are uppercase only
 * through CSS: the home page's hero reads "FTC Analytics" in the HTML and
 * "FTC ANALYTICS" on screen.
 */
function visibleMarkup(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .toLowerCase();
}

const results = [];

for (const check of CHECKS) {
  const url = `${base}${check.path}`;
  const started = Date.now();
  const problems = [];

  try {
    const response = await fetch(url, {
      redirect: check.status ? 'manual' : 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const expected = check.status ?? 200;
    const allowed = Array.isArray(expected) ? expected : [expected];
    if (!allowed.includes(response.status)) {
      problems.push(`status ${response.status}, wanted ${allowed.join(' or ')}`);
    }

    if (check.contentType) {
      const type = response.headers.get('content-type') ?? '';
      if (!check.contentType.test(type)) problems.push(`content-type ${type}`);
    } else if (check.json) {
      const body = await response.json().catch(() => null);
      if (!body) problems.push('body is not JSON');
      else if (!check.json(body)) problems.push(`JSON did not match: ${JSON.stringify(body).slice(0, 160)}`);
    } else if (check.want || check.avoid) {
      const markup = visibleMarkup(await response.text());
      for (const text of check.want ?? []) {
        if (!markup.includes(text.toLowerCase())) problems.push(`missing "${text}"`);
      }
      for (const text of check.avoid ?? []) {
        if (markup.includes(text.toLowerCase())) problems.push(`should not contain "${text}"`);
      }
    }
  } catch (error) {
    problems.push(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }

  const ms = Date.now() - started;
  results.push({ path: check.path, ms, problems });
  const mark = problems.length === 0 ? 'ok  ' : 'FAIL';
  console.log(`${mark} ${String(ms).padStart(6)}ms  ${check.path}`);
  for (const problem of problems) console.log(`          ${problem}`);
}

const failed = results.filter((r) => r.problems.length > 0);
const slowest = [...results].sort((a, b) => b.ms - a.ms).slice(0, 3);

console.log(`\n${results.length - failed.length}/${results.length} passed against ${base}`);
console.log(`slowest: ${slowest.map((r) => `${r.path} ${r.ms}ms`).join(', ')}`);

if (failed.length > 0) {
  console.log(`\nfailed: ${failed.map((r) => r.path).join(', ')}`);
  process.exit(1);
}
