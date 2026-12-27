/**
 * Banners for awards won at the FIRST Championship and at Premier Events.
 * The emblems are our own drawings: event logos belong to their hosts, and FIRST publishes no banner artwork.
 * One SVG serves the strip, the enlarged view and the PNG.
 */
const ORANGE = '#e8700f', BLUE = '#16246b', WHITE = '#fff', DARK = '#15110d';
const LEAF = 'M-90 2030l45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z';
const star = (x: number, y: number, r: number, n = 5, inner = 0.4) => `<path d="M${Array.from({ length: n * 2 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * inner : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L')}Z"/>`;
const line = (d: string, w = 6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Drawn in a 140 x 96 box with currentColor; `ink` is the second colour. */
const EMBLEMS: [RegExp, (ink: string) => string, string?][] = [
  [/Cowtown/i, (k) => `<path d="M8 10c4 22 18 30 40 31 6-5 14-7 22-7s16 2 22 7c22-1 36-9 40-31 9 27-8 46-35 47-1 13-7 20-11 31-3 7-9 9-16 9s-13-2-16-9c-4-11-10-18-11-31C16 56-1 37 8 10Z"/><g fill="${k}"><circle cx="58" cy="58" r="4"/><circle cx="82" cy="58" r="4"/><path d="M62 84h16l-3 6H65Z"/></g>`],
  [/Run for the Robots/i, (k) => `<path d="M42 4C20 20 18 58 36 80c-3 2-6 3-9 4l5 11c9-2 17-6 23-12C35 66 36 36 53 16l17 0 17 0c17 20 18 50-2 67 6 6 14 10 23 12l5-11c-3-1-6-2-9-4 18-22 16-60-6-76Z"/><g fill="${k}">${[[41, 27], [35, 45], [38, 63], [99, 27], [105, 45], [102, 63]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join('')}</g>`],
  [/Michiana/i, () => `<circle cx="70" cy="34" r="20"/>${[-80, -40, 0, 40, 80].map((a) => `<path d="M68 0h4v9h-4z" transform="rotate(${a} 70 34)"/>`).join('')}${line('M10 66c10-9 20-9 30 0s20 9 30 0 20-9 30 0 20 9 30 0M10 86c10-9 20-9 30 0s20 9 30 0 20-9 30 0 20 9 30 0', 7)}`, '#2b2a86'],
  [/New England/i, (k) => `<path d="M58 28h24l8 60H50Z"/><path d="M54 22h32v7H54zM60 8h20v14H60zM58 8l12-8 12 8zM36 88h68v8H36z"/><path d="M57 44h26l1 11H55zM54 66h32l2 12H52z" fill="${k}"/><path d="M52 12 14 2v24l38-8zM88 12l38-10v24l-38-8z" opacity=".75"/>`],
  [/stanbul/i, () => `${line('M4 74h132M34 88V16M106 88V16M4 60C18 50 28 36 34 18c12 34 60 34 72 0 6 18 16 32 30 42', 6)}${line('M50 74V41M64 74V46M78 74V46M92 74V41M20 74V48M120 74V48', 3)}<path d="M26 88h16v8H26zM98 88h16v8H98z"/>`],
  [/M[eé]xico/i, (k) => `<path d="M10 80h120v14H10zM24 62h92v14H24zM38 44h64v14H38zM52 26h36v14H52zM60 10h20v12H60z"/><path d="M62 26h16v68H62z" fill="${k}"/>${line('M62 38h16M62 50h16M62 62h16M62 74h16M62 86h16', 3)}`],
  [/European/i, () => Array.from({ length: 12 }, (_, i) => star(70 + Math.sin((i * Math.PI) / 6) * 40, 48 - Math.cos((i * Math.PI) / 6) * 40, 9)).join('')],
  [/Niagara|Canada Cup/i, () => `<path d="${LEAF}" transform="translate(70 34) scale(.0168)"/>${line('M14 80c9-8 19-8 28 0s19 8 28 0 19-8 28 0 19 8 28 0', 6)}${line('M28 93c7-5 14-5 21 0s14 5 21 0 14-5 21 0 14 5 21 0', 5)}`],
  [/Rockies/i, (k) => `<path d="M4 92 46 22l22 34 20-32 48 68Z"/><path d="M46 22 33 44l8-3 6 7 6-6 8 3ZM88 24 76 44l7-3 6 6 6-6 9 2Z" fill="${k}"/>${star(70, 8, 8)}`],
  [/Western Edge/i, () => `<circle cx="104" cy="22" r="15"/><path d="M4 92c10-46 34-78 74-72 22 4 30 22 22 34-5-10-18-14-28-6-12 10-4 32 18 34 16 1 30-6 46-6v16Z"/>`],
  [/Carolinas/i, () => `<path d="M70 0 44 32h12L34 58h14L24 82h40v14h12V82h40L92 58h14L84 32h12Z"/>`],
  [/Chicago/i, () => `<path d="M6 94V58h14V44h16v50ZM40 94V26h6V6h4v20h6V6h4v20h6v68ZM70 94V50l12-12 12 12v44ZM98 94V34h14v-8h6v8h4v26h12v34Z"/>`, '#2769b3'],
  [/Almaty/i, (k) => `<path d="M70 28c10-9 40-8 40 22 0 24-16 45-27 45-6 0-8-3-13-3s-7 3-13 3c-11 0-27-21-27-45 0-30 30-31 40-22Z"/><path d="M72 22c0-13 9-21 23-21 0 13-9 21-23 21Z"/><path d="M41 46c1-7 5-11 11-12" fill="none" stroke="${k}" stroke-width="5" stroke-linecap="round"/>`],
  [/Australia/i, () => `${star(70, 82, 14, 7, 0.45)}${star(70, 14, 13, 7, 0.45)}${star(34, 44, 13, 7, 0.45)}${star(106, 36, 13, 7, 0.45)}${star(86, 56, 7)}`],
  [/China/i, () => `<path d="M66 0h8v10h-8zM70 6c8 10 20 14 34 15l-4 9H40l-4-9C50 20 62 16 70 6ZM50 30h40v10H50zM42 38h56c6 7 13 10 22 11l-4 9H24l-4-9c9-1 16-4 22-11ZM44 58h52v10H44zM36 66h68c6 7 13 10 22 11l-4 9H18l-4-9c9-1 16-4 22-11ZM38 86h20v10H38zM82 86h20v10H82z"/>`],
];
const GLOBE = `<g fill="none" stroke="currentColor" stroke-width="5"><circle cx="70" cy="48" r="44"/><ellipse cx="70" cy="48" rx="19" ry="44"/><path d="M26 48h88M33 25h74M33 71h74"/></g>`;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Splits into lines of at most `max` px, then shrinks the type until the longest word fits. */
function fit(text: string, size: number, max: number, rows: number) {
  for (let s = size; ; s -= 1) {
    const room = max / (s * 0.66), out: string[] = [];
    for (const w of text.split(/\s+/)) { const last = out[out.length - 1]; if (last != null && last.length + 1 + w.length <= room) out[out.length - 1] = `${last} ${w}`; else out.push(w); }
    if ((out.length <= rows && out.every((l) => l.length <= room)) || s <= 12) return { size: s, lines: out };
  }
}

export type AwardBanner = { worlds: boolean; event: string; division: string; award: string; years: string };

export function awardBanner({ worlds, event, division, award, years }: AwardBanner): string {
  const found = worlds ? undefined : EMBLEMS.find(([re]) => re.test(event));
  const bg = found?.[2] ?? ORANGE, own = bg !== ORANGE, ink = own ? '#ffd23f' : BLUE;
  const up = (s: string) => s.toLocaleUpperCase('en');
  const parts: string[] = [];
  let y = worlds ? 146 : 142;
  const put = (text: string, size: number, rows: number, fill: string, gap: number, italic = '') => {
    const f = fit(up(text), size, 264, rows);
    y += gap;
    for (const l of f.lines) { y += f.size; const t = italic && l.startsWith(italic) ? `<tspan font-style="italic">${italic}</tspan>${xml(l.slice(italic.length))}` : xml(l); parts.push(`<text x="150" y="${y}" font-size="${f.size}" fill="${fill}">${t}</text>`); y += 3; }
  };
  if (worlds) put('FIRST Championship', 26, 2, ink, 6, 'FIRST');
  else { put(event, 24, 2, WHITE, 0); put('Premier Event', 24, 1, ink, 8); }
  if (division) put(division, 19, 1, ink, 3);
  const a = fit(up(award), 31, 264, 2), top = 338 - a.lines.length * (a.size + 2);
  // The award sits on the lower part, so banners in a row line up whatever the length of the event name.
  const low = a.lines.map((l, i) => `<text x="150" y="${top + (i + 1) * (a.size + 2)}" font-size="${a.size}" fill="${WHITE}">${xml(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 390" role="presentation" font-family="'Instrument Sans',Arial,sans-serif" font-weight="700" text-anchor="middle"><path d="M0 0h300v390H0z" fill="${bg}"/><path d="M0 13h300M0 377h300" stroke="${DARK}" stroke-opacity=".35" stroke-dasharray="5 4"/><g transform="translate(80 32)" fill="currentColor" color="${WHITE}">${worlds ? GLOBE : found ? found[1](bg) : star(70, 50, 46)}</g>${parts.join('')}${low}<text x="150" y="366" font-size="22" fill="${WHITE}">${xml(years)}</text></svg>`;
}
