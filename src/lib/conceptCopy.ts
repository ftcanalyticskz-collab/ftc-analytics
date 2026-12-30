/**
 * Вид сайта: та же страница, но тексты переписаны коротко (humanizer + ux-copy),
 * а на <html> стоит класс `concept`, под который в шаблоне собраны правки вида.
 * Замены точные: строка, которой больше нет в исходнике, просто не меняется.
 */

type Pair = [from: string, to: string];

const COMMON: Pair[] = [
  ['they are not provided or checked by <i>FIRST</i>.', '<i>FIRST</i> does not provide or check them.'],
  ['<span class="ln"><span>Where the teams</span></span><span class="ln"><span><span class="acc">come from.</span></span></span>', '<span class="ln"><span>Countries</span></span>'],
];

const RATING: Pair[] = [
  ['World rankings', 'All teams'],
  ['<span class="ln"><span>Every FTC team,</span></span><span class="ln"><span><span class="acc">ranked.</span></span></span>', '<span class="ln"><span>World</span></span><span class="ln"><span><span class="acc">ranking</span></span></span>'],
  ['<dt>Teams ranked</dt>', '<dt>teams</dt>'],
  ['<dt>Events counted</dt>', '<dt>events played</dt>'],
  ['Ranked by penalty-free OPR: the points a robot adds to its alliance, penalties taken out.', 'npOPR is how many points a robot adds to its alliance, without fouls.'],
  ['Read from FIRST&rsquo;s own event records, through the last event played on', 'Results up to'],
  ['<small>with at least one scored match</small>', ''],
  ['<small>qualifiers, league play, championships</small>', ''],
  ['Six divisions. In each, the Inspire Award first to third and the winning alliance (WAC captain, WAP picks). <span class="g">Gold</span> marks a world title.',
    '<span class="g">Gold</span> marks the world champions.'],
  ['How many finished on each of the last ten days with any.', ''],
  ['<h3>Events a day</h3>', '<h3>Events a day</h3><a class="op-e" href="events">Open events</a>'],
  ['The highest-scoring alliances of the season, penalties taken out. Each row is one alliance in one match, with what it beat.', ''],
  ['Penalty-free score ranks the match; fouls are points the other alliance gave away.', 'Ranked by score without fouls. Foul points come from the other alliance.'],
  ["The season's furthest marks, with every team behind them.", ''],
  ["c: 'Most matches won at one event without losing one.'", "c: 'Most wins in a row at one event.'"],
  ["c: 'Best penalty-free alliance score a team played in.'", "c: 'Best alliance score without fouls.'"],
  ["c: 'Best npAVG across one event.'", "c: 'Best average score at one event, fouls excluded.'"],
  ["c: 'Best auOPR at any event this season.'", "c: 'Best autonomous OPR at one event.'"],
  ["c: 'Driver-controlled OPR at the team\\u2019s best event.'", "c: 'TeleOp OPR at the team\\u2019s best event.'"],
  ['<span>Robot by phase</span><small>Who adds the most points in each part of the match</small>', '<span>By phase</span><small>Top OPR in autonomous, TeleOp and endgame</small>'],
  ['<span>Scoring and winning</span><small>The biggest totals and the longest streak</small>', '<span>Scores and streaks</span><small>Biggest totals and longest runs</small>'],
  ['the total counts every place the national championship holds.', 'the total is every place at the national championship.'],
  ['alliances scored`', 'alliance scores, fouls not counted`'],
  ['</svg>Qualified: Worlds', '</svg>Worlds'],
  ['</svg>Qualified: Nationals', '</svg>Nationals'],
  ['<div><dt>Record</dt>', '<div><dt>Qual record</dt>'],
  ['<dt>Best match</dt>', '<dt>Best qual score</dt>'],
  ['<dt>Average</dt>', '<dt>Average score</dt>'],
  ['role="button">Record<span', 'role="button">Qual record<span'],
  ['Events that will hand out the remaining seats, soonest first.', 'Events still to award seats, soonest first.'],
  ["n: `Read from ${D.teams.toLocaleString('en-US')} teams and ${D.alliances.toLocaleString('en-US')} alliance-matches`", "n: `${D.teams.toLocaleString('en-US')} teams \u00b7 ${D.alliances.toLocaleString('en-US')} alliance scores`"],
  ["'Season bests, with the teams closest behind.'", "''"],
];

