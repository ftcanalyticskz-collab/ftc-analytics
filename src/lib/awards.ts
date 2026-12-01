/**
 * Official FTC award taxonomy, following the Competition Manual's award
 * sections.
 *
 * The providers return a bare type string ("Inspire", "Think", "Winner"), which
 * says nothing about what kind of award it is or how significant the placement
 * was. This module classifies each one so the UI can group and rank them the
 * way the manual does, instead of printing a flat list of words.
 */

export type AwardCategory = 'mci' | 'attributes' | 'documentation' | 'tournament' | 'individual' | 'other';

export interface AwardMeta {
  category: AwardCategory;
  /** Canonical display name. */
  label: string;
  icon: string;
}

/**
 * Keys are matched case-insensitively against the provider's award type, which
 * is sometimes the short name ("Inspire") and sometimes the full one
 * ("Inspire Award").
 */
const CATALOG: Record<string, AwardMeta> = {
  // Machine, Creativity and Innovation
  inspire: { category: 'mci', label: 'Inspire Award', icon: '\u{1F3C5}' },
  design: { category: 'mci', label: 'Design Award', icon: '\u{1F4D0}' },
  control: { category: 'mci', label: 'Control Award', icon: '\u{1F39B}\u{FE0F}' },
  innovate: { category: 'mci', label: 'Innovate Award', icon: '\u{1F4A1}' },

  // Team attributes
  connect: { category: 'attributes', label: 'Connect Award', icon: '\u{1F91D}' },
  reach: { category: 'attributes', label: 'Reach Award', icon: '\u{1F30D}' },
  sustain: { category: 'attributes', label: 'Sustain Award', icon: '\u{1F331}' },
  motivate: { category: 'attributes', label: 'Motivate Award', icon: '\u{1F4E3}' },

  // Documentation
  think: { category: 'documentation', label: 'Think Award', icon: '\u{1F4D3}' },

  // Tournament outcomes
  winner: { category: 'tournament', label: 'Winning Alliance', icon: '\u{1F3C6}' },
  finalist: { category: 'tournament', label: 'Finalist Alliance', icon: '\u{1F948}' },

  // Individual recognition
  compass: { category: 'individual', label: 'Compass Award', icon: '\u{1F9ED}' },
  judges: { category: 'individual', label: "Judges' Choice Award", icon: '\u{2696}\u{FE0F}' },
  judgeschoice: { category: 'individual', label: "Judges' Choice Award", icon: '\u{2696}\u{FE0F}' },
  deansList: { category: 'individual', label: "Dean's List", icon: '\u{1F31F}' },
  // Название из ответа FIRST за 2025-26; чем оно было в прежних сезонах -- не домысливаем.
  firstleadership: { category: 'individual', label: 'FIRST Leadership Award', icon: '\u{1F9ED}' },
};

const CATEGORY_ORDER: AwardCategory[] = ['tournament', 'mci', 'attributes', 'documentation', 'individual', 'other'];

export const CATEGORY_LABEL: Record<AwardCategory, { en: string; ru: string }> = {
  tournament: { en: 'Tournament', ru: 'Турнирные' },
  mci: { en: 'Machine, Creativity & Innovation', ru: 'Робот и инновации' },
  attributes: { en: 'Team Attributes', ru: 'Качества команды' },
  documentation: { en: 'Documentation', ru: 'Документация' },
  individual: { en: 'Individual', ru: 'Индивидуальные' },
  other: { en: 'Other', ru: 'Прочие' },
};

/**
 * Приведение официального названия награды к ключу каталога.
 *
 * FIRST пишет название целиком и со всем, что к нему прицеплено: «Inspire
 * Award 2nd Place», «Innovate Award sponsored by RTX», «Winning Alliance -
 * Captain», и даже с тегами курсива вокруг слова FIRST. Место вручения и так
 * приходит отдельным полем `series`, спонсор к виду награды не относится, а
 * кресло в альянсе разбирает `allianceRole` -- всё это срезается, и остаётся
 * сама награда.
 */
function normalize(type: string): string {
  return type
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    // «Winning Alliance - Captain»: кресло отрезается, альянс остаётся.
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+sponsored by\b.*$/, '')
    .replace(/\s+(1st|2nd|3rd)\s+place\b.*$/, '')
    .replace(/\s+(semi-?)?finalists?\b.*$/, '')
    .replace(/\s*award\s*$/, '')
    .replace(/[^a-z]/g, '');
}

/** Названия, под которыми FIRST пишет то же, что в каталоге зовётся иначе. */
const ALIAS: Record<string, string> = {
  winningalliance: 'winner',
  finalistalliance: 'finalist',
  deanslist: 'deansList',
  firstdeanslist: 'deansList',
};

function resolve(type: string): string {
  const key = normalize(type);
  return ALIAS[key] ?? key;
}

