/**
 * Концепт `?concept`: та же страница, но тексты переписаны коротко (humanizer + ux-copy),
 * а на <html> стоит класс `concept`, под который в шаблоне собраны правки вида.
 * Замены точные: строка, которой больше нет в исходнике, просто не меняется.
 */

type Pair = [from: string, to: string];

const COMMON: Pair[] = [
  ['they are not provided or checked by <i>FIRST</i>.', '<i>FIRST</i> does not provide or check them.'],
  ['<span class="ln"><span>Where the teams</span></span><span class="ln"><span><span class="acc">come from.</span></span></span>', '<span class="ln"><span>Countries</span></span>'],
  [/* одна гарнитура: Sofia Sans, заголовки и цифры -- узкая */ 'family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700&', 'family=Sofia+Sans:wght@400..800&family=Sofia+Sans+Condensed:wght@600..800&'],
];

const RATING: Pair[] = [
  ['Ranked by penalty-free OPR: the points a robot adds to its alliance, penalties taken out.', 'npOPR is how many points a robot adds to its alliance, without fouls.'],
  ['Read from FIRST&rsquo;s own event records, through the last event played on', 'Results up to'],
  ['<small>with at least one scored match</small>', ''],
  ['<small>qualifiers, league play, championships</small>', ''],
  ['Six divisions. In each, the Inspire Award first to third and the winning alliance (WAC captain, WAP picks). <span class="g">Gold</span> marks a world title.',
    '<span class="g">Gold</span> marks the world champions.'],
  ['How many finished on each of the last ten days with any.', ''],
  ['The last events to be scored, each with the best robot that played it and its npOPR.', 'Best robot of each event, npOPR.'],
  ['The highest-scoring alliances of the season, penalties taken out. Each row is one alliance in one match, with what it beat.', 'Points without fouls.'],
  ['Penalty-free score ranks the match; fouls are points the other alliance gave away.', 'Ranked by score without fouls. Foul points come from the other alliance.'],
  ["The season's furthest marks, with every team behind them.", ''],
  ["c: 'Most matches won at one event without losing one.'", "c: 'Most wins in a row at one event.'"],
  ["c: 'Best penalty-free alliance score a team played in.'", "c: 'Best alliance score without fouls.'"],
  ["c: 'Best npAVG across one event.'", "c: 'Best average score at one event, fouls excluded.'"],
  ["c: 'Best auOPR at any event this season.'", "c: 'Best autonomous OPR at one event.'"],
  ["c: 'Driver-controlled OPR at the team\\u2019s best event.'", "c: 'TeleOp OPR at the team\\u2019s best event.'"],
  ['<span>Robot by phase</span><small>Who adds the most points in each part of the match</small>', '<span>By phase</span><small>Top OPR in autonomous, TeleOp and endgame</small>'],
  ['<span>Scoring and winning</span><small>The biggest totals and the longest streak</small>', '<span>Scores and streaks</span><small>Biggest totals and longest runs</small>'],
  ["'Houston seats are given out at championships across the world. Each row is a team that has already won its seat.'", "'Teams that have won a seat at the FIRST Championship in Houston.'"],
  ['the total counts every place the national championship holds.', 'the total is every place at the national championship.'],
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

type Page = 'rating' | 'team' | 'countries' | 'events' | 'event' | 'doc';

const HEAD = `<link rel="stylesheet" href="/ui3/concept.css">
<script defer src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js"></script>
</head>`;
const NOTE: Record<Exclude<Page, 'rating'>, string> = {
  team: 'Wrapped, one card for every event and one for the season.',
  doc: 'The same text in the new design.',
  countries: 'Every country on the map in its own flag.',
  events: 'Event types, field level, teams and favourites.',
  event: 'Scouting, compare and the simulator are still on the current page.',
};

export function conceptify(html: string, page: Page): string {
  let out = html
    .replace(/<html([^>]*)>/, `<html$1 class="concept" data-page="${page}">`)
    .replace('</head>', HEAD)
    // 3D-поля в концепте нет: на его месте карта мира.
    .replace(/<!--FIELD-->[\s\S]*?<!--\/FIELD-->/, '')
    .replace('<canvas id="field" aria-hidden="true"></canvas>', '<div class="hero3" id="hero3"></div>')
    .replace(/<p class="eyebrow">[\s\S]*?<\/p>/, '')
    .replace(/(href="\/en\/\d+)\/rating#events"/g, '$1/events"')
    // Знак сайта (как в Mark.tsx и icon.svg) вместо букв FTC; полное имя остаётся для скринридера.
    .replace(/<a class="brand"([^>]*)>FTC <span>Analytics<\/span><\/a>/, '<a class="brand"$1 aria-label="FTC Analytics"><svg viewBox="3 1 90 90" width="28" height="28" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="42" cy="40" r="28" stroke-width="9"></circle><path stroke-width="13" d="M62 60L86 84"></path><path stroke-width="7" d="M42 5V19M42 61V75M7 40H21M63 40H77"></path></svg>Analytics</a>')
    .replace('&#8981;</span>', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4.5 4.5"></path></svg></span>')
    .replace('</body>', '<script type="module" src="/ui3/main.js"></script></body>');
  // Две иконки контактов остаются в разметке как источник адресов, на экране их заменяет одна кнопка.
  out = out.replace(/<\/div>\s*<\/header>/, '<button class="bar-f" type="button" aria-haspopup="dialog" aria-label="Favourites"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8z"/></svg><b hidden></b></button><button class="bar-c" type="button" aria-haspopup="dialog">Contact</button></div></header>');
  // Флаги 40 px мылят на плотных экранах.
  out = out.replace(/(\/flags\/[^"'`]*?)-40\.png/g, '$1-80.png');
  if (page !== 'rating') {
    out = out.replace('<main id="main">', `<main id="main"><div class="cc-ban"><b>Concept</b> <span>${NOTE[page]}</span> <a class="cc-live" href="?">Open the current page</a></div>`);
  }
  out = swap(out, COMMON);
  if (page === 'rating') out = swap(out, RATING);
  if (page === 'team') out = swap(out, TEAM);
  return out;
}
