/**
 * Country flags for team locations.
 *
 * The providers give a country *name*, not a code, so the mapping is explicit:
 * a name that is not listed gets no flag rather than a wrong one. The list
 * covers the countries FIRST Tech Challenge actually runs in, taken from the
 * official region list.
 */
const ISO: Record<string, string> = {
  usa: 'US',
  'united states': 'US',
  'united states of america': 'US',
  canada: 'CA',
  mexico: 'MX',
  brazil: 'BR',
  argentina: 'AR',
  colombia: 'CO',
  ecuador: 'EC',
  paraguay: 'PY',
  panama: 'PA',
  venezuela: 'VE',
  'el salvador': 'SV',
  haiti: 'HT',
  jamaica: 'JM',
  'trinidad and tobago': 'TT',
  'puerto rico': 'PR',
  bermuda: 'BM',
  'united kingdom': 'GB',
  'great britain': 'GB',
  england: 'GB',
  ireland: 'IE',
  netherlands: 'NL',
  germany: 'DE',
  france: 'FR',
  spain: 'ES',
  portugal: 'PT',
  italy: 'IT',
  greece: 'GR',
  cyprus: 'CY',
  hungary: 'HU',
  'czech republic': 'CZ',
  czechia: 'CZ',
  slovenia: 'SI',
  slovakia: 'SK',
  poland: 'PL',
  romania: 'RO',
  moldova: 'MD',
  lithuania: 'LT',
  ukraine: 'UA',
  russia: 'RU',
  turkey: 'TR',
  türkiye: 'TR',
  israel: 'IL',
  'saudi arabia': 'SA',
  'united arab emirates': 'AE',
  qatar: 'QA',
  kuwait: 'KW',
  egypt: 'EG',
  libya: 'LY',
  morocco: 'MA',
  nigeria: 'NG',
  'south africa': 'ZA',
  kazakhstan: 'KZ',
  uzbekistan: 'UZ',
  india: 'IN',
  china: 'CN',
  'hong kong': 'HK',
  taiwan: 'TW',
  'chinese taipei': 'TW',
  japan: 'JP',
  'south korea': 'KR',
  korea: 'KR',
  thailand: 'TH',
  vietnam: 'VN',
  malaysia: 'MY',
  indonesia: 'ID',
  singapore: 'SG',
  australia: 'AU',
  'new zealand': 'NZ',
};

/**
 * The ISO 3166-1 alpha-2 code for a country name, or null when it is unknown.
 *
 * Emoji flags were the obvious first choice and the wrong one: Windows ships
 * no flag glyphs at all, so every flag rendered as the two bare letters of its
 * code. The code feeds an image instead.
 */
export function countryCode(country: string | null | undefined): string | null {
  if (!country) return null;
  return ISO[country.trim().toLowerCase()] ?? null;
}

/**
 * The flag image for a country, or for a US state.
 *
 * Served from `public/flags` rather than a flag CDN: the whole set is 214 files
 * and 409 KB, which is cheaper than a third-party request per row and cannot
 * break, be blocked, or start watching our visitors.
 */
export function flagSrc(code: string, width: 40 | 80 = 40): string {
  return `/flags/${code.toLowerCase()}-${width}.png`;
}

/**
 * The flag of a US state, when there is one.
 *
 * Only US subdivisions have flags in this set; elsewhere the state field is a
 * region code like `ALA` or `AST` with no flag, and the caller shows the code
 * itself. Puerto Rico is filed as a country, so it has no `US-PR` image.
 */
export function stateCode(country: string | null | undefined, state: string | null | undefined): string | null {
  if (!state || countryCode(country) !== 'US') return null;
  const code = state.trim().toUpperCase();
  if (code === 'PR') return 'PR';
  return /^[A-Z]{2}$/.test(code) ? `US-${code}` : null;
}

/** `🇰🇿 Shuchinsk, AKM, Kazakhstan`, skipping whatever is missing. */
export function placeLine(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(', ');
}
