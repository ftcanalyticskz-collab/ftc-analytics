import { getTeamSocial } from './social';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Фото робота и Instagram команды -- то, чего нет в данных FIRST.
 *
 * Лежат в `public/robots`: `{номер}.jpg|png|webp` и `instagram.json`. Карточка
 * лидера спрашивает отсюда по номеру, поэтому новый лидер получает своё фото
 * сам, стоит только положить файл. Нет файла -- null, и карточка показывает
 * логотип команды.
 */
const DIR = join(process.cwd(), 'public', 'robots');
const EXT = ['webp', 'jpg', 'png'] as const;

export function robotPhoto(teamNumber: number): string | null {
  for (const ext of EXT) {
    if (existsSync(join(DIR, `${teamNumber}.${ext}`))) return `/robots/${teamNumber}.${ext}`;
  }
  return null;
}

/** `site` is the link the team has registered with FIRST today: it is newer than a snapshot taken from the same field. */
export function teamInstagram(teamNumber: number, site?: string | null): string | null {
  try {
    const map = JSON.parse(readFileSync(join(DIR, 'instagram.json'), 'utf8')) as Record<string, string>;
    const url = map[String(teamNumber)];
    // Только настоящие адреса Instagram: файл правят руками.
    if (url && /^https:\/\/(www\.)?instagram\.com\//.test(url)) return url;
  } catch { /* файла нет -- смотрим дальше */ }
  // Иначе -- аккаунт из снимка соцсетей команд (src/data/team-social.json, 1301 команда).
  const now = /^https?:\/\/(?:www\.)?instagram\.com\/(?!(?:p|reel|explore|stories)\/)([A-Za-z0-9._]{1,30})\/?(?:[?#]|$)/i.exec(site ?? '')?.[1];
  const saved = getTeamSocial(teamNumber), handle = now && (!saved.instagram || saved.instagramSource === 'official FIRST') ? now : saved.instagram;
  return handle && /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `https://www.instagram.com/${handle}/` : null;
}
