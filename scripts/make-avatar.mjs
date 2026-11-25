/**
 * Аватар для профиля: знак сайта на квадрате.
 *
 * Instagram обрезает аватар в круг и показывает его размером с ноготь, так
 * что от шапки сайта он отличается двумя вещами. Во-первых, знак здесь один,
 * без надписи «FTC Analytics»: на тридцати двух пикселях буквы превращаются
 * в серую полосу. Во-вторых, он занимает чуть больше половины ширины --
 * всё, что дальше, срезает круг.
 *
 * Центровка считается по самому рисунку, а не по холсту: знак рисуется на
 * прозрачном фоне, обрезается по краю краски (`trim`), и уже обрезанный
 * ставится в середину квадрата.
 *
 * Геометрия взята из `src/components/shell/Mark.tsx` один в один. Если знак
 * на сайте поменяется, править надо там, а это перезапустить:
 * `node scripts/make-avatar.mjs`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/** Цвета тёмной темы, как они записаны в globals.css. */
const VOID = '#0d0e11';
const CRIMSON = '#ce2531';

const SIZE = 1080;

/**
 * Какую долю квадрата занимает знак по длинной стороне.
 *
 * В круг, вписанный в квадрат, безопасно попадает примерно семь десятых
 * ширины; шестьдесят четыре сотых оставляют поля, за которые не страшно на
 * любой обрезке.
 */
const FILL = 0.64;

/** Рисунок без фона -- в своих собственных координатах. */
function markSvg({ ring }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100">
  <circle cx="42" cy="40" r="28" fill="none" stroke="${ring}" stroke-width="9"/>
  <path d="M 62 60 L 86 84" stroke="${ring}" stroke-width="13" stroke-linecap="round"/>

  <path d="M 42 5 L 42 19" stroke="${ring}" stroke-width="7" stroke-linecap="round"/>
  <path d="M 42 61 L 42 75" stroke="${ring}" stroke-width="7" stroke-linecap="round"/>
  <path d="M 7 40 L 21 40" stroke="${ring}" stroke-width="7" stroke-linecap="round"/>
  <path d="M 63 40 L 77 40" stroke="${ring}" stroke-width="7" stroke-linecap="round"/>
</svg>`;
}

/** Квадрат с фоном и знаком по центру. */
async function avatar({ background, ring }) {
  const drawn = await sharp(Buffer.from(markSvg({ ring })))
    .trim()
    .toBuffer();

  const { width, height } = await sharp(drawn).metadata();
  const scale = (SIZE * FILL) / Math.max(width, height);

  const scaled = await sharp(drawn)
    .resize(Math.round(width * scale), Math.round(height * scale))
    .toBuffer();

  return sharp({
    create: { width: SIZE, height: SIZE, channels: 4, background },
  })
    .composite([{ input: scaled, gravity: 'centre' }])
    .png()
    .toBuffer();
}

const variants = [
  { name: 'avatar-dark', background: VOID, ring: CRIMSON },
  { name: 'avatar-red', background: CRIMSON, ring: '#ffffff' },
];

const out = path.join(process.cwd(), 'press');
await mkdir(out, { recursive: true });

for (const variant of variants) {
  const png = await avatar(variant);
  await writeFile(path.join(out, `${variant.name}.png`), png);
  console.log(`${variant.name}.png`);
}
