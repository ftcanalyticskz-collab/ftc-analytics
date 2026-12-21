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

/**
 * Subdivisions the provider reports as bare numbers.
 *
 * A team's `state` arrives as the code its own country uses, and eight of
 * them number their subdivisions instead of lettering them: an event in Tuzla
 * read `Tuzla, 34`, a team in Chiang Mai read `50`. Every code here is the
 * ISO 3166-2 numeric one, which is what the provider publishes -- checked
 * against the cities filed under it, where the city names agree on their own
 * (Ulsan under KR-31, Ciudad del Este under PY-10, Ljubljana under SI-061,
 * Capiatá, Luque and San Lorenzo all under PY-11). A code that is not listed
 * stays a code: a wrong province name is worse than a number.
 */
const TR_PROVINCE: Record<string, string> = {
  '01': 'Adana', '02': 'Adıyaman', '03': 'Afyonkarahisar', '04': 'Ağrı', '05': 'Amasya',
  '06': 'Ankara', '07': 'Antalya', '08': 'Artvin', '09': 'Aydın', '10': 'Balıkesir',
  '11': 'Bilecik', '12': 'Bingöl', '13': 'Bitlis', '14': 'Bolu', '15': 'Burdur',
  '16': 'Bursa', '17': 'Çanakkale', '18': 'Çankırı', '19': 'Çorum', '20': 'Denizli',
  '21': 'Diyarbakır', '22': 'Edirne', '23': 'Elazığ', '24': 'Erzincan', '25': 'Erzurum',
  '26': 'Eskişehir', '27': 'Gaziantep', '28': 'Giresun', '29': 'Gümüşhane', '30': 'Hakkâri',
  '31': 'Hatay', '32': 'Isparta', '33': 'Mersin', '34': 'İstanbul', '35': 'İzmir',
  '36': 'Kars', '37': 'Kastamonu', '38': 'Kayseri', '39': 'Kırklareli', '40': 'Kırşehir',
  '41': 'Kocaeli', '42': 'Konya', '43': 'Kütahya', '44': 'Malatya', '45': 'Manisa',
  '46': 'Kahramanmaraş', '47': 'Mardin', '48': 'Muğla', '49': 'Muş', '50': 'Nevşehir',
  '51': 'Niğde', '52': 'Ordu', '53': 'Rize', '54': 'Sakarya', '55': 'Samsun',
  '56': 'Siirt', '57': 'Sinop', '58': 'Sivas', '59': 'Tekirdağ', '60': 'Tokat',
  '61': 'Trabzon', '62': 'Tunceli', '63': 'Şanlıurfa', '64': 'Uşak', '65': 'Van',
  '66': 'Yozgat', '67': 'Zonguldak', '68': 'Aksaray', '69': 'Bayburt', '70': 'Karaman',
  '71': 'Kırıkkale', '72': 'Batman', '73': 'Şırnak', '74': 'Bartın', '75': 'Ardahan',
  '76': 'Iğdır', '77': 'Yalova', '78': 'Karabük', '79': 'Kilis', '80': 'Osmaniye',
  '81': 'Düzce',
};


/** Thailand (ISO 3166-2:TH). */
const TH_PROVINCE: Record<string, string> = {
  '10': 'Bangkok', '11': 'Samut Prakan', '12': 'Nonthaburi', '13': 'Pathum Thani',
  '20': 'Chon Buri', '24': 'Chachoengsao', '30': 'Nakhon Ratchasima', '36': 'Chaiyaphum',
  '40': 'Khon Kaen', '50': 'Chiang Mai', '52': 'Lampang', '57': 'Chiang Rai',
  '73': 'Nakhon Pathom', '83': 'Phuket', '84': 'Surat Thani', '90': 'Songkhla',
};

/** South Korea (ISO 3166-2:KR). */
const KR_PROVINCE: Record<string, string> = {
  '11': 'Seoul', '26': 'Busan', '27': 'Daegu', '28': 'Incheon', '29': 'Gwangju',
  '30': 'Daejeon', '31': 'Ulsan', '41': 'Gyeonggi-do', '42': 'Gangwon-do',
  '43': 'Chungcheongbuk-do', '44': 'Chungcheongnam-do', '45': 'Jeollabuk-do',
  '46': 'Jeollanam-do', '47': 'Gyeongsangbuk-do', '48': 'Gyeongsangnam-do', '49': 'Jeju',
};

/** Paraguay (ISO 3166-2:PY). */
const PY_DEPARTMENT: Record<string, string> = {
  '01': 'Concepción', '02': 'San Pedro', '03': 'Cordillera', '04': 'Guairá',
  '05': 'Caaguazú', '06': 'Caazapá', '07': 'Itapúa', '08': 'Misiones',
  '09': 'Paraguarí', '10': 'Alto Paraná', '11': 'Central', '12': 'Ñeembucú',
  '13': 'Amambay', '14': 'Canindeyú', '15': 'Presidente Hayes', '16': 'Alto Paraguay',
  '19': 'Boquerón', ASU: 'Asunción',
};

