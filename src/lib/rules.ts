import manual from '@/data/biobuzz-rules.json';

/**
 * The game manual, as rules you can look things up in.
 *
 * Parsed from the published PDF rather than retyped, so every line here is the
 * manual's own wording and carries its rule number. That is the whole point: an
 * answer about the rules is worth nothing without the rule it came from, and a
 * paraphrase from memory is how a team ends up building to a limit that moved.
 *
 * The version is part of the data. Team Updates revise the manual during the
 * season, and a rules page that cannot say which revision it is quoting is a
 * rules page nobody should trust.
 */

export interface Rule {
  /** `G205`, `R501` -- the number people cite. */
  id: string;
  title: string;
  text: string;
}

export interface RuleSection {
  prefix: string;
  label: string;
  /** What this group of rules is for, in one line. */
  blurb: string;
}

/**
 * The manual's own lettering.
 *
 * FIRST groups rules by first letter, and the letters are stable across
 * seasons: G is gameplay, R is the robot, T is the tournament.
 */
export const RULE_SECTIONS: RuleSection[] = [
  { prefix: 'G', label: 'Gameplay', blurb: 'What robots and drivers may do during a match, and the penalties for what they may not.' },
  { prefix: 'R', label: 'Robot', blurb: 'Size, weight, parts, electronics and everything inspection checks.' },
  { prefix: 'T', label: 'Tournament', blurb: 'How an event runs: matches, alliance selection, rankings and the bracket.' },
  { prefix: 'E', label: 'Event conduct', blurb: 'Safety, behaviour and what is expected of everyone in the venue.' },
  { prefix: 'A', label: 'Awards', blurb: 'What each award is for and how teams are considered for it.' },
  { prefix: 'I', label: 'Introduction', blurb: 'The season, the game and how the manual itself works.' },
  { prefix: 'C', label: 'Other', blurb: 'Everything the manual does not group elsewhere.' },
];

const DATA = manual as { version: string; season: number; game: string; rules: Rule[] };

export const RULES: Rule[] = DATA.rules;
export const MANUAL_VERSION = DATA.version;
export const MANUAL_GAME = DATA.game;
export const MANUAL_SEASON = DATA.season;

/**
 * The rules about the robot game.
 *
 * G is what may be done during a match and R is the robot that does it --
 * between them, the game, the robot and the field. The other 77 are the
 * portfolio, the judging, conduct in the venue, registration and the shape of
 * the bracket: real rules, and not what anyone opens a game guide to look up.
 * They are still here, one chip away; they are just not what it opens on.
 */
export const GAME_RULE_PREFIXES = ['G', 'R'] as const;

export const GAME_RULES: Rule[] = RULES.filter((rule) =>
  GAME_RULE_PREFIXES.some((prefix) => rule.id.startsWith(prefix)),
);

export function rulesInSection(prefix: string): Rule[] {
  return RULES.filter((rule) => rule.id.startsWith(prefix));
}

export function ruleById(id: string): Rule | null {
  const wanted = id.trim().toUpperCase();
  return RULES.find((rule) => rule.id === wanted) ?? null;
}

/**
 * Find rules by number or by words.
 *
 * A number typed in full wins outright -- someone who types "G205" wants G205,
 * not every rule that mentions it. Otherwise every term has to appear
 * somewhere in the rule, and a hit in the title outranks one buried in the
 * body, because the title is what the rule is about.
 */
export function searchRules(query: string, limit = 40): Rule[] {
  const text = query.trim().toLowerCase();
  if (text.length < 2) return [];

  const exact = RULES.filter((rule) => rule.id.toLowerCase() === text);
  if (exact.length > 0) return exact;

  const terms = text.split(/\s+/).filter(Boolean);

  return RULES.map((rule) => {
    const id = rule.id.toLowerCase();
    const title = rule.title.toLowerCase();
    const body = rule.text.toLowerCase();

    let score = 0;
    for (const term of terms) {
      if (id.includes(term)) score += 8;
      else if (title.includes(term)) score += 4;
      else if (body.includes(term)) score += 1;
      else return { rule, score: -1 };
    }
    return { rule, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.rule.id.localeCompare(b.rule.id))
    .slice(0, limit)
    .map((entry) => entry.rule);
}
