/**
 * Readable names for the provider's region codes.
 *
 * The code list itself is read from the API so a new region cannot go missing,
 * but a bare "USMOKS" means nothing to a reader; this is the naming the
 * official region list uses. Anything not listed falls back to its code rather
 * than to a guess.
 */
const REGION_NAME: Record<string, string> = {
  UnitedStates: 'United States',
  International: 'International',
  USAK: 'Alaska',
  USAL: 'Alabama',
  USAR: 'Arkansas',
  USAZ: 'Arizona',
  USCA: 'California',
  USCALA: 'California — Los Angeles',
  USCALS: 'California — LAUSD',
  USCANO: 'California — Northern',
  USCASD: 'California — San Diego',
  USCHS: 'Chesapeake',
  USCO: 'Colorado',
  USCT: 'Connecticut',
  USDE: 'Delaware',
  USFCT: 'Four Corners',
  USFL: 'Florida',
  USGA: 'Georgia',
  USDC: 'District of Columbia',
  USHI: 'Hawaii',
  USIA: 'Iowa',
  USID: 'Idaho',
  USIL: 'Illinois',
  USIN: 'Indiana',
  USKS: 'Kansas',
  USKY: 'Kentucky',
  USLA: 'Louisiana',
  USMA: 'Massachusetts',
  USMD: 'Maryland',
  USME: 'Maine',
  USMI: 'Michigan',
  USMN: 'Minnesota',
  USMOKS: 'Missouri & Kansas',
  USMO: 'Missouri',
  USMS: 'Mississippi',
  USMT: 'Montana',
  USNC: 'North Carolina',
  USND: 'North Dakota',
  USNE: 'Nebraska',
  USNH: 'New Hampshire',
  USNJ: 'New Jersey',
  USNM: 'New Mexico',
  USNV: 'Nevada',
  USNY: 'New York',
  USNYEX: 'New York — Excelsior',
  USNYLI: 'New York — Long Island',
  USNYNY: 'New York — NYC',
  USOH: 'Ohio',
  USOK: 'Oklahoma',
  USOR: 'Oregon',
  USPA: 'Pennsylvania',
  USPR: 'Puerto Rico',
  USRI: 'Rhode Island',
  USSC: 'South Carolina',
  USSD: 'South Dakota',
  USTN: 'Tennessee',
  USTX: 'Texas',
  USTXCE: 'Texas — Central',
  USTXHO: 'Texas — Houston',
  USTXNO: 'Texas — North',
  USTXSO: 'Texas — South',
  USTXWP: 'Texas — West & Panhandle',
  USUT: 'Utah',
  USVA: 'Virginia',
  USVT: 'Vermont',
  USWA: 'Washington',
  USWI: 'Wisconsin',
  USWV: 'West Virginia',
  USWY: 'Wyoming',
  CAAB: 'Alberta',
  CABC: 'British Columbia',
  CANL: 'Newfoundland and Labrador',
  CAON: 'Ontario',
  CAQC: 'Québec',
  AE: 'United Arab Emirates',
  AR: 'Argentina',
  AU: 'Australia',
  BR: 'Brazil',
  CN: 'China',
  CO: 'Colombia',
  CY: 'Cyprus',
  DE: 'Germany',
  EC: 'Ecuador',
  EE: 'Estonia',
  ECB: 'Eastern Caribbean',
  EG: 'Egypt',
  ES: 'Spain',
  FR: 'France',
  GB: 'Great Britain',
  GR: 'Greece',
  HKG: 'Hong Kong',
  HT: 'Haiti',
  HU: 'Hungary',
  ID: 'Indonesia',
  IL: 'Israel',
  IN: 'India',
  IT: 'Italy',
  JM: 'Jamaica',
  JP: 'Japan',
  KR: 'South Korea',
  KW: 'Kuwait',
  KZ: 'Kazakhstan',
  LT: 'Lithuania',
  LY: 'Libya',
  MA: 'Morocco',
  MD: 'Moldova',
  MX: 'Mexico',
  MY: 'Malaysia',
  NG: 'Nigeria',
  NL: 'Netherlands',
  NZ: 'New Zealand',
  PA: 'Panama',
  PL: 'Poland',
  PT: 'Portugal',
  PY: 'Paraguay',
  QA: 'Qatar',
  RO: 'Romania',
  RU: 'Russia',
  SA: 'Saudi Arabia',
  SV: 'El Salvador',
  TH: 'Thailand',
  TR: 'Turkey',
  TT: 'Trinidad and Tobago',
  TW: 'Taiwan',
  UA: 'Ukraine',
  UZ: 'Uzbekistan',
  VE: 'Venezuela',
  VN: 'Vietnam',
  ZA: 'South Africa',
  CMPIC: 'Innovation Challenge',
  CMPZ2: 'FIRST Championship',
  FPE: 'Premier Event',
  IND: 'Independent',
  ONADOD: 'Military & Diplomatic',
  USARL: 'Adventist Robotics League',
};