/** Portugal (ISO 3166-2:PT). */
const PT_DISTRICT: Record<string, string> = {
  '01': 'Aveiro', '02': 'Beja', '03': 'Braga', '04': 'Bragança', '05': 'Castelo Branco',
  '06': 'Coimbra', '07': 'Évora', '08': 'Faro', '09': 'Guarda', '10': 'Leiria',
  '11': 'Lisboa', '12': 'Portalegre', '13': 'Porto', '14': 'Santarém', '15': 'Setúbal',
  '16': 'Viana do Castelo', '17': 'Vila Real', '18': 'Viseu',
};

/** Ukraine (ISO 3166-2:UA). */
const UA_OBLAST: Record<string, string> = {
  '05': 'Vinnytsia', '07': 'Volyn', '09': 'Luhansk', '12': 'Dnipropetrovsk',
  '14': 'Donetsk', '18': 'Zhytomyr', '21': 'Zakarpattia', '23': 'Zaporizhzhia',
  '26': 'Ivano-Frankivsk', '30': 'Kyiv', '32': 'Kyiv Oblast', '35': 'Kirovohrad',
  '46': 'Lviv', '48': 'Mykolaiv', '51': 'Odesa', '53': 'Poltava', '56': 'Rivne',
  '59': 'Sumy', '61': 'Ternopil', '63': 'Kharkiv', '65': 'Kherson', '68': 'Khmelnytskyi',
  '71': 'Cherkasy', '74': 'Chernihiv', '77': 'Chernivtsi',
};

/** Slovenia (ISO 3166-2:SI) -- only the municipalities seen so far. */
const SI_MUNICIPALITY: Record<string, string> = {
  '050': 'Koper', '061': 'Ljubljana', '070': 'Maribor', '011': 'Celje', '084': 'Nova Gorica',
};

/** Czechia (ISO 3166-2:CZ) -- districts, as the provider sends them. */
const CZ_DISTRICT: Record<string, string> = {
  '10': 'Prague', '201': 'Benešov', '209': 'Prague-East', '208': 'Prague-West',
  '644': 'Brno-City', '712': 'Olomouc', '511': 'Liberec',
};

/** Which table a country's numbers are read from. */
const NUMERIC_BY_COUNTRY: Record<string, Record<string, string>> = {
  türkiye: TR_PROVINCE,
  turkiye: TR_PROVINCE,
  turkey: TR_PROVINCE,
  thailand: TH_PROVINCE,
  'south korea': KR_PROVINCE,
  korea: KR_PROVINCE,
  paraguay: PY_DEPARTMENT,
  portugal: PT_DISTRICT,
  ukraine: UA_OBLAST,
  slovenia: SI_MUNICIPALITY,
  'czech republic': CZ_DISTRICT,
  czechia: CZ_DISTRICT,
};

/**
 * The readable name of a team's or event's subdivision.
 *
 * Letter codes (`TX`, `AG`, `NLE`) are left alone: they are what a local
 * reader expects to see beside a city. Only the numeric ones are spelled out,
 * because a number is not a name anywhere. The country decides which table is
 * read, so Thailand's 11 and Türkiye's 11 cannot be confused for each other.
 */
export function subdivisionName(country: string | null | undefined, state: string | null | undefined): string | null {
  if (!state) return state ?? null;
  const code = state.trim();
  if (!/^\d+$/.test(code)) return code;
  const table = NUMERIC_BY_COUNTRY[(country ?? '').trim().toLowerCase()];
  if (!table) return code;
  // Codes arrive both padded and bare (`06` and `6`, `061` and `61`).
  return table[code] ?? table[code.padStart(2, '0')] ?? table[code.padStart(3, '0')] ?? code;
}

/**
 * Город, регион и страна одной строкой, без повторов.
 *
 * Провайдер нередко кладёт название штата прямо в город: «Wylie, Texas» с
 * кодом штата `TX` рядом давало «Wylie, Texas, TX, USA» -- Техас дважды, в
 * двух написаниях. Регион выбрасывается, когда город его уже называет, и
 * остаётся, когда нет; пустые части отбрасываются, как и раньше.
 */
export function placeLine(
  city: string | null | undefined,
  state: string | null | undefined,
  country: string | null | undefined,
): string {
  const town = city?.trim() ?? '';
  const region = subdivisionName(country, state)?.trim() ?? '';
  const full = region && /^[A-Z]{2}$/.test(region) ? REGION_NAME[`US${region}`] : null;

  const saysItAlready =
    !!region &&
    !!town &&
    [region, full]
      .filter((name): name is string => !!name)
      .some((name) => {
        const lower = town.toLowerCase();
        const needle = name.toLowerCase();
        return lower === needle || lower.endsWith(`, ${needle}`) || lower.endsWith(` ${needle}`);
      });

  return [town, saysItAlready ? '' : region, country?.trim() ?? '']
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}
