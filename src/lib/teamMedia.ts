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
const EXT = ['jpg', 'png', 'webp'] as const;

export function robotPhoto(teamNumber: number): string | null {
  for (const ext of EXT) {
    if (existsSync(join(DIR, `${teamNumber}.${ext}`))) return `/robots/${teamNumber}.${ext}`;
  }
  return null;
}

export function teamInstagram(teamNumber: number): string | null {
  try {
    const map = JSON.parse(readFileSync(join(DIR, 'instagram.json'), 'utf8')) as Record<string, string>;
    const url = map[String(teamNumber)];
    // Только настоящие адреса Instagram: файл правят руками.
    if (url && /^https:\/\/(www\.)?instagram\.com\//.test(url)) return url;
  } catch { /* файла нет -- смотрим дальше */ }
  // Иначе -- аккаунт из снимка соцсетей команд (src/data/team-social.json, 1301 команда).
  const handle = getTeamSocial(teamNumber).instagram;
  return handle && /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `https://www.instagram.com/${handle}/` : null;
}
