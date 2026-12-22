/**
 * Концепт `?concept`: та же страница, но тексты переписаны коротко (humanizer + ux-copy),
 * а на <html> стоит класс `concept`, под который в шаблоне собраны правки вида.
 * Замены точные: строка, которой больше нет в исходнике, просто не меняется.
 */

type Pair = [from: string, to: string];

const COMMON: Pair[] = [
  ['they are not provided or checked by <i>FIRST</i>.', '<i>FIRST</i> does not provide or check them.'],
];

const RATING: Pair[] = [
  ['Ranked by penalty-free OPR: the points a robot adds to its alliance, penalties taken out.', 'Ranked by npOPR: the points a robot adds to its alliance, fouls excluded.'],
  ['Read from FIRST&rsquo;s own event records, through the last event played on', 'FIRST event data up to'],
  ['<small>with at least one scored match</small>', '<small>with a scored match</small>'],
  ['<small>qualifiers, league play, championships</small>', '<small>qualifiers, leagues and championships</small>'],
  ['Six divisions. In each, the Inspire Award first to third and the winning alliance (WAC captain, WAP picks). <span class="g">Gold</span> marks a world title.',
    'Inspire Award top three and the winning alliance from each division. <span class="g">Gold</span> marks the world champions.'],
  ['How many finished on each of the last ten days with any.', 'Events finished per day, last ten event days.'],
  ['The last events to be scored, each with the best robot that played it and its npOPR.', 'Latest results, with each event&rsquo;s top robot by npOPR.'],
  ['The highest-scoring alliances of the season, penalties taken out. Each row is one alliance in one match, with what it beat.', 'The season&rsquo;s highest alliance scores, fouls excluded.'],
  ['Penalty-free score ranks the match; fouls are points the other alliance gave away.', 'Ranked by score without fouls. Foul points come from the other alliance.'],
  ["The season's furthest marks, with every team behind them.", 'The leaders, with the teams closest behind.'],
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
  ['Events that will hand out the remaining seats, soonest first.', 'Events still to award seats, soonest first.'],
  ["n: `Read from ${D.teams.toLocaleString('en-US')} teams and ${D.alliances.toLocaleString('en-US')} alliance-matches`", "n: `${D.teams.toLocaleString('en-US')} teams \u00b7 ${D.alliances.toLocaleString('en-US')} alliance scores`"],
  ["'Season bests, with the teams closest behind.'", "'The leaders, with the teams closest behind.'"],
];

const TEAM: Pair[] = [
  ['<p class="le-h">No scored match yet</p>', '<p class="le-h">No scored matches on record</p>'],
  ['has not played a scored match this season.', 'has no scored matches in our data this season.'],
  ['Results for this season are not loaded into the site yet &mdash; the events are listed from FIRST.', 'Match results for this season aren&rsquo;t loaded yet. The events below come from FIRST.'],
  ['awards, every season</span>', 'awards, all seasons</span>'],
  ['<span class="note">partners this season</span>', '<span class="note">alliance partners this season</span>'],
  ['<span class="note">most faced this season</span>', '<span class="note">most-faced opponents this season</span>'],
  ['<span class="note">record by season</span>', '<span class="note">win&ndash;loss by season</span>'],
  ['<small>qualification</small>', '<small>qual matches</small>'],
  [' qualification</small>', ' qual matches</small>'],
  ['<small>penalty-free</small>', '<small>no fouls</small>'],
  ['npOPR &middot; best event', 'npOPR, best event'],
];

/** Баннер концепта на профиле команды: что изменено против живой страницы. */
const TEAM_BANNER = `<div class="cc-ban cc-ban-t"><b>CONCEPT</b> Not the live site: the team page with tighter type and plain copy.
  <details class="cc-det"><summary class="cc-chg">What&rsquo;s changed <span>4</span><em>4 new</em></summary><ol class="cc-list cc-list-s">
  <li><i class="n">New</i><b>One type scale</b><span>Ten text sizes instead of 34; nothing under 11 px.</span></li>
  <li><i class="n">New</i><b>Readable season pill</b><span>White on a deeper red: contrast 5.2:1, was 3.25:1.</span></li>
  <li><i class="n">New</i><b>Plain copy</b><span>Section notes and empty states rewritten short and exact.</span></li>
  <li><i class="n">New</i><b>Fewer radii</b><span>Corners on a 2/4/8/12/16 scale instead of 16 values.</span></li>
  </ol></details>
  <a href="?">Open the current page</a></div>`;

function swap(html: string, pairs: Pair[]): string {
  for (const [from, to] of pairs) html = html.split(from).join(to);
  return html;
}

export function conceptify(html: string, page: 'rating' | 'team'): string {
  let out = html.replace(/<html([^>]*)>/, (m, a: string) => (/class=/.test(a) ? m.replace(/class="/, 'class="concept ') : `<html${a} class="concept">`));
  out = swap(out, COMMON);
  out = swap(out, page === 'rating' ? RATING : TEAM);
  if (page === 'team') out = out.replace(/<main id="main">/, `<main id="main">${TEAM_BANNER}`);
  return out;
}