export function awardMeta(type: string): AwardMeta {
  const key = resolve(type);
  if (CATALOG[key]) return CATALOG[key];

  // Unknown types still render; they just land in "Other" with a neutral icon.
  return { category: 'other', label: type, icon: '\u{1F396}\u{FE0F}' };
}

/**
 * Whether an award deserves top billing.
 *
 * A first-place Inspire is the highest honour in FTC, and a winning alliance is
 * the tournament result, so both are promoted. Placement is 1-indexed in the
 * provider data; for alliance awards it is the position on the alliance rather
 * than a ranking, so only the award type matters there.
 */
export function isMajor(type: string, placement: number): boolean {
  const meta = awardMeta(type);
  if (meta.category === 'tournament') return resolve(type) === 'winner';
  return resolve(type) === 'inspire' && placement === 1;
}

/**
 * Ordinal suffix for a judged placement.
 *
 * Judged awards (Inspire, Think, Connect, Innovate, Control, Design, Motivate)
 * are awarded 1st through 3rd. Alliance and individual awards are not ranked
 * that way, so they return null and render no placement badge.
 */
export function placementLabel(type: string, placement: number): string | null {
  const meta = awardMeta(type);
  if (meta.category === 'tournament' || meta.category === 'individual') return null;
  if (!placement || placement < 1 || placement > 3) return null;
  const suffix = placement === 1 ? 'st' : placement === 2 ? 'nd' : 'rd';
  return `${placement}${suffix}`;
}

export interface AllianceRole {
  /** Short code: WAC/WAP for winners, FAC/FAP for finalists. */
  code: 'WAC' | 'WAP' | 'FAC' | 'FAP';
  /** Full name, worded as FIRST words it. */
  label: { en: string; ru: string };
  /** The seat on the alliance, also as FIRST words it. */
  seat: { en: string; ru: string };
}

/**
 * Alliance role for a tournament award.
 *
 * The placement on these awards encodes the seat on the alliance, not a judged
 * ranking. FTC Events names them "Winning Alliance - Alliance Captain",
 * "- 1st Team Selected", "- 2nd Team Selected" and "- Backup Team", which is
 * verifiable against a team's page on ftc-events.firstinspires.org: team 32728
 * is listed there as "Winning Alliance - 1st Team Selected", i.e. placement 2.
 *
 * Collapsing everything past the captain into "partner" would be lossy for the
 * three-robot alliances of older seasons, so each seat is named separately.
 * None of them ever carries a 1st/2nd/3rd placement badge.
 */
export function allianceRole(type: string, placement: number): AllianceRole | null {
  const key = resolve(type);
  if (key !== 'winner' && key !== 'finalist') return null;

  const winning = key === 'winner';
  const captain = placement <= 1;

  const seat: AllianceRole['seat'] = captain
    ? { en: 'Alliance Captain', ru: 'Капитан альянса' }
    : placement === 2
      ? { en: '1st Team Selected', ru: 'Первый выбранный' }
      : placement === 3
        ? { en: '2nd Team Selected', ru: 'Второй выбранный' }
        : { en: 'Backup Team', ru: 'Запасная команда' };

  const family = winning
    ? { en: 'Winning Alliance', ru: 'Альянс-победитель' }
    : { en: 'Finalist Alliance', ru: 'Альянс-финалист' };

  return {
    code: winning ? (captain ? 'WAC' : 'WAP') : captain ? 'FAC' : 'FAP',
    label: {
      en: `${family.en} — ${seat.en}`,
      ru: `${family.ru} — ${seat.ru}`,
    },
    seat,
  };
}

/**
 * Короткий код награды -- для плашки рядом с номером команды.
 *
 * Голое «Finalist» не говорит, капитан это или выбранная команда, а голое
 * «Inspire» -- какое это место. В таблице рангов места мало, поэтому берём
 * коды, которыми в FTC и так говорят: WAC/WAP, FAC/FAP, INSP 1.
 */
const SHORT: Record<string, string> = {
  inspire: 'INSP',
  design: 'DESIGN',
  control: 'CTRL',
  innovate: 'INNOV',
  connect: 'CONNECT',
  reach: 'REACH',
  sustain: 'SUSTAIN',
  motivate: 'MOTIV',
  think: 'THINK',
  compass: 'COMPASS',
  judges: 'JUDGES',
  judgeschoice: 'JUDGES',
  deanslist: "DEAN'S",
};

export function awardCode(type: string, placement: number): string {
  const role = allianceRole(type, placement);
  if (role) return role.code;

  const key = normalize(type);
  const base = SHORT[key] ?? awardMeta(type).label.replace(/\s*Award$/, '').toUpperCase();
  return placementLabel(type, placement) ? `${base} ${placement}` : base;
}

export function categoryRank(category: AwardCategory): number {
  const index = CATEGORY_ORDER.indexOf(category);
  return index === -1 ? CATEGORY_ORDER.length : index;
}
