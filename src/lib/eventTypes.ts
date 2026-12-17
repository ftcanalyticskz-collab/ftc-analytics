/**
 * Event types, grouped the way FTC actually separates them.
 *
 * The provider publishes raw enum names -- `DemoExhibition`, `FIRSTChampionship`,
 * `NonAdvancement` -- which are neither readable nor ordered, and a flat list of
 * them forces a choice of exactly one. What people want is "official events
 * only", or "everything except scrimmages", which is a group of types rather
 * than one of them.
 *
 * A type the provider sends that is not listed here still appears, under Other:
 * the catalog is FIRST's to change, and an unknown value must not vanish from
 * the filter.
 */

export type EventGroupId = 'official' | 'nonOfficial' | 'social' | 'other';

export interface EventTypeOption {
  /** The raw value, as the provider sends it. */
  value: string;
  /** Readable name. */
  label: string;
  group: EventGroupId;
}

/** Known types, in the order they are worth reading. */
const KNOWN: EventTypeOption[] = [
  { value: 'Scrimmage', label: 'Scrimmage', group: 'nonOfficial' },
  { value: 'NonAdvancement', label: 'Non-advancing event', group: 'nonOfficial' },

  { value: 'LeagueMeet', label: 'League Meet', group: 'official' },
  { value: 'Qualifier', label: 'Qualifying Tournament', group: 'official' },
  { value: 'LeagueTournament', label: 'League Tournament', group: 'official' },
  { value: 'Championship', label: 'National Championship', group: 'official' },
  { value: 'FIRSTChampionship', label: 'FIRST Championship', group: 'official' },
  { value: 'SuperQualifier', label: 'Super Qualifier', group: 'official' },

  { value: 'Kickoff', label: 'Kickoff', group: 'social' },
  { value: 'DemoExhibition', label: 'Demo / Exhibition', group: 'social' },
  { value: 'VolunteerSignup', label: 'Volunteer Signup', group: 'social' },
];

/**
 * Ключ, по которому тип узнаётся.
 *
 * Провайдер шлёт то сырое имя перечисления (`LeagueMeet`), то читаемое
 * (`League Meet`) -- в одном и том же сезоне, от турнира к турниру. Оба должны
 * попадать в свою группу, иначе чемпионат мира стоит в «Прочем» и кнопка
 * «Официальные турниры» его не берёт.
 */
function key(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, '');
}

/** Читаемое имя обратно к имени перечисления, чтобы словари ниже знали одно. */
function canonical(value: string): string {
  return key(BY_VALUE.get(key(value))?.value ?? value);
}

const BY_VALUE = new Map(KNOWN.flatMap((option) => [
  [key(option.value), option] as const,
  [key(option.label), option] as const,
]));

export const GROUP_ORDER: EventGroupId[] = ['nonOfficial', 'official', 'social', 'other'];

/** `DemoExhibition` -> `Demo / Exhibition`; an unknown value is spaced out. */
export function eventTypeLabel(value: string): string {
  const known = BY_VALUE.get(key(value));
  if (known) return known.label;
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
}

export function eventTypeGroup(value: string): EventGroupId {
  return BY_VALUE.get(key(value))?.group ?? 'other';
}

/**
 * A League Meet's or League Tournament's own rankings cover more than this
 * one event: FTC Events publishes a League Meet's ranking as the league's
 * season-to-date standing ("These Rankings reflect only League Meets"), and a
 * League Tournament's as that standing plus its own qualification matches
 * ("Visit a League Tournament's page to view Rankings that include its
 * Qualification Matches") -- both confirmed on FTC's own event page. Our OPR
 * is computed from only this event's matches, so it never covers the same
 * scope as the record/RP shown next to it.
 */
export function isLeagueScoped(value: string | null): boolean {
  return value != null && (key(value) === key('LeagueMeet') || key(value) === key('LeagueTournament'));
}

/**
 * The types this season actually has, grouped and labelled.
 *
 * Built from the values present rather than the catalog, so the filter never
 * offers a type that would return nothing.
 */
export function groupEventTypes(values: string[]): { group: EventGroupId; options: EventTypeOption[] }[] {
  const options = values.map((value) => ({
    value,
    label: eventTypeLabel(value),
    group: eventTypeGroup(value),
  }));

  const known = new Map(KNOWN.flatMap((option, index) => [[key(option.value), index] as const, [key(option.label), index] as const]));

  return GROUP_ORDER.map((group) => ({
    group,
    options: options
      .filter((option) => option.group === group)
      .sort(
        (a, b) =>
          (known.get(key(a.value)) ?? 99) - (known.get(key(b.value)) ?? 99) ||
          a.label.localeCompare(b.label),
      ),
  })).filter((entry) => entry.options.length > 0);
}