const TEAM: Pair[] = [
  ['awards, every season</span>', 'awards, all seasons</span>'],
  ['<span class="note">partners this season</span>', '<span class="note">alliance partners this season</span>'],
  ['<span class="note">most faced this season</span>', '<span class="note">most-faced opponents this season</span>'],
  ['<span class="note">record by season</span>', '<span class="note">win&ndash;loss by season</span>'],
  ['<small>qualification</small>', '<small>qual matches</small>'],
  [' qualification</small>', ' qual matches</small>'],
  ['<small>penalty-free</small>', '<small>no fouls</small>'],
  ['npOPR &middot; best event', 'npOPR, best event'],
];

function swap(html: string, pairs: Pair[]): string {
  for (const [from, to] of pairs) html = html.split(from).join(to);
  return html;
}

type Page = 'rating' | 'team' | 'countries' | 'events' | 'event' | 'favourites' | 'clock' | 'news' | 'doc';

/** The site's styles and scripts. A build puts their hash in the address (`next.config.mjs`), so a browser keeps them until they change. */
export const UI = process.env.UI_VERSION ? `/v/${process.env.UI_VERSION}/ui3` : '/ui3';

const HEAD = `<script>try { if (localStorage.getItem('theme') === 'light') document.documentElement.classList.add('light'); } catch { /* private mode: dark */ }</script>
<link rel="preload" href="${UI}/f/oswald-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${UI}/f/roboto-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${UI}/concept.css">
<script defer src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js" integrity="sha384-g4NTh/Iv5PPU4xPyhEWqPcwtNXOvdaDI8LLnyYfyNZOjKJeYQyjzQ9X5275eBjpt" crossorigin="anonymous"></script>
</head>`;

/** The template's styles on the concept's scale: whole sizes, nothing under 12 px, one corner radius. */
const SIZE: Record<string, number> = { '9': 12, '9.5': 12, '10': 12, '10.5': 12, '11': 14, '11.5': 14, '12': 14, '12.5': 14, '13.5': 14, '14.5': 16 };
const scale = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, (css) => css
  .replace(/(font(?:-size)?:[^;{}]*?)\b(9\.5|10\.5|11\.5|12\.5|13\.5|14\.5|9|10|11|12)px/g, (_, a: string, n: string) => `${a}${SIZE[n]}px`)
  .replace(/(border-radius: )(?:8|10|20)px;/g, (_, a: string) => `${a}6px;`));