export function regionName(code: string): string {
  return REGION_NAME[code] ?? code;
}

/** Codes sorted by the name actually shown, so the list reads alphabetically. */
export function sortRegions(codes: string[], locale: string): string[] {
  const rest = codes.filter((code) => code !== 'All');
  rest.sort((a, b) => regionName(a).localeCompare(regionName(b), locale));
  return codes.includes('All') ? ['All', ...rest] : rest;
}

/**
 * The provider's region list is flat: countries and US states sit in one enum,
 * so "Texas" and "Kazakhstan" are siblings. These group it into a country and
 * its subdivisions, which is the order people actually pick in -- country
 * first, then the region inside it.
 */
export interface RegionGroup {
  /** The code to filter by when the country itself is chosen. */
  code: string;
  country: string;
  subdivisions: { code: string; name: string }[];
}

/** Codes that are not a place: championship divisions and programme-wide groups. */
const NON_GEOGRAPHIC = new Set(['CMPIC', 'CMPZ2', 'FPE', 'IND', 'ONADOD', 'USARL', 'UnitedStates', 'International']);

/** Canada's subdivisions share the country's prefix, as the US states do. */
const CANADA = new Set(['CAAB', 'CABC', 'CANL', 'CAON', 'CAQC']);

export function groupRegions(codes: string[]): RegionGroup[] {
  const groups = new Map<string, RegionGroup>();

  const ensure = (code: string, country: string) => {
    const existing = groups.get(country);
    if (existing) return existing;
    const created: RegionGroup = { code, country, subdivisions: [] };
    groups.set(country, created);
    return created;
  };

  for (const code of codes) {
    if (code === 'All' || NON_GEOGRAPHIC.has(code)) continue;

    if (code.startsWith('US') && code.length > 2) {
      ensure('UnitedStates', 'United States').subdivisions.push({ code, name: regionName(code) });
      continue;
    }

    if (CANADA.has(code)) {
      // Canada has no country-wide region code from the provider either, same
      // as the US -- its own sentinel, not a borrowed province code (that
      // resolved "Canada" to whichever province happened to sort first, see
      // COUNTRY_SENTINEL below for how the sentinel is actually filtered by).
      const group = ensure('Canada', 'Canada');
      group.subdivisions.push({ code, name: regionName(code) });
      continue;
    }

    if (code.length === 2 || code.length === 3) {
      ensure(code, regionName(code));
    }
  }

  const list = [...groups.values()];
  for (const group of list) {
    group.subdivisions.sort((a, b) => a.name.localeCompare(b.name));
  }
  return list.sort((a, b) => a.country.localeCompare(b.country));
}

/** Which country group a provider region code belongs to, if any. */
export function countryOfRegion(groups: RegionGroup[], code: string): RegionGroup | null {
  return (
    groups.find((group) => group.code === code || group.subdivisions.some((entry) => entry.code === code)) ?? null
  );
}

/**
 * Whole-country picks (`UnitedStates`, `Canada`) are not a provider region
 * code at all -- no row has `region` set to either string. `storedTeamRows`
 * filters by the row's own `country` field instead when it sees one of these.
 */
export const COUNTRY_SENTINEL: Record<string, string> = {
  UnitedStates: 'USA',
  Canada: 'Canada',
};

/**
 * Per-country team counts, keyed the way the picker shows them.
 *
 * `counts` comes from the registry keyed by the provider's own per-event
 * region code (`USTXCE`, `CAAB`...) -- never by a group's own sentinel code
 * (`UnitedStates`, `Canada`), which isn't a real region at all. A group with
 * subdivisions sums across them; a single-code country (no subdivisions
 * listed) reads its own code directly. Get this wrong and the country with
 * the most subdivisions -- usually the biggest one -- reads as empty and
 * disappears from the list for looking like it has no teams.
 */
export function countTeamsByCountry(groups: RegionGroup[], counts: Record<string, number>): Record<string, number> {
  const byCountry: Record<string, number> = {};
  for (const group of groups) {
    const count = group.subdivisions.length
      ? group.subdivisions.reduce((sum, entry) => sum + (counts[entry.code] ?? 0), 0)
      : (counts[group.code] ?? 0);
    if (count) byCountry[group.country] = count;
  }
  return byCountry;
}