/** The filter value is a comma-separated list, so several types can be chosen. */
export function parseTypes(raw: string | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map((part) => part.trim()).filter(Boolean))];
}

export function serializeTypes(values: string[]): string {
  return [...new Set(values)].join(',');
}

/**
 * How much an event is worth, out of ten.
 *
 * Not a judgement about the teams there -- it is the stake of the event itself,
 * which is what the official ladder already says: a league meet is a week's
 * result, a qualifier sends you on, the World Championship is the end of it.
 *
 * One honest gap. FIRST separates Regional, State and Country championships,
 * and the provider does not: all three arrive as `Championship`. So they share
 * one weight rather than being guessed apart by name, which would mislabel
 * every country whose championship is not called "State".
 */
const DIFFICULTY: Record<string, number> = {
  firstchampionship: 10,
  premier: 9,
  championship: 8,
  superqualifier: 6,
  qualifier: 5,
  leaguetournament: 4,
  leaguemeet: 3,
  scrimmage: 2,
  nonadvancement: 2,
  practiceday: 1,
  offseason: 1,
};

/** 1-10, or null for anything that is not a competition (kickoffs, workshops). */
export function eventDifficulty(value: string | null | undefined): number | null {
  if (!value) return null;
  return DIFFICULTY[canonical(value)] ?? null;
}

/**
 * Турниры, с которых команды проходят дальше.
 *
 * Не то же самое, что «официальный». Лига-мит официален, но это один игровой
 * день лиги: мест на следующий этап он не раздаёт, их раздаёт турнир лиги в
 * конце. Скримидж, показательные игры и NonAdvancement -- тем более.
 *
 * Разница не теоретическая: без неё страница «кто проходит» считала, что с
 * сентябрьского скримиджа в Астане четыре команды уже уехали дальше, и
 * вычёркивала их из квоты настоящего отбора в ноябре.
 */
const ADVANCING = new Set([
  'qualifier',
  'leaguetournament',
  'superqualifier',
  'championship',
  'firstchampionship',
  'premier',
]);

export function eventAdvances(value: string | null | undefined): boolean {
  return !!value && ADVANCING.has(canonical(value));
}

/**
 * Куда турнир этого типа ведёт дальше -- для профиля команды.
 *
 * Провайдер не публикует явную ссылку «с этого турнира -- на тот», только тип
 * события, поэтому ответ строится по уровню: с отбора -- на чемпионат, с
 * чемпионата -- на мировой. Единственное известное исключение -- США, где
 * Championship FIRST называет турнир штата, а не страны (тот же разрыв, что
 * уже учтён в teamsAlreadyAdvanced: по США регион -- это штат).
 */
export function advancesTo(value: string | null | undefined, countryCode: string | null): string | null {
  const level = canonical(value ?? '');
  if (level === 'qualifier' || level === 'leaguetournament' || level === 'superqualifier') {
    return countryCode === 'US' ? 'State Championship' : 'National Championship';
  }
  if (level === 'championship' || level === 'premier') return 'FIRST Championship';
  return null;
}

/** A country's own national championship -- `Championship`, not `FIRSTChampionship`. */
export function isNationalChampionshipType(value: string | null | undefined): boolean {
  return !!value && canonical(value) === 'championship';
}

/**
 * National or Premier championship -- the two types whose own Advance tab is
 * meant to answer "who gets a Houston seat", not "who gets to the next
 * regional step". Often split into divisions that the official site never
 * publishes a report for on their own code, only under the parent's -- and
 * for a country FIRST has not yet published a quota for, there is no number
 * at all to fall back on. Until that is solid, the tab is better hidden here
 * than shown with a number nobody can vouch for.
 */
export function isChampionshipLevel(value: string | null | undefined): boolean {
  const level = canonical(value ?? '');
  return level === 'championship' || level === 'premier';
}

/** The short code FIRST uses on a schedule: QT, LM, FCMP. */
const SHORT_CODE: Record<string, string> = {
  firstchampionship: 'FCMP',
  premier: 'FPE',
  championship: 'CMP',
  superqualifier: 'SQ',
  qualifier: 'QT',
  leaguetournament: 'LT',
  leaguemeet: 'LM',
  scrimmage: 'S',
};

export function eventShortCode(value: string | null | undefined): string | null {
  if (!value) return null;
  return SHORT_CODE[canonical(value)] ?? null;
}