export function conceptify(html: string, page: Page): string {
  // The bottom menu of touch screens needs a season; team and event pages also get the way back to their list.
  const dock = /data-season="(\d{4})"/.exec(html)?.[1], up = page === 'team' ? 'rating' : page === 'event' ? 'events' : '';
  let out = scale(html)
    .replace(/<html([^>]*)>/, `<html$1 class="concept${dock ? ` has-dock${up ? ' nv-in' : ''}` : ''}" data-page="${page}">`)
    .replace('</head>', HEAD)
    // 3D-поля в концепте нет: на его месте карта мира.
    .replace(/<!--FIELD-->[\s\S]*?<!--\/FIELD-->/, '')
    .replace('<canvas id="field" aria-hidden="true"></canvas>', '<div class="hero3" id="hero3"></div>')
    .replace(/<p class="eyebrow">[\s\S]*?<\/p>/, '')
    .replace(/(href="\/en\/\d+)\/rating#events"/g, '$1/events"')
    // Знак сайта (как в Mark.tsx и icon.svg) вместо букв FTC; полное имя остаётся для скринридера.
    .replace(/<a class="brand"([^>]*)>FTC <span>Analytics<\/span><\/a>/, '<a class="brand"$1 aria-label="FTC Analytics"><svg viewBox="3 1 90 90" width="28" height="28" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="42" cy="40" r="28" stroke-width="9"></circle><path stroke-width="13" d="M62 60L86 84"></path><path stroke-width="7" d="M42 5V19M42 61V75M7 40H21M63 40H77"></path></svg>Analytics</a>')
    .replace('&#8981;</span>', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4.5 4.5"></path></svg></span>')
    .replace('</head>', '<link rel="icon" href="/icon.svg" type="image/svg+xml"></head>')
    .replace('</body>', `<script type="module" src="${UI}/main.js"></script></body>`);
  // Поиск стоит после разделов: так же, как его видно на экране.
  out = out.replace(/(<div class="search" id="hfind"[\s\S]*?)(<button class="menu-b"[\s\S]*?<\/nav>)/, '$2\n    $1');
  // Две иконки контактов остаются в разметке как источник адресов, на экране их заменяет одна кнопка.
  out = out.replace(/<\/div>\s*<\/header>/, '<button class="bar-t" type="button" aria-label="Light theme" title="Light theme"><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"></path></svg><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"></path></svg></button><button class="bar-c" type="button" aria-haspopup="dialog">Contact</button></div></header>');
  out = out.replace(/(<nav class="tabs"[\s\S]*?)(\s*<\/nav>)/, '$1\n      <a class="tab tab-f" href="/en/' + (/data-season="(\d{4})"/.exec(html)?.[1] ?? '2026') + '/favourites"' + (page === 'favourites' ? ' aria-current="page"' : '') + '>Favourites<b hidden></b></a>$2');
  if (page === 'news') out = out.replace(/(<a class="tab" href="[^"]*\/news")/, '$1 aria-current="page"');
  // Логотип ведёт на главную, «Rating» -- сразу к таблице.
  out = out.replace(/href="(\/en\/\d{4}\/rating)"/g, 'href="$1#board"');
  if (page !== 'rating') out = out.replace('<a class="brand" href="#main"', `<a class="brand" href="/en/${/data-season="(\d{4})"/.exec(html)?.[1] ?? '2026'}/rating"`);
  out = out.replace(/(<a class="brand"[\s\S]*?<\/svg>)Analytics<\/a>/, `$1<span class="wm">Analytics</span></a><span class="bt" aria-hidden="true"></span><div class="hop"><button type="button" data-hop="-1" aria-label="Back" title="Back" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"></path></svg></button><button type="button" data-hop="1" aria-label="Forward" title="Forward" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5"></path></svg></button></div>`);
  if (dock && up) out = out.replace('<a class="brand"', `<a class="nv-b" href="/en/${dock}/${up}" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5L7.5 12l7 7"></path></svg></a><a class="brand"`);
  // Флаги 40 px мылят на плотных экранах.
  out = out.replace(/(\/flags\/[^"'`]*?)-40\.png/g, '$1-80.png');
  out = swap(out, COMMON);
  if (page === 'rating') out = swap(out, RATING);
  if (page === 'team') out = swap(out, TEAM);
  // Commas and full stops instead of middle dots and long dashes.
  return out.replace(/<i>&middot;<\/i>/g, '<i></i>').replace(/&middot; vs /g, 'vs ').replace(/( ?)(&middot;|\u00b7) /g, ', ').replace(/Playoff &mdash;/g, 'No playoffs').replace('</b> &mdash; how many', '</b>: how many').replace(/that data &mdash; (<i>FIRST)/g, 'that data. $1')
    .replace('Everything calculated from them &mdash; OPR, npOPR (OPR with penalties taken out), rankings, records &mdash; is computed here and is not provided', 'OPR, npOPR (OPR without penalties), rankings and records are calculated here from that data and are not provided');
}
