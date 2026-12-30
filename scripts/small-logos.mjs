/**
 * Light copies of the pictures the site shows small: team logos at 96 px (`public/team-logos/s/<team>.webp`)
 * map flags and News pictures at 480 px, season marks at 160 px, robot photos at 900 px. Makes only what is missing or older than its original. Run after adding a logo.
 *   node scripts/small-logos.mjs [--check]
 */
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const LOGOS = 'public/team-logos', SMALL = join(LOGOS, 's'), FLAGS = 'public/flags', check = process.argv.includes('--check');
mkdirSync(SMALL, { recursive: true }); sharp.cache(false);
// A team may have two files, 400 px and an old 40 px one: the bigger is the logo, as in `logoExt`.
const best = new Map();
for (const f of readdirSync(LOGOS)) { const m = /^(\d+)\.(png|jpe?g|webp|svg)$/i.exec(f); if (!m) continue; const size = statSync(join(LOGOS, f)).size; if (size > (best.get(m[1])?.size ?? 0)) best.set(m[1], { f, size }); }
const jobs = [...[...best].map(([n, { f }]) => [join(LOGOS, f), join(SMALL, `${n}.webp`), 96, 96]), ...readdirSync(FLAGS).filter((f) => f.endsWith('-960.webp')).map((f) => [join(FLAGS, f), join(FLAGS, f.replace('-960', '-480')), 480, undefined]),
  ...readdirSync('public/ui3/n').filter((f) => /\.webp$/.test(f) && !/-480\.webp$/.test(f)).map((f) => [join('public/ui3/n', f), join('public/ui3/n', f.replace('.webp', '-480.webp')), 480, undefined]),
  ...readdirSync('public/ui3/s').filter((f) => /^mark-\d+\.png$/.test(f)).map((f) => [join('public/ui3/s', f), join('public/ui3/s', f.replace('.png', '-s.webp')), 160, undefined]),
  ...readdirSync('public/robots').filter((f) => /\.(jpe?g|png)$/.test(f)).map((f) => [join('public/robots', f), join('public/robots', f.replace(/\.\w+$/, '.webp')), 900, undefined])]
  .filter(([from, to]) => !existsSync(to) || (!check && statSync(to).mtimeMs < statSync(from).mtimeMs));
if (check) { console.log(jobs.length ? `no light copy: ${jobs.length}, run node scripts/small-logos.mjs` : 'light pictures: ok'); process.exit(jobs.length ? 1 : 0); }
const failed = [], total = jobs.length;
await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) { const [from, to, width, height] = j; await sharp(from, { failOn: 'none' }).resize({ width, height, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(to).catch((e) => failed.push(`${from}: ${e.message}`)); } }));
console.log(`made ${total - failed.length} of ${total}`); if (failed.length) { console.log(failed.slice(0, 10).join('\n')); process.exit(1); }
